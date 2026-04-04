"""
Pydantic schemas for the qualitative turn-by-turn simulation pipeline.

No domain-specific content. All field names and types are generic.
"""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field
import time


# ---------------------------------------------------------------------------
# Input
# ---------------------------------------------------------------------------

class ScenarioInput(BaseModel):
    raw_text: str
    structured_hints: Optional[dict] = None


# ---------------------------------------------------------------------------
# Compiled scenario spec (output of ScenarioCompiler)
# ---------------------------------------------------------------------------

class Actor(BaseModel):
    name: str
    role: str
    goal: str
    default_stance: str
    temperature: float = 0.9
    # Richer personality: drives distinct dialogue behavior
    personality_profile: list[str] = Field(
        default_factory=list,
        description="2-4 bullet traits: values, skepticism level, decision style, verbal tics.",
    )
    voice_rules: str = Field(
        default="Max 2 sentences per turn. Be direct.",
        description="Hard style constraints injected into this actor's system prompt.",
    )


class SimulationVariant(BaseModel):
    variant_id: str
    title: str
    description: str
    behavior_instructions: str = Field(
        description=(
            "How the protagonist's strategy differs in this variant: "
            "tone, evidence bar, concession style, time pressure, etc."
        )
    )


class ScenarioSpec(BaseModel):
    actors: list[Actor]
    grounding_facts: list[str]
    success_rubric: str
    max_turns: int = 20
    monitor_every_n: int = 5
    max_attempts: int = 3
    # Auto-generated variants; empty list = single-variant mode (legacy)
    variants: list[SimulationVariant] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Dialogue state
# ---------------------------------------------------------------------------

class DialogueTurn(BaseModel):
    turn_id: int
    attempt_id: int
    speaker: str
    text: str
    timestamp: float = Field(default_factory=time.time)


class GoalCheckResult(BaseModel):
    reached: bool
    reason: str
    confidence: float


# ---------------------------------------------------------------------------
# Attempt outcome
# ---------------------------------------------------------------------------

class CarryForward(BaseModel):
    what_failed: str
    constraints_violated: list[str]
    suggested_pivots: list[str]


class SimAttemptTrace(BaseModel):
    attempt_id: int
    turns: list[DialogueTurn]
    carry_forward: Optional[CarryForward] = None
    passed: bool


# ---------------------------------------------------------------------------
# Per-variant simulation result
# ---------------------------------------------------------------------------

class VariantRunResult(BaseModel):
    variant_id: str
    title: str
    status: Literal["completed", "failed"]
    attempts: list[SimAttemptTrace]
    final_plan: Optional["FinalPlanOutput"] = None


# ---------------------------------------------------------------------------
# Comparative synthesis output
# ---------------------------------------------------------------------------

class RankedApproach(BaseModel):
    variant_id: str
    title: str
    rank: int
    rationale: str
    when_to_use: str


class ComparativeSummary(BaseModel):
    ranked_approaches: list[RankedApproach]
    common_failure_modes: list[str]
    recommended_next_experiment: str


# ---------------------------------------------------------------------------
# Final output (per variant)
# ---------------------------------------------------------------------------

class FinalPlanStep(BaseModel):
    step_number: int
    action: str
    rationale: str


class FinalPlanOutput(BaseModel):
    steps: list[FinalPlanStep]
    risks: list[str]
    open_questions: list[str]
    grounding_citations: list[str]


# ---------------------------------------------------------------------------
# Run-level result
# ---------------------------------------------------------------------------

class QualitativeRunResult(BaseModel):
    run_id: str
    status: Literal["running", "completed", "failed"]
    # Multi-variant results (primary)
    simulations: list[VariantRunResult] = Field(default_factory=list)
    comparative_summary: Optional[ComparativeSummary] = None
    # Legacy single-variant mirrors (backward compatibility)
    attempts: list[SimAttemptTrace] = Field(default_factory=list)
    final_plan: Optional[FinalPlanOutput] = None


# ---------------------------------------------------------------------------
# SSE events
# ---------------------------------------------------------------------------

class TurnEvent(BaseModel):
    event: Literal["turn"] = "turn"
    attempt_id: int
    turn_id: int
    speaker: str
    text: str
    variant_id: Optional[str] = None
    timestamp: float = Field(default_factory=time.time)


class StageEvent(BaseModel):
    event: Literal["stage"] = "stage"
    stage: str
    message: str
    attempt_id: Optional[int] = None
    variant_id: Optional[str] = None
    timestamp: float = Field(default_factory=time.time)


class MonitorEvent(BaseModel):
    event: Literal["monitor"] = "monitor"
    attempt_id: int
    reached: bool
    reason: str
    confidence: float
    variant_id: Optional[str] = None
    timestamp: float = Field(default_factory=time.time)


class AttemptFailedEvent(BaseModel):
    event: Literal["attempt_failed"] = "attempt_failed"
    attempt_id: int
    what_failed: str
    variant_id: Optional[str] = None
    timestamp: float = Field(default_factory=time.time)


class SynthesisEvent(BaseModel):
    event: Literal["synthesis"] = "synthesis"
    message: str
    variant_id: Optional[str] = None
    timestamp: float = Field(default_factory=time.time)


class CompleteEvent(BaseModel):
    event: Literal["complete"] = "complete"
    run_id: str
    timestamp: float = Field(default_factory=time.time)


AnyEvent = TurnEvent | StageEvent | MonitorEvent | AttemptFailedEvent | SynthesisEvent | CompleteEvent
