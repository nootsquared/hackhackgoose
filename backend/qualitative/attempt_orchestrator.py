"""
Outer attempt loop — runs dialogue attempts until the rubric is reached
or max_attempts is exhausted.

Key changes from the original linear retry:

1. EARLY PRUNING: After each monitor check, a momentum_score (slope of
   confidence over the last 3 checks) is computed. If momentum is negative
   for 2 consecutive checks, the dialogue is hard-stopped immediately rather
   than running to max_turns. This prevents wasted compute on conversations
   that are clearly going nowhere.

2. BEAM RESTART: On failure, instead of carrying a single lesson forward,
   M=3 independent scenario recompiles are generated with diverse actor
   stances and rubric framings. Each is seeded with a fraction of the
   max_turns budget to measure initial momentum. The variant with the
   strongest early momentum is selected and allowed to run to completion.
   This trades depth for breadth — restarting with a genuinely different
   approach rather than tweaking the failed one.
"""

from __future__ import annotations

import json
import os
import uuid
from collections.abc import Generator

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.compiler import compile_scenario
from qualitative.dialogue_runner import run_dialogue
from qualitative.schemas import (
    AnyEvent,
    AttemptFailedEvent,
    CarryForward,
    CompleteEvent,
    FinalPlanOutput,
    GoalCheckResult,
    MonitorEvent,
    QualitativeRunResult,
    ScenarioInput,
    ScenarioSpec,
    SimAttemptTrace,
    StageEvent,
    SynthesisEvent,
    TurnEvent,
)
from qualitative.monitor import check_goal
from qualitative.synthesis import synthesize

_CARRY_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "carry_forward.txt",
)

# Number of parallel beam candidates to generate on failure
_BEAM_WIDTH = 3

# How many turns to run per candidate to measure initial momentum
_BEAM_PROBE_TURNS = 5

# Negative momentum for this many consecutive checks → prune early
_PRUNE_AFTER_NEGATIVE_CHECKS = 2


# ---------------------------------------------------------------------------
# Momentum scoring
# ---------------------------------------------------------------------------

def _momentum_score(confidence_history: list[float]) -> float:
    """
    Compute the linear slope of confidence values over the last N readings.

    Returns a positive value if confidence is trending up, negative if down.
    Zero if fewer than 2 readings are available.
    """
    if len(confidence_history) < 2:
        return 0.0
    n = min(len(confidence_history), 4)
    recent = confidence_history[-n:]
    # Simple finite-difference slope: (last - first) / steps
    return (recent[-1] - recent[0]) / max(len(recent) - 1, 1)


# ---------------------------------------------------------------------------
# Carry-forward extraction
# ---------------------------------------------------------------------------

def _strip_fences(text: str) -> str:
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def _extract_carry_forward(turns, success_rubric: str) -> CarryForward:
    """Call LLM to analyse the failed attempt and produce structured lessons."""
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
    data = json.loads(raw)
    return CarryForward.model_validate(data)


# ---------------------------------------------------------------------------
# Dialogue runner with early pruning
# ---------------------------------------------------------------------------

def _run_dialogue_with_pruning(
    spec: ScenarioSpec,
    attempt_id: int,
    emit,
    max_probe_turns: int | None = None,
) -> tuple[list, bool, float]:
    """
    Wraps run_dialogue with early-pruning logic.

    Tracks confidence history from MonitorEvents. If momentum is negative for
    _PRUNE_AFTER_NEGATIVE_CHECKS consecutive checks, stops the generator early.

    Returns (turns, goal_reached, final_momentum).
    """
    gen = run_dialogue(spec, attempt_id=attempt_id)
    turns = []
    goal_reached = False
    confidence_history: list[float] = []
    negative_streak = 0
    effective_max_turns = max_probe_turns or spec.max_turns

    try:
        while True:
            event = next(gen)

            # Respect probe turn limit (used in beam search)
            if isinstance(event, TurnEvent):
                if event.turn_id > effective_max_turns:
                    # Hard stop — close the generator
                    gen.close()
                    break

            emit(event)

            # Track confidence history from monitor events
            if isinstance(event, MonitorEvent):
                confidence_history.append(event.confidence)
                momentum = _momentum_score(confidence_history)

                if event.reached:
                    goal_reached = True
                    # Drain remaining events
                    try:
                        while True:
                            emit(next(gen))
                    except StopIteration as exc:
                        turns, _ = exc.value
                    break

                # Early pruning: negative momentum for N consecutive checks
                if len(confidence_history) >= 2 and momentum < 0:
                    negative_streak += 1
                else:
                    negative_streak = 0

                if negative_streak >= _PRUNE_AFTER_NEGATIVE_CHECKS:
                    emit(StageEvent(
                        stage="early_prune",
                        message=(
                            f"Attempt {attempt_id}: confidence declining for "
                            f"{negative_streak} consecutive checks (momentum={momentum:.3f}) "
                            f"— pruning early."
                        ),
                        attempt_id=attempt_id,
                    ))
                    gen.close()
                    break

    except StopIteration as exc:
        turns, goal_reached = exc.value

    final_momentum = _momentum_score(confidence_history) if confidence_history else 0.0
    return turns, goal_reached, final_momentum


# ---------------------------------------------------------------------------
# Beam search restart
# ---------------------------------------------------------------------------

