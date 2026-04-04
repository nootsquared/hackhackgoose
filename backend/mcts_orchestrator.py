"""
MCTS Orchestrator for quantitative strategy simulation.

Replaces the linear A→F branch loop in main.py with a Monte Carlo Tree Search
that allocates simulation budget toward promising strategies and prunes fragile
ones based on ensemble outcomes under externality scenarios.

Search loop (per iteration):
  1. SELECT   — pick the non-pruned node with highest UCB1 (or first unvisited)
  2. SIMULATE — run ensemble (6 scenario trials) for that node
  3. EVALUATE — score the ensemble, emit events to the SSE queue
  4. EXPAND   — if the node is promising, generate K diverse child strategies
  5. BACKPROP — update expected-value up the ancestor chain
  6. PRUNE    — discard nodes whose floor_score falls below the threshold

The MCTS terminates when the node budget is exhausted or a perfect pass rate is
found. The best node is selected by a weighted combination of mean_score and
floor_score (to prefer robust strategies over fragile high-upside ones).
"""

from __future__ import annotations

import json
import math
import os
import random
import string
import sys
import uuid

_BACKEND = os.path.dirname(os.path.abspath(__file__))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from db import init_db, save_branch, save_snapshot
from evaluator import evaluate_branch
from llm_config import get_anthropic_client, get_anthropic_model, get_max_tokens
from schemas import (
    AnyMCTSEvent,
    BranchPlan,
    EnsembleCompleteEvent,
    EnsembleResult,
    EvalResult,
    InitialConditions,
    MCTSCompleteEvent,
    MCTSExpandEvent,
    MCTSNode,
    MCTSNodeExploredEvent,
    MCTSRunResult,
    MCTSStartEvent,
    NodePrunedEvent,
    WorldConfig,
)
from seed_parser import parse_seed
from simulation.ensemble import run_ensemble
from simulation.runner import run_simulation


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

_UCB1_C = 1.41         # exploration constant (√2)
_PRUNE_FLOOR = 0.15    # prune any node with floor_score < this
_EXPAND_THRESHOLD = 0.30  # only expand nodes with mean_score > this
_MAX_DEPTH = 3         # maximum tree depth
_NUM_CHILDREN = 3      # children to generate per expansion
_DEFAULT_BUDGET = 12   # total nodes to explore

_PROMPT_DIR = os.path.join(_BACKEND, "prompts")


# ---------------------------------------------------------------------------
# LLM helpers
# ---------------------------------------------------------------------------

def _load_prompt(name: str) -> str:
    with open(os.path.join(_PROMPT_DIR, name)) as fh:
        return fh.read()


def _strip_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def _build_world_config(goal: str, seed: str) -> WorldConfig:
    """Use LLM to construct a WorldConfig from a goal and seed description."""
    system_prompt = _load_prompt("world_builder.txt")
    client = get_anthropic_client()
    user_content = f"GOAL: {goal}\n\nSCENARIO SEED:\n{seed}"
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=max(get_max_tokens(), 1536),
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
    )
    raw = _strip_fences(message.content[0].text)
    if not raw:
        raise ValueError("World builder returned empty response")
    data = json.loads(raw)
    return WorldConfig(**data)


def _plan_branch(
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    branch_id: str,
    parent_branch_id: str | None,
    hint: str | None,
) -> BranchPlan:
    """Use LLM to generate a BranchPlan for the given branch."""
    system_prompt = _load_prompt("branch_planner.txt")
    client = get_anthropic_client()

    user_content = {
        "branch_id": branch_id,
        "parent_branch_id": parent_branch_id,
        "max_ticks": world_config.max_ticks,
        "action_vocab": [av.model_dump() for av in world_config.action_vocab],
        "success_criteria": world_config.success_criteria,
        "initial_conditions": initial_conditions.model_dump(exclude_none=True),
        "strategy_hint": hint or "Generate the most effective initial strategy.",
    }
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=get_max_tokens(),
        system=system_prompt,
        messages=[{"role": "user", "content": json.dumps(user_content)}],
    )
    raw = _strip_fences(message.content[0].text)
    data = json.loads(raw)
    return BranchPlan(**data)


