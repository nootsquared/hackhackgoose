from __future__ import annotations

import time
from typing import Any, Literal, Optional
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


# ---------------------------------------------------------------------------
# Ensemble / MCTS schemas
# ---------------------------------------------------------------------------

class TrialResult(BaseModel):
    """Result of one simulation trial under a specific externality scenario."""
    scenario_name: str
    scenario_description: str
    score: float                  # 0–1 composite score against success criteria
    passed: bool
    final_rating: float
    final_rank: int
    final_revenue: float
    final_snapshot: Optional[TickSnapshot] = None


class EnsembleResult(BaseModel):
    """Aggregate statistics across all scenario trials for one strategy node."""
    mean_score: float
    std_score: float
    p_success: float              # fraction of trials that passed
    floor_score: float            # worst-case trial score
    ceiling_score: float          # best-case trial score
    robustness_index: float       # floor / ceiling — closer to 1 = more robust
    trial_results: list[TrialResult] = Field(default_factory=list)


class MCTSNode(BaseModel):
    """A single node in the MCTS search tree."""
    node_id: str
    parent_id: Optional[str] = None
    depth: int
    branch_plan: BranchPlan
    strategy_summary: str
    ensemble_result: Optional[EnsembleResult] = None
    visits: int = 0
    total_ev: float = 0.0         # cumulative EV for UCB1 backprop
    children_ids: list[str] = Field(default_factory=list)
    pruned: bool = False
    prune_reason: Optional[str] = None


class MCTSRunResult(BaseModel):
    """Full result of an MCTS run — tree + recommendation."""
    run_id: str
    goal: str
    nodes: dict[str, MCTSNode] = Field(default_factory=dict)
    best_node_id: Optional[str] = None
    recommendation: Optional[str] = None
    robust_node_id: Optional[str] = None   # highest floor score
    upside_node_id: Optional[str] = None   # highest ceiling score
    total_nodes_explored: int = 0
    total_nodes_pruned: int = 0


# ---------------------------------------------------------------------------
# MCTS SSE events
# ---------------------------------------------------------------------------

class MCTSStartEvent(BaseModel):
    event: Literal["mcts_start"] = "mcts_start"
    run_id: str
    goal: str
    budget: int
    timestamp: float = Field(default_factory=time.time)


class MCTSNodeExploredEvent(BaseModel):
    event: Literal["node_explored"] = "node_explored"
    node_id: str
    parent_id: Optional[str]
    depth: int
    strategy_summary: str
    timestamp: float = Field(default_factory=time.time)


class EnsembleCompleteEvent(BaseModel):
    event: Literal["ensemble_complete"] = "ensemble_complete"
    node_id: str
    mean_score: float
    std_score: float
    p_success: float
    floor_score: float
    ceiling_score: float
    robustness_index: float
    trial_results: list[TrialResult] = Field(default_factory=list)
    timestamp: float = Field(default_factory=time.time)


class NodePrunedEvent(BaseModel):
    event: Literal["node_pruned"] = "node_pruned"
    node_id: str
    reason: str
    timestamp: float = Field(default_factory=time.time)


class MCTSExpandEvent(BaseModel):
    event: Literal["mcts_expand"] = "mcts_expand"
    parent_node_id: str
    num_children: int
    timestamp: float = Field(default_factory=time.time)


class MCTSCompleteEvent(BaseModel):
    event: Literal["mcts_complete"] = "mcts_complete"
    run_id: str
    best_node_id: Optional[str]
    robust_node_id: Optional[str]
    upside_node_id: Optional[str]
    total_nodes_explored: int
    total_nodes_pruned: int
    recommendation: Optional[str]
    timestamp: float = Field(default_factory=time.time)


AnyMCTSEvent = (
    MCTSStartEvent
    | MCTSNodeExploredEvent
    | EnsembleCompleteEvent
    | NodePrunedEvent
    | MCTSExpandEvent
    | MCTSCompleteEvent
)
