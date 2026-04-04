"""
Smoke tests for the qualitative simulation pipeline.

Tests validate JSON contract shapes and module importability without
making real Anthropic API calls.

Anonymous seed only — no domain-specific content.
"""

import json
import sys
import os
import importlib

import pytest

_BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

ANON_SEED = (
    "Party A needs approval from Party B to proceed. "
    "Party B is skeptical but open to discussion. "
    "The goal is for Party B to agree or provide clear conditions."
)


# ---------------------------------------------------------------------------
# Schema validation tests (no LLM)
# ---------------------------------------------------------------------------

def test_scenario_input_schema():
    from qualitative.schemas import ScenarioInput
    inp = ScenarioInput(raw_text=ANON_SEED)
    assert inp.raw_text == ANON_SEED
    assert inp.structured_hints is None


def test_actor_personality_defaults():
    from qualitative.schemas import Actor
    actor = Actor(name="A", role="proposer", goal="get approval", default_stance="cooperative")
    assert isinstance(actor.personality_profile, list)
    assert isinstance(actor.voice_rules, str)
    assert len(actor.voice_rules) > 0


def test_actor_with_personality():
    from qualitative.schemas import Actor
    actor = Actor(
        name="B",
        role="decision-maker",
        goal="protect interests",
        default_stance="skeptical",
        personality_profile=["Data-driven", "Interrupts if bored", "Risk-averse"],
        voice_rules="Max 1 sentence. Never agrees without conditions.",
        temperature=0.95,
    )
    assert len(actor.personality_profile) == 3
    assert "Max 1 sentence" in actor.voice_rules
    assert actor.temperature == 0.95


def test_simulation_variant_schema():
    from qualitative.schemas import SimulationVariant
    v = SimulationVariant(
        variant_id="v1",
        title="Direct & Bold",
        description="Lead with the ask immediately.",
        behavior_instructions="State your position first. Push for yes/no in 3 turns.",
    )
    assert v.variant_id == "v1"
    assert v.title == "Direct & Bold"


def test_scenario_spec_with_variants():
    from qualitative.schemas import Actor, ScenarioSpec, SimulationVariant
    spec = ScenarioSpec(
        actors=[
            Actor(name="A", role="proposer", goal="get approval", default_stance="cooperative"),
            Actor(name="B", role="decision-maker", goal="protect interests", default_stance="skeptical"),
        ],
        grounding_facts=["Party B has final say", "Deadline is in 2 weeks"],
        success_rubric="Party B gives clear approval or actionable conditions",
        max_turns=10,
        monitor_every_n=3,
        max_attempts=2,
        variants=[
            SimulationVariant(
                variant_id="v1", title="Direct",
                description="Be direct.", behavior_instructions="State ask in turn 1.",
            ),
        ],
    )
    assert len(spec.actors) == 2
    assert len(spec.variants) == 1
    assert spec.variants[0].variant_id == "v1"


def test_scenario_spec_empty_variants():
    from qualitative.schemas import Actor, ScenarioSpec
    spec = ScenarioSpec(
        actors=[Actor(name="X", role="r", goal="g", default_stance="neutral")],
        grounding_facts=[],
        success_rubric="X succeeds",
    )
    assert spec.variants == []


def test_dialogue_turn_schema():
    from qualitative.schemas import DialogueTurn
    turn = DialogueTurn(turn_id=1, attempt_id=1, speaker="A", text="I'd like to propose…")
    assert turn.speaker == "A"
    assert turn.turn_id == 1


def test_goal_check_result_schema():
    from qualitative.schemas import GoalCheckResult
    result = GoalCheckResult(reached=False, reason="No agreement yet", confidence=0.2)
    assert result.reached is False


def test_carry_forward_schema():
    from qualitative.schemas import CarryForward
    cf = CarryForward(
        what_failed="Party B refused to engage on the core issue.",
        constraints_violated=[],
        suggested_pivots=["Try leading with concerns, not proposals"],
    )
    assert len(cf.suggested_pivots) == 1


