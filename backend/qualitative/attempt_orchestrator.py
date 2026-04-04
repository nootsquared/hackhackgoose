"""
Outer orchestration loop.

One call to `run()` compiles the scenario (actors + personalities + strategy
variants), then runs each variant as a fully isolated simulation with its own:
  - carry-forward lessons
  - beam-search restarts on failure
  - working-memory digest (reset per variant)
  - early-pruning on negative confidence momentum

After all variants complete, a comparative synthesis is produced so the user
gets a ranked "which approach wins and why" output rather than just raw transcripts.
"""

from __future__ import annotations

import json
import os
import uuid

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.compiler import compile_scenario
from qualitative.dialogue_runner import run_dialogue
from qualitative.schemas import (
    AnyEvent,
    AttemptFailedEvent,
    CarryForward,
    CompleteEvent,
    FinalPlanOutput,
    MonitorEvent,
    QualitativeRunResult,
    ScenarioInput,
    ScenarioSpec,
    SimAttemptTrace,
    SimulationVariant,
    StageEvent,
    SynthesisEvent,
    TurnEvent,
    VariantRunResult,
)
from qualitative.monitor import check_goal
from qualitative.synthesis import synthesize
from qualitative.working_memory import make_memory_callback

_CARRY_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "carry_forward.txt",
)

_BEAM_WIDTH = 3
_BEAM_PROBE_TURNS = 4
_PRUNE_AFTER_NEGATIVE_CHECKS = 2


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _momentum_score(confidence_history: list[float]) -> float:
    if len(confidence_history) < 2:
        return 0.0
    n = min(len(confidence_history), 4)
    recent = confidence_history[-n:]
    return (recent[-1] - recent[0]) / max(len(recent) - 1, 1)


def _strip_fences(text: str) -> str:
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def _extract_carry_forward(turns, success_rubric: str) -> CarryForward:
    with open(_CARRY_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    transcript = "\n".join(f"{t.speaker}: {t.text}" for t in turns)
    user_content = (
        f"SUCCESS RUBRIC (not achieved):\n{success_rubric}\n\n"
        f"CONVERSATION TRANSCRIPT:\n{transcript}"
    )

    client = get_anthropic_client()
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=512,
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
        timeout=30.0,
    )

    raw = _strip_fences(message.content[0].text.strip())
    try:
        data = json.loads(raw)
        return CarryForward.model_validate(data)
    except (json.JSONDecodeError, Exception):
        # Degrade gracefully so attempt 2 can still run with a generic pivot hint.
        return CarryForward(
            what_failed="Carry-forward analysis failed to parse — the prior attempt did not reach the goal.",
            constraints_violated=[],
            suggested_pivots=["Try a more direct approach with clearer success criteria up front."],
        )


# ---------------------------------------------------------------------------
# Dialogue with early pruning
# ---------------------------------------------------------------------------

def _run_dialogue_with_pruning(
    spec: ScenarioSpec,
    attempt_id: int,
    emit,
    variant: SimulationVariant | None = None,
    max_probe_turns: int | None = None,
) -> tuple[list, bool, float]:
    """
    Wraps run_dialogue with early-pruning logic and working-memory callbacks.

    Returns (turns, goal_reached, final_momentum).
    """
    memory_cb = make_memory_callback(update_every_n=4)
    gen = run_dialogue(
        spec,
        attempt_id=attempt_id,
        variant=variant,
        working_memory_callback=memory_cb,
    )
    turns = []
    goal_reached = False
    confidence_history: list[float] = []
    negative_streak = 0
    effective_max = max_probe_turns or spec.max_turns

    try:
        while True:
            event = next(gen)

            if isinstance(event, TurnEvent) and event.turn_id > effective_max:
                gen.close()
                break

            emit(event)

            if isinstance(event, MonitorEvent):
                confidence_history.append(event.confidence)
                momentum = _momentum_score(confidence_history)

                if event.reached:
                    goal_reached = True
                    try:
                        while True:
                            emit(next(gen))
                    except StopIteration as exc:
                        turns, _ = exc.value
                    break

                if len(confidence_history) >= 2 and momentum < 0:
                    negative_streak += 1
                else:
                    negative_streak = 0

                if negative_streak >= _PRUNE_AFTER_NEGATIVE_CHECKS:
                    emit(StageEvent(
                        stage="early_prune",
                        message=(
                            f"Confidence declining for {negative_streak} consecutive checks "
                            f"(momentum={momentum:.3f}) — pruning early."
                        ),
                        attempt_id=attempt_id,
                        variant_id=variant.variant_id if variant else None,
                    ))
                    gen.close()
                    break

    except StopIteration as exc:
        turns, goal_reached = exc.value

    final_momentum = _momentum_score(confidence_history) if confidence_history else 0.0
    return turns, goal_reached, final_momentum