def _expand_node(
    parent_node: MCTSNode,
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    eval_result: EvalResult | None,
    child_ids: list[str],
) -> list[BranchPlan]:
    """Use LLM to generate diverse child strategies from a parent node."""
    system_prompt = _load_prompt("strategy_expander.txt")
    client = get_anthropic_client()

    hints = {}
    if eval_result:
        hints = {
            "bottleneck": eval_result.bottleneck,
            "what_worked": eval_result.what_worked,
            "suggested_mutations": eval_result.suggested_mutations,
            "next_branch_hint": eval_result.next_branch_hint,
        }

    user_content = {
        "num_children": len(child_ids),
        "child_branch_ids": child_ids,
        "parent_id": parent_node.node_id,
        "max_ticks": world_config.max_ticks,
        "action_vocab": [av.model_dump() for av in world_config.action_vocab],
        "success_criteria": world_config.success_criteria,
        "parent_plan": parent_node.branch_plan.model_dump(),
        "parent_ensemble_summary": {
            "mean_score": parent_node.ensemble_result.mean_score if parent_node.ensemble_result else 0,
            "floor_score": parent_node.ensemble_result.floor_score if parent_node.ensemble_result else 0,
            "p_success": parent_node.ensemble_result.p_success if parent_node.ensemble_result else 0,
        },
        "evaluation_hints": hints,
    }
    # Strategy expander returns N full branch plans — needs more room than default
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=max(get_max_tokens(), 2048),
        system=system_prompt,
        messages=[{"role": "user", "content": json.dumps(user_content)}],
    )
    raw = _strip_fences(message.content[0].text)
    if not raw:
        raise ValueError("Strategy expander returned empty response")
    plans_data = json.loads(raw)
    return [BranchPlan(**p) for p in plans_data]


def _summarise_strategy(plan: BranchPlan) -> str:
    """One-line strategy summary for the SSE event and UI."""
    action_types = list(dict.fromkeys(a.type for a in plan.action_schedule))
    return f"{plan.reasoning[:120]} [{', '.join(action_types[:3])}]"


# ---------------------------------------------------------------------------
# UCB1 selection
# ---------------------------------------------------------------------------

def _ucb1(node: MCTSNode, total_parent_visits: int, c: float = _UCB1_C) -> float:
    if node.visits == 0:
        return float("inf")
    ev = node.total_ev / node.visits
    exploration = c * math.sqrt(math.log(total_parent_visits + 1) / node.visits)
    return ev + exploration


def _select_node(
    nodes: dict[str, MCTSNode],
    root_id: str,
) -> MCTSNode:
    """
    Select the best node to expand next using UCB1.

    Traverses from root, picking the child with the highest UCB1 at each level
    until reaching a leaf (no children, or all children pruned).
    """
    total_visits = sum(n.visits for n in nodes.values())

    def _best_child(node_id: str) -> MCTSNode:
        node = nodes[node_id]
        candidates = [
            nodes[cid]
            for cid in node.children_ids
            if not nodes[cid].pruned
        ]
        if not candidates:
            return node
        best = max(candidates, key=lambda n: _ucb1(n, total_visits))
        if best.children_ids:
            return _best_child(best.node_id)
        return best

    return _best_child(root_id)


# ---------------------------------------------------------------------------
# Short ID helpers
# ---------------------------------------------------------------------------

def _short_id(prefix: str = "N") -> str:
    suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"{prefix}{suffix}"


def _run_id() -> str:
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=6))


# ---------------------------------------------------------------------------
# Main MCTS run function
# ---------------------------------------------------------------------------