def test_final_plan_output_schema():
    from qualitative.schemas import FinalPlanOutput, FinalPlanStep
    plan = FinalPlanOutput(
        steps=[FinalPlanStep(step_number=1, action="Do X", rationale="Because Y")],
        risks=["Risk A"],
        open_questions=["Unknown Z"],
        grounding_citations=["Party B has final say"],
    )
    assert plan.steps[0].step_number == 1


def test_variant_run_result_schema():
    from qualitative.schemas import SimAttemptTrace, VariantRunResult
    vr = VariantRunResult(
        variant_id="v1",
        title="Direct & Bold",
        status="failed",
        attempts=[
            SimAttemptTrace(attempt_id=1, turns=[], carry_forward=None, passed=False)
        ],
        final_plan=None,
    )
    assert vr.variant_id == "v1"
    assert vr.status == "failed"
    assert len(vr.attempts) == 1


def test_comparative_summary_schema():
    from qualitative.schemas import ComparativeSummary, RankedApproach
    cs = ComparativeSummary(
        ranked_approaches=[
            RankedApproach(
                variant_id="v1",
                title="Direct & Bold",
                rank=1,
                rationale="Reached goal in fewest turns.",
                when_to_use="When the other party respects directness.",
            ),
        ],
        common_failure_modes=["Over-explaining caused disengagement"],
        recommended_next_experiment="Try the Direct approach but open with a question first.",
    )
    assert cs.ranked_approaches[0].rank == 1
    assert len(cs.common_failure_modes) == 1


def test_event_schemas():
    from qualitative.schemas import (
        AttemptFailedEvent,
        CompleteEvent,
        MonitorEvent,
        StageEvent,
        SynthesisEvent,
        TurnEvent,
    )
    t = TurnEvent(attempt_id=1, turn_id=1, speaker="A", text="hello", variant_id="v1")
    s = StageEvent(stage="compile", message="compiling", variant_id="v2")
    m = MonitorEvent(attempt_id=1, reached=False, reason="not yet", confidence=0.1, variant_id="v1")
    af = AttemptFailedEvent(attempt_id=1, what_failed="nothing worked", variant_id="v1")
    sy = SynthesisEvent(message="synthesising", variant_id="v1")
    c = CompleteEvent(run_id="abc123")

    assert t.event == "turn"
    assert t.variant_id == "v1"
    assert s.event == "stage"
    assert s.variant_id == "v2"
    assert m.event == "monitor"
    assert af.event == "attempt_failed"
    assert sy.event == "synthesis"
    assert c.event == "complete"
    # variant_id is optional — CompleteEvent doesn't need it
    assert not hasattr(c, "variant_id") or c.variant_id is None  # type: ignore[attr-defined]


def test_qualitative_run_result_schema():
    from qualitative.schemas import QualitativeRunResult, VariantRunResult
    result = QualitativeRunResult(
        run_id="test01",
        status="failed",
        simulations=[
            VariantRunResult(variant_id="v1", title="Direct", status="failed", attempts=[]),
        ],
        attempts=[],
        final_plan=None,
    )
    assert result.status == "failed"
    assert result.final_plan is None
    assert len(result.simulations) == 1


# ---------------------------------------------------------------------------
# Module importability (no LLM calls)
# ---------------------------------------------------------------------------

def test_imports():
    from qualitative import (
        compiler,
        comparative_synthesis,
        dialogue_runner,
        events,
        monitor,
        synthesis,
        working_memory,
    )
    from qualitative.attempt_orchestrator import run
    from llm_config import get_anthropic_model, get_max_tokens