# ---------------------------------------------------------------------------
# Beam search restart (scoped per variant)
# ---------------------------------------------------------------------------

def _beam_select_spec(
    scenario_input: ScenarioInput,
    carry_forward_context: str,
    variant: SimulationVariant | None,
    emit,
    attempt_base_id: int,
) -> tuple[ScenarioSpec, list, float]:
    """
    Generate BEAM_WIDTH recompiles with diverse carry-forward framings,
    probe each for BEAM_PROBE_TURNS, and return the variant with the best
    initial momentum score.
    """
    variant_id = variant.variant_id if variant else "single"

    emit(StageEvent(
        stage="beam_search",
        message=f"Generating {_BEAM_WIDTH} diverse restart candidates…",
        variant_id=variant_id,
    ))

    diversity_hints = [
        carry_forward_context + "\n\nAPPROACH VARIANT: Try a more collaborative framing with aligned actor goals.",
        carry_forward_context + "\n\nAPPROACH VARIANT: Try a more adversarial setup where actors must be persuaded through evidence.",
        carry_forward_context + "\n\nAPPROACH VARIANT: Reframe the scenario from a completely different strategic angle.",
    ]

    best_spec: ScenarioSpec | None = None
    best_turns: list = []
    best_momentum: float = float("-inf")

    for beam_idx, hint in enumerate(diversity_hints[:_BEAM_WIDTH]):
        probe_id = attempt_base_id * 100 + beam_idx

        emit(StageEvent(
            stage="beam_probe",
            message=f"Probing beam variant {beam_idx + 1}/{_BEAM_WIDTH}…",
            attempt_id=probe_id,
            variant_id=variant_id,
        ))

        try:
            candidate_spec = compile_scenario(scenario_input, carry_forward_context=hint)
            probe_turns, goal_reached, momentum = _run_dialogue_with_pruning(
                spec=candidate_spec,
                attempt_id=probe_id,
                emit=emit,
                variant=variant,
                max_probe_turns=_BEAM_PROBE_TURNS,
            )

            emit(StageEvent(
                stage="beam_probe_result",
                message=(
                    f"Variant {beam_idx + 1}: momentum={momentum:.3f}"
                    + (" — GOAL REACHED IN PROBE!" if goal_reached else "")
                ),
                attempt_id=probe_id,
                variant_id=variant_id,
            ))

            if goal_reached:
                return candidate_spec, probe_turns, momentum

            if momentum > best_momentum:
                best_momentum = momentum
                best_spec = candidate_spec
                best_turns = probe_turns

        except Exception as exc:
            emit(StageEvent(
                stage="beam_probe_error",
                message=f"Probe {beam_idx + 1} failed: {exc}",
                attempt_id=probe_id,
                variant_id=variant_id,
            ))

    if best_spec is None:
        best_spec = compile_scenario(scenario_input, carry_forward_context=carry_forward_context)

    return best_spec, best_turns, best_momentum


# ---------------------------------------------------------------------------
# Single-variant simulation
# ---------------------------------------------------------------------------