def run(
    goal: str,
    seed: str,
    budget: int = _DEFAULT_BUDGET,
    event_queue: list | None = None,
) -> MCTSRunResult:
    """
    Run MCTS strategy search.

    Args:
        goal:         Natural-language goal (e.g. "become the top-rated restaurant")
        seed:         Natural-language scenario description
        budget:       Total number of nodes to explore (each = 6 sim trials)
        event_queue:  List to append SSE events to (for streaming to frontend)

    Returns:
        MCTSRunResult with full search tree and recommendation.
    """
    init_db()
    run_id = _run_id()
    eq = event_queue if event_queue is not None else []

    def emit(event: AnyMCTSEvent) -> None:
        eq.append(event)

    emit(MCTSStartEvent(run_id=run_id, goal=goal, budget=budget))

    # ── Phase 1: Parse seed and build world config ──────────────────────────
    initial_conditions = parse_seed(seed)
    world_config = _build_world_config(goal, seed)

    # ── Phase 2: Generate root strategy ────────────────────────────────────
    root_id = _short_id("R")
    root_plan = _plan_branch(
        world_config=world_config,
        initial_conditions=initial_conditions,
        branch_id=root_id,
        parent_branch_id=None,
        hint=None,
    )

    root_node = MCTSNode(
        node_id=root_id,
        parent_id=None,
        depth=0,
        branch_plan=root_plan,
        strategy_summary=_summarise_strategy(root_plan),
    )

    nodes: dict[str, MCTSNode] = {root_id: root_node}

    emit(MCTSNodeExploredEvent(
        node_id=root_id,
        parent_id=None,
        depth=0,
        strategy_summary=root_node.strategy_summary,
    ))

    # ── Phase 3: MCTS search loop ───────────────────────────────────────────
    nodes_explored = 0
    nodes_pruned = 0
    eval_cache: dict[str, EvalResult] = {}

    for _iteration in range(budget):
        # Find a non-pruned unvisited or best-UCB1 node to simulate
        candidates = [n for n in nodes.values() if not n.pruned and n.ensemble_result is None]
        if not candidates:
            # All unvisited nodes exhausted — select via UCB1
            target = _select_node(nodes, root_id)
            # If selected has already been simulated and is a leaf, expand it
            if target.ensemble_result is not None and not target.children_ids:
                if target.depth < _MAX_DEPTH:
                    _do_expand(
                        parent=target,
                        nodes=nodes,
                        world_config=world_config,
                        initial_conditions=initial_conditions,
                        eval_cache=eval_cache,
                        emit=emit,
                    )
                # Re-pick a fresh unvisited candidate after expansion
                candidates = [n for n in nodes.values() if not n.pruned and n.ensemble_result is None]
                if not candidates:
                    break
            else:
                candidates = [target]

        node = candidates[0]
        nodes_explored += 1

        # Emit exploration event if not already emitted
        if node.visits == 0 and node.node_id != root_id:
            emit(MCTSNodeExploredEvent(
                node_id=node.node_id,
                parent_id=node.parent_id,
                depth=node.depth,
                strategy_summary=node.strategy_summary,
            ))

        # ── Simulate: run ensemble ───────────────────────────────────────────
        ensemble = run_ensemble(
            world_config=world_config,
            initial_conditions=initial_conditions,
            plan=node.branch_plan,
        )
        node.ensemble_result = ensemble
        node.visits += 1
        node.total_ev += ensemble.mean_score

        emit(EnsembleCompleteEvent(
            node_id=node.node_id,
            mean_score=ensemble.mean_score,
            std_score=ensemble.std_score,
            p_success=ensemble.p_success,
            floor_score=ensemble.floor_score,
            ceiling_score=ensemble.ceiling_score,
            robustness_index=ensemble.robustness_index,
            trial_results=ensemble.trial_results,
        ))

        # ── Backpropagate EV up the tree ────────────────────────────────────
        _backpropagate(node, nodes, ensemble.mean_score)

        # ── Prune: low floor score means fragile under adversarial conditions ──
        if ensemble.floor_score < _PRUNE_FLOOR:
            node.pruned = True
            node.prune_reason = (
                f"floor_score={ensemble.floor_score:.3f} < threshold={_PRUNE_FLOOR}"
            )
            nodes_pruned += 1
            emit(NodePrunedEvent(node_id=node.node_id, reason=node.prune_reason))
            continue

        # ── LLM evaluation for expansion hints ──────────────────────────────
        eval_result = None
        if ensemble.mean_score > _EXPAND_THRESHOLD:
            best_trial = max(ensemble.trial_results, key=lambda t: t.score)
            if best_trial.final_snapshot:
                snapshots = run_simulation(world_config, initial_conditions, node.branch_plan)
                save_branch(run_id, node.branch_plan)
                try:
                    eval_result = evaluate_branch(goal, world_config, node.branch_plan, snapshots)
                    eval_cache[node.node_id] = eval_result
                except Exception:
                    pass

        # ── Expand: generate child strategies ───────────────────────────────
        if (
            ensemble.mean_score > _EXPAND_THRESHOLD
            and node.depth < _MAX_DEPTH
            and not node.children_ids
        ):
            _do_expand(
                parent=node,
                nodes=nodes,
                world_config=world_config,
                initial_conditions=initial_conditions,
                eval_cache=eval_cache,
                emit=emit,
            )

        # Early exit if perfect strategy found
        if ensemble.p_success >= 1.0 and ensemble.floor_score > 0.80:
            break

    # ── Phase 4: Select best node ───────────────────────────────────────────
    evaluated = [n for n in nodes.values() if n.ensemble_result and not n.pruned]

    best_node_id = None
    robust_node_id = None
    upside_node_id = None
    recommendation = None

    if evaluated:
        # Best overall: weighted combination of mean + floor
        best = max(evaluated, key=lambda n: (
            0.6 * n.ensemble_result.mean_score + 0.4 * n.ensemble_result.floor_score
        ))
        best_node_id = best.node_id

        # Most robust: highest floor score
        robust = max(evaluated, key=lambda n: n.ensemble_result.floor_score)
        robust_node_id = robust.node_id

        # Highest upside: highest ceiling score
        upside = max(evaluated, key=lambda n: n.ensemble_result.ceiling_score)
        upside_node_id = upside.node_id

        er = best.ensemble_result
        recommendation = (
            f"Recommended strategy: {best.strategy_summary[:200]}\n"
            f"Expected value: {er.mean_score:.2f} ± {er.std_score:.2f} | "
            f"Worst-case: {er.floor_score:.2f} | Best-case: {er.ceiling_score:.2f} | "
            f"Passes {er.p_success*100:.0f}% of stress scenarios | "
            f"Robustness index: {er.robustness_index:.2f}"
        )

    emit(MCTSCompleteEvent(
        run_id=run_id,
        best_node_id=best_node_id,
        robust_node_id=robust_node_id,
        upside_node_id=upside_node_id,
        total_nodes_explored=nodes_explored,
        total_nodes_pruned=nodes_pruned,
        recommendation=recommendation,
    ))

    return MCTSRunResult(
        run_id=run_id,
        goal=goal,
        nodes=nodes,
        best_node_id=best_node_id,
        recommendation=recommendation,
        robust_node_id=robust_node_id,
        upside_node_id=upside_node_id,
        total_nodes_explored=nodes_explored,
        total_nodes_pruned=nodes_pruned,
    )


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _backpropagate(
    node: MCTSNode,
    nodes: dict[str, MCTSNode],
    value: float,
) -> None:
    """Walk up the tree updating visit counts and total EV."""
    current_id = node.parent_id
    while current_id is not None:
        parent = nodes.get(current_id)
        if parent is None:
            break
        parent.visits += 1
        parent.total_ev += value
        current_id = parent.parent_id


def _do_expand(
    parent: MCTSNode,
    nodes: dict[str, MCTSNode],
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    eval_cache: dict[str, EvalResult],
    emit,
) -> None:
    """Generate child strategy nodes for the parent and add them to the tree."""
    child_ids = [_short_id("N") for _ in range(_NUM_CHILDREN)]
    eval_result = eval_cache.get(parent.node_id)

    try:
        child_plans = _expand_node(
            parent_node=parent,
            world_config=world_config,
            initial_conditions=initial_conditions,
            eval_result=eval_result,
            child_ids=child_ids,
        )
    except Exception:
        return

    new_ids: list[str] = []
    for plan in child_plans:
        child_id = plan.branch_id
        child = MCTSNode(
            node_id=child_id,
            parent_id=parent.node_id,
            depth=parent.depth + 1,
            branch_plan=plan,
            strategy_summary=_summarise_strategy(plan),
        )
        nodes[child_id] = child
        new_ids.append(child_id)

    parent.children_ids = new_ids

    emit(MCTSExpandEvent(
        parent_node_id=parent.node_id,
        num_children=len(new_ids),
    ))
