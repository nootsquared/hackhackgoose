from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field


class InitialConditions(BaseModel):
    our_starting_rating: float
    our_starting_reviews: int
    our_starting_rank: int
    competitor_count: int
    top_competitor_rating: float
    top_competitor_reviews: int
    avg_competitor_rating: float
    market_size_descriptor: str
    starting_budget: float
    location_descriptor: str
    top_competitor_name: Optional[str] = None
    second_competitor_name: Optional[str] = None
    second_competitor_rating: Optional[float] = None
    second_competitor_reviews: Optional[int] = None
    avg_competitor_reviews: Optional[int] = None
    foot_traffic_descriptor: Optional[str] = None
    demographic_descriptor: Optional[str] = None
    price_level: Optional[float] = None
    estimated_weekly_visitors: Optional[int] = None
    notes: Optional[str] = None


class ActionDef(BaseModel):
    type: str
    description: str
    param_schema: dict


class WorldConfig(BaseModel):
    tick_unit: str
    max_ticks: int
    num_agents: int
    agent_types: list[str]
    action_vocab: list[ActionDef]
    success_criteria: dict
    seed_summary: str


class Action(BaseModel):
    week: int
    type: str
    params: dict


class BranchPlan(BaseModel):
    branch_id: str
    parent_branch_id: Optional[str] = None
    reasoning: str
    action_schedule: list[Action]


class TickSnapshot(BaseModel):
    branch_id: str
    tick: int
    our_rating: float
    our_rank: int
    review_count: int
    revenue: float
    action_fired: Optional[str] = None
    competitor_top_rating: float
    agent_visits_this_tick: int


class EvalResult(BaseModel):
    branch_id: str
    passed: bool
    score: float
    bottleneck: str
    what_worked: list[str]
    suggested_mutations: dict
    next_branch_hint: str


class RunResult(BaseModel):
    run_id: str
    goal: str
    passed: bool
    winning_branch_id: Optional[str] = None
    winning_strategy: list[str] = Field(default_factory=list)
    branches_run: int
    all_evals: list[EvalResult] = Field(default_factory=list)