def _run_variant(
    scenario_input: ScenarioInput,
    base_spec: ScenarioSpec,
    variant: SimulationVariant,
    emit,
) -> VariantRunResult:
    """
    Run one complete isolated simulation for a single strategy variant.

    Returns a VariantRunResult with attempts and optional final_plan.
    """
    vid = variant.variant_id

    emit(StageEvent(
        stage="variant_start",
        message=f"[{variant.title}] Starting simulation — {variant.description}",
        variant_id=vid,
    ))

    spec = base_spec
    all_attempts: list[SimAttemptTrace] = []
    carry_forward_context: str | None = None
    final_plan: FinalPlanOutput | None = None
    status = "failed"

    for attempt_num in range(1, spec.max_attempts + 1):
        emit(StageEvent(
            stage="attempt_start",
            message=f"Attempt {attempt_num} of {spec.max_attempts}",
            attempt_id=attempt_num,
            variant_id=vid,
        ))

        if attempt_num > 1 and carry_forward_context:
            emit(StageEvent(
                stage="beam_restart",
                message="Running beam search for best restart…",
                attempt_id=attempt_num,
                variant_id=vid,
            ))
            spec, _probe_turns, best_momentum = _beam_select_spec(
                scenario_input=scenario_input,
                carry_forward_context=carry_forward_context,
                variant=variant,
                emit=emit,
                attempt_base_id=attempt_num,
            )
            emit(StageEvent(
                stage="beam_selected",
                message=f"Best restart selected (momentum={best_momentum:.3f}).",
                attempt_id=attempt_num,
                variant_id=vid,
            ))

        turns, goal_reached, momentum = _run_dialogue_with_pruning(
            spec=spec,
            attempt_id=attempt_num,
            emit=emit,
            variant=variant,
        )

        if goal_reached:
            status = "completed"
            all_attempts.append(SimAttemptTrace(
                attempt_id=attempt_num,
                turns=turns,
                carry_forward=None,
                passed=True,
            ))
            emit(SynthesisEvent(
                message=f"[{variant.title}] Goal reached — synthesising plan…",
                variant_id=vid,
            ))
            final_plan = synthesize(turns, spec)
            break
        else:
            emit(StageEvent(
                stage="carry_forward",
                message=f"Attempt {attempt_num} failed (momentum={momentum:.3f}) — extracting lessons…",
                attempt_id=attempt_num,
                variant_id=vid,
            ))

            cf = _extract_carry_forward(turns, spec.success_rubric)
            carry_forward_context = (
                f"What failed: {cf.what_failed}\n"
                f"Constraints violated: {'; '.join(cf.constraints_violated)}\n"
                f"Suggested pivots: {'; '.join(cf.suggested_pivots)}"
            )

            emit(AttemptFailedEvent(
                attempt_id=attempt_num,
                what_failed=cf.what_failed,
                variant_id=vid,
            ))

            all_attempts.append(SimAttemptTrace(
                attempt_id=attempt_num,
                turns=turns,
                carry_forward=cf,
                passed=False,
            ))

    emit(StageEvent(
        stage="variant_complete",
        message=f"[{variant.title}] Simulation complete — status: {status}",
        variant_id=vid,
    ))

    return VariantRunResult(
        variant_id=vid,
        title=variant.title,
        status=status,
        attempts=all_attempts,
        final_plan=final_plan,
    )


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def run(
    scenario_input: ScenarioInput,
    run_id: str | None = None,
    event_queue: list | None = None,
) -> QualitativeRunResult:
    """
    Compile the scenario and run all auto-generated strategy variants
    as independent isolated simulations, then produce a comparative summary.
    """
    if run_id is None:
        run_id = str(uuid.uuid4())[:8]
    if event_queue is None:
        event_queue = []

    def emit(event: AnyEvent) -> None:
        event_queue.append(event)

    emit(StageEvent(stage="compile", message="Compiling scenario and generating strategy variants…"))

    spec = compile_scenario(scenario_input)

    variants = spec.variants or []
    emit(StageEvent(
        stage="variants_ready",
        message=f"Generated {len(variants)} strategy variants: {', '.join(v.title for v in variants)}",
    ))

    simulation_results: list[VariantRunResult] = []

    for variant in variants:
        result = _run_variant(
            scenario_input=scenario_input,
            base_spec=spec,
            variant=variant,
            emit=emit,
        )
        simulation_results.append(result)

    # Comparative synthesis across all variants
    comparative_summary = None
    if len(simulation_results) > 1:
        from qualitative.comparative_synthesis import synthesize_comparison
        emit(StageEvent(
            stage="comparative_synthesis",
            message="Comparing variant outcomes to produce ranked recommendations…",
        ))
        comparative_summary = synthesize_comparison(simulation_results, spec)

    emit(CompleteEvent(run_id=run_id))

    # Determine overall status
    any_completed = any(r.status == "completed" for r in simulation_results)
    overall_status = "completed" if any_completed else "failed"

    # Legacy mirrors: best completed variant's data (or first attempt data)
    best = next((r for r in simulation_results if r.status == "completed"), None)
    legacy_attempts = best.attempts if best else (simulation_results[0].attempts if simulation_results else [])
    legacy_plan = best.final_plan if best else None

    return QualitativeRunResult(
        run_id=run_id,
        status=overall_status,
        simulations=simulation_results,
        comparative_summary=comparative_summary,
        attempts=legacy_attempts,
        final_plan=legacy_plan,
    )
