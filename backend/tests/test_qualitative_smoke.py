"""
Smoke tests for the qualitative simulation pipeline.

Tests validate JSON contract shapes and module importability without
making real Anthropic API calls (uses monkeypatching).

Anonymous seed only — no domain-specific content.
"""

import json
import sys
import os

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


def test_scenario_spec_schema():
    from qualitative.schemas import Actor, ScenarioSpec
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
    )
    assert len(spec.actors) == 2
    assert spec.max_turns == 10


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
        steps=[
            FinalPlanStep(step_number=1, action="Do X", rationale="Because Y"),
        ],
        risks=["Risk A"],
        open_questions=["Unknown Z"],
        grounding_citations=["Party B has final say"],
    )
    assert plan.steps[0].step_number == 1


def test_event_schemas():
    from qualitative.schemas import (
        AttemptFailedEvent,
        CompleteEvent,
        MonitorEvent,
        StageEvent,
        SynthesisEvent,
        TurnEvent,
    )
    t = TurnEvent(attempt_id=1, turn_id=1, speaker="A", text="hello")
    s = StageEvent(stage="compile", message="compiling")
    m = MonitorEvent(attempt_id=1, reached=False, reason="not yet", confidence=0.1)
    af = AttemptFailedEvent(attempt_id=1, what_failed="nothing worked")
    sy = SynthesisEvent(message="synthesising")
    c = CompleteEvent(run_id="abc123")

    assert t.event == "turn"
    assert s.event == "stage"
    assert m.event == "monitor"
    assert af.event == "attempt_failed"
    assert sy.event == "synthesis"
    assert c.event == "complete"


# ---------------------------------------------------------------------------
# Module importability (no LLM calls)
# ---------------------------------------------------------------------------

def test_imports():
    from qualitative import compiler, dialogue_runner, events, monitor, synthesis
    from qualitative.attempt_orchestrator import run
    from llm_config import get_anthropic_model, get_max_tokens


def test_llm_config_defaults(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_MODEL", raising=False)
    monkeypatch.delenv("ANTHROPIC_MAX_TOKENS", raising=False)
    from llm_config import get_anthropic_model, get_max_tokens
    assert get_anthropic_model() == "claude-haiku-4-5"
    assert get_max_tokens() == 1024


def test_llm_config_env_override(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_MODEL", "claude-test-model")
    monkeypatch.setenv("ANTHROPIC_MAX_TOKENS", "512")
    import importlib
    import llm_config
    importlib.reload(llm_config)
    assert llm_config.get_anthropic_model() == "claude-test-model"
    assert llm_config.get_max_tokens() == 512


# ---------------------------------------------------------------------------
# JSON round-trip tests
# ---------------------------------------------------------------------------

def test_scenario_spec_roundtrip():
    from qualitative.schemas import Actor, ScenarioSpec
    spec = ScenarioSpec(
        actors=[Actor(name="X", role="r", goal="g", default_stance="neutral")],
        grounding_facts=["fact one"],
        success_rubric="X achieves outcome",
    )
    data = json.loads(spec.model_dump_json())
    restored = ScenarioSpec.model_validate(data)
    assert restored.success_rubric == spec.success_rubric


def test_qualitative_run_result_schema():
    from qualitative.schemas import QualitativeRunResult
    result = QualitativeRunResult(
        run_id="test01",
        status="failed",
        attempts=[],
        final_plan=None,
    )
    assert result.status == "failed"
    assert result.final_plan is None