def test_llm_config_defaults(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_MODEL", raising=False)
    monkeypatch.delenv("ANTHROPIC_MAX_TOKENS", raising=False)
    import llm_config
    importlib.reload(llm_config)
    assert llm_config.get_anthropic_model() == "claude-haiku-4-5"
    assert llm_config.get_max_tokens() == 1024


def test_llm_config_env_override(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_MODEL", "claude-test-model")
    monkeypatch.setenv("ANTHROPIC_MAX_TOKENS", "512")
    import llm_config
    importlib.reload(llm_config)
    assert llm_config.get_anthropic_model() == "claude-test-model"
    assert llm_config.get_max_tokens() == 512


# ---------------------------------------------------------------------------
# JSON round-trip tests
# ---------------------------------------------------------------------------

def test_scenario_spec_roundtrip():
    from qualitative.schemas import Actor, ScenarioSpec, SimulationVariant
    spec = ScenarioSpec(
        actors=[
            Actor(
                name="X", role="r", goal="g", default_stance="neutral",
                personality_profile=["Direct", "Skeptical"],
                voice_rules="Max 1 sentence.",
            )
        ],
        grounding_facts=["fact one"],
        success_rubric="X achieves outcome",
        variants=[
            SimulationVariant(
                variant_id="v1", title="Direct",
                description="Be direct.", behavior_instructions="Lead with ask.",
            )
        ],
    )
    data = json.loads(spec.model_dump_json())
    restored = ScenarioSpec.model_validate(data)
    assert restored.success_rubric == spec.success_rubric
    assert len(restored.variants) == 1
    assert restored.actors[0].personality_profile == ["Direct", "Skeptical"]


def test_variant_run_result_roundtrip():
    from qualitative.schemas import SimAttemptTrace, VariantRunResult, DialogueTurn
    turns = [DialogueTurn(turn_id=1, attempt_id=1, speaker="A", text="hi")]
    vr = VariantRunResult(
        variant_id="v2",
        title="Consultative",
        status="completed",
        attempts=[SimAttemptTrace(attempt_id=1, turns=turns, passed=True)],
    )
    data = json.loads(vr.model_dump_json())
    restored = VariantRunResult.model_validate(data)
    assert restored.variant_id == "v2"
    assert restored.attempts[0].turns[0].speaker == "A"


def test_working_memory_callback_returns_string():
    from qualitative.working_memory import make_memory_callback
    cb = make_memory_callback(update_every_n=100)
    # With fewer turns than MIN_TURNS_FOR_DIGEST (3), returns empty string without LLM
    from qualitative.schemas import DialogueTurn
    turns = [
        DialogueTurn(turn_id=1, attempt_id=1, speaker="A", text="hello"),
        DialogueTurn(turn_id=2, attempt_id=1, speaker="B", text="hi"),
    ]
    result = cb(turns)
    assert isinstance(result, str)


def test_comparative_synthesis_fallback():
    """Verify fallback ranking logic works without LLM."""
    from qualitative.comparative_synthesis import synthesize_comparison
    from qualitative.schemas import (
        Actor, ScenarioSpec, SimAttemptTrace, SimulationVariant, VariantRunResult
    )
    import unittest.mock as mock

    spec = ScenarioSpec(
        actors=[Actor(name="A", role="r", goal="g", default_stance="neutral")],
        grounding_facts=[],
        success_rubric="A gets what they want",
        variants=[],
    )
    results = [
        VariantRunResult(variant_id="v1", title="Direct", status="failed",
                         attempts=[SimAttemptTrace(attempt_id=1, turns=[], passed=False)]),
        VariantRunResult(variant_id="v2", title="Consultative", status="completed",
                         attempts=[SimAttemptTrace(attempt_id=1, turns=[], passed=True)]),
    ]

    # Force the fallback by making the LLM call raise
    with mock.patch("qualitative.comparative_synthesis.get_anthropic_client", side_effect=RuntimeError("no api key")):
        summary = synthesize_comparison(results, spec)

    assert len(summary.ranked_approaches) == 2
    # "Consultative" (completed) should rank above "Direct" (failed)
    best = next(r for r in summary.ranked_approaches if r.variant_id == "v2")
    assert best.rank == 1