def _beam_select_spec(
    scenario_input: ScenarioInput,
    carry_forward_context: str,
    emit,
    attempt_base_id: int,
) -> tuple[ScenarioSpec, list, float]:
    """
    Generate BEAM_WIDTH recompiles with diverse carry-forward framings,
    probe each for BEAM_PROBE_TURNS, and return the one with the best
    initial momentum score.

    Returns (best_spec, probe_turns, best_momentum).
    """
    emit(StageEvent(
        stage="beam_search",
        message=(
            f"Generating {_BEAM_WIDTH} diverse scenario variants to find "
            f"the best restart approach…"
        ),
    ))

    # Generate diversity hints to give the compiler different angles
    diversity_hints = [
        carry_forward_context + "\n\nAPPROACH VARIANT: Try a more collaborative framing with aligned actor goals.",
        carry_forward_context + "\n\nAPPROACH VARIANT: Try a more adversarial setup where actors must be persuaded through evidence.",
        carry_forward_context + "\n\nAPPROACH VARIANT: Reframe the scenario from a completely different strategic angle, ignoring prior assumptions.",
    ]

    best_spec: ScenarioSpec | None = None
    best_turns: list = []
    best_momentum: float = float("-inf")

    for beam_idx, hint in enumerate(diversity_hints[:_BEAM_WIDTH]):
        probe_attempt_id = attempt_base_id * 100 + beam_idx

        emit(StageEvent(
            stage="beam_probe",
            message=f"Probing beam variant {beam_idx + 1}/{_BEAM_WIDTH}…",
            attempt_id=probe_attempt_id,
        ))

        try:
            candidate_spec = compile_scenario(scenario_input, carry_forward_context=hint)
            probe_turns, goal_reached, momentum = _run_dialogue_with_pruning(
                spec=candidate_spec,
                attempt_id=probe_attempt_id,
                emit=emit,
                max_probe_turns=_BEAM_PROBE_TURNS,
            )

            emit(StageEvent(
                stage="beam_probe_result",
                message=(
                    f"Variant {beam_idx + 1}: initial momentum={momentum:.3f}"
                    + (" — GOAL REACHED IN PROBE!" if goal_reached else "")
                ),
                attempt_id=probe_attempt_id,
            ))

            if goal_reached:
                # Lucky early win in the probe — use this spec
                return candidate_spec, probe_turns, momentum

            if momentum > best_momentum:
                best_momentum = momentum
                best_spec = candidate_spec
                best_turns = probe_turns

        except Exception as exc:
            emit(StageEvent(
                stage="beam_probe_error",
                message=f"Variant {beam_idx + 1} failed: {exc}",
                attempt_id=probe_attempt_id,
            ))

    if best_spec is None:
        # Fallback: recompile with plain carry-forward
        best_spec = compile_scenario(scenario_input, carry_forward_context=carry_forward_context)

    return best_spec, best_turns, best_momentum


# ---------------------------------------------------------------------------
# Main orchestrator entry point
# ---------------------------------------------------------------------------

def run(
    scenario_input: ScenarioInput,
    run_id: str | None = None,
    event_queue: list | None = None,
) -> QualitativeRunResult:
    """
    Synchronous orchestrator entry point.

    Runs up to spec.max_attempts dialogue attempts with early pruning and
    beam-search restarts. On failure, generates _BEAM_WIDTH diverse recompiles
    and picks the one with the strongest initial confidence momentum.

    Pushes AnyEvent items to event_queue (if provided) for SSE streaming.
    """
    if run_id is None:
        run_id = str(uuid.uuid4())[:8]
    if event_queue is None:
        event_queue = []

    def emit(event: AnyEvent) -> None:
        event_queue.append(event)

    emit(StageEvent(stage="compile", message="Compiling scenario from input…"))

    spec = compile_scenario(scenario_input)
    max_attempts = spec.max_attempts

    all_attempts: list[SimAttemptTrace] = []
    carry_forward_context: str | None = None
    final_plan: FinalPlanOutput | None = None
    overall_status = "failed"

    for attempt_num in range(1, max_attempts + 1):
        emit(StageEvent(
            stage="attempt_start",
            message=f"Starting attempt {attempt_num} of {max_attempts}…",
            attempt_id=attempt_num,
        ))

        # Recompile for retries using beam search instead of plain carry-forward
        if attempt_num > 1 and carry_forward_context:
            emit(StageEvent(
                stage="beam_restart",
                message="Running beam search to find best restart approach…",
                attempt_id=attempt_num,
            ))
            spec, _probe_turns, best_momentum = _beam_select_spec(
                scenario_input=scenario_input,
                carry_forward_context=carry_forward_context,
                emit=emit,
                attempt_base_id=attempt_num,
            )
            emit(StageEvent(
                stage="beam_selected",
                message=f"Selected best variant (momentum={best_momentum:.3f}) — running full dialogue.",
                attempt_id=attempt_num,
            ))

        # Run dialogue with early pruning
        turns, goal_reached, momentum = _run_dialogue_with_pruning(
            spec=spec,
            attempt_id=attempt_num,
            emit=emit,
        )

        if goal_reached:
            overall_status = "completed"
            all_attempts.append(SimAttemptTrace(
                attempt_id=attempt_num,
                turns=turns,
                carry_forward=None,
                passed=True,
            ))

            emit(SynthesisEvent(message="Goal reached — synthesising final plan…"))
            final_plan = synthesize(turns, spec)
            break
        else:
            emit(StageEvent(
                stage="carry_forward",
                message=(
                    f"Attempt {attempt_num} did not reach goal "
                    f"(final momentum={momentum:.3f}) — extracting lessons…"
                ),
                attempt_id=attempt_num,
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
            ))

            all_attempts.append(SimAttemptTrace(
                attempt_id=attempt_num,
                turns=turns,
                carry_forward=cf,
                passed=False,
            ))

    emit(CompleteEvent(run_id=run_id))

    return QualitativeRunResult(
        run_id=run_id,
        status=overall_status,
        attempts=all_attempts,
        final_plan=final_plan,
    )
