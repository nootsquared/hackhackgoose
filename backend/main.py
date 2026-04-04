"""
Main orchestration loop (Person 3).

run() wires together all subsystems:
  seed_parser → orchestrator → (branch_planner → runner → evaluator) × up to 6

Imports assume the full pipeline (Person 1 + Person 2) is merged.
A commented STUB BLOCK below provides minimal synthetic stand-ins so this file
can be tested before Person 1 branches are merged.
"""

import os
import random
import string
import sys

_BACKEND = os.path.dirname(os.path.abspath(__file__))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from db import init_db, save_branch, save_eval
from evaluator import evaluate_branch
from input import GOAL, SEED
from orchestrator import build_world_config
from branch_planner import plan_branch
from schemas import BranchPlan, EvalResult, RunResult, TickSnapshot, WorldConfig
from seed_parser import parse_seed
from simulation.runner import run_simulation

_BRANCH_IDS = list("ABCDEF")
_MAX_BRANCHES = 6


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def check_success_locally(
    snapshot: TickSnapshot,
    success_criteria: dict,
) -> bool:
    """
    Evaluate each criterion string against the snapshot using eval().
    Returns True only if every criterion passes.

    Criterion strings use field names as bare identifiers, e.g.:
        "our_rating >= 4.7"
        "our_rank <= 1"
    The snapshot dict is used as the eval namespace.
    """
    snap_dict = snapshot.model_dump()
    for field, expr in success_criteria.items():
        # Build a complete expression: "field op value"
        full_expr = f"{field} {expr}"
        try:
            if not eval(full_expr, {}, snap_dict):
                return False
        except Exception:
            return False
    return True


def format_strategy(
    plan: BranchPlan,
    snapshots: list[TickSnapshot],
) -> list[str]:
    """
    Produce a human-readable list describing the winning strategy.
    """
    lines: list[str] = []
    lines.append(f"Branch {plan.branch_id}: {plan.reasoning}")
    lines.append("")
    lines.append("Action schedule:")
    for action in plan.action_schedule:
        param_str = ", ".join(f"{k}={v}" for k, v in action.params.items())
        lines.append(f"  week {action.week:>2}  {action.type}  ({param_str})")

    if snapshots:
        final = snapshots[-1]
        lines.append("")
        lines.append("Final metrics:")
        lines.append(f"  rating:   {final.our_rating:.3f}")
        lines.append(f"  rank:     {final.our_rank}")
        lines.append(f"  reviews:  {final.review_count}")
        lines.append(f"  revenue:  {final.revenue:.2f}")

    return lines


def _short_run_id(length: int = 6) -> str:
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=length))


# ---------------------------------------------------------------------------
# Main loop
# ---------------------------------------------------------------------------

def run() -> RunResult:
    init_db()
    run_id = _short_run_id()

    print("=" * 70)
    print(f"  RUN {run_id}")
    print(f"  GOAL: {GOAL}")
    print("=" * 70)

    initial_conditions = parse_seed(SEED)
    world_config = build_world_config(GOAL, SEED)

    prior_evals: list[EvalResult] = []
    winning_branch_id: str | None = None
    winning_strategy: list[str] = []
    branches_run = 0

    for branch_id in _BRANCH_IDS[:_MAX_BRANCHES]:
        print(f"\n{'─' * 70}")
        print(f"  Planning branch {branch_id}  (prior branches: {branches_run})")
        print(f"{'─' * 70}")

        plan = plan_branch(world_config, initial_conditions, branch_id, prior_evals)
        save_branch(run_id, plan)

        snapshots = run_simulation(world_config, initial_conditions, plan)
        branches_run += 1

        final_snapshot = snapshots[-1]
        local_pass = check_success_locally(final_snapshot, world_config.success_criteria)

        eval_result = evaluate_branch(GOAL, world_config, plan, snapshots)
        save_eval(eval_result)
        prior_evals.append(eval_result)

        if local_pass or eval_result.passed:
            winning_branch_id = branch_id
            winning_strategy = format_strategy(plan, snapshots)
            break
        else:
            print(f"\n  Branch {branch_id} FAILED")
            print(f"  Bottleneck : {eval_result.bottleneck}")
            print(f"  Next hint  : {eval_result.next_branch_hint}")

    # ── Print result ──────────────────────────────────────────────────────────
    print("\n" + "=" * 70)

    if winning_branch_id:
        print(f"  ✓ SUCCESS on branch {winning_branch_id}")
        print("\n  WINNING STRATEGY:")
        for line in winning_strategy:
            print(f"    {line}")
    else:
        print("  ✗ No branch passed after 6 attempts")
        best = max(prior_evals, key=lambda e: e.score)
        print(f"\n  Best branch: {best.branch_id}  score={best.score:.3f}")
        print(f"  What worked: {', '.join(best.what_worked)}")
        print(f"  Bottleneck:  {best.bottleneck}")

    print("=" * 70 + "\n")

    return RunResult(
        run_id=run_id,
        goal=GOAL,
        passed=winning_branch_id is not None,
        winning_branch_id=winning_branch_id,
        winning_strategy=winning_strategy,
        branches_run=branches_run,
        all_evals=prior_evals,
    )


if __name__ == "__main__":
    run()


# =============================================================================
# STUB BLOCK — comment in for pre-merge testing before P1 branches merge.
# Replace the real imports at the top with these stubs to test main.py alone.
#
# Usage: swap the real import block at the top of this file with this block.
# Stub values use a generic coffee-shop scenario — NOT copied from mock_p1_output.
# =============================================================================
#
# from schemas import (
#     Action, ActionDef, BranchPlan, EvalResult, InitialConditions,
#     RunResult, TickSnapshot, WorldConfig,
# )
#
# GOAL = "Become the top-rated coffee shop downtown within 3 months"
# SEED = "Stub seed — 20 competitors, our rating 3.4, budget $6000"
#
# def parse_seed(seed: str) -> InitialConditions:
#     return InitialConditions(
#         our_starting_rating=3.4,
#         our_starting_reviews=6,
#         our_starting_rank=18,
#         competitor_count=20,
#         top_competitor_rating=4.5,
#         top_competitor_reviews=180,
#         avg_competitor_rating=3.7,
#         market_size_descriptor="small urban",
#         starting_budget=6000.0,
#         location_descriptor="downtown, moderate foot traffic",
#         price_level=2.0,
#     )
#
# def build_world_config(goal: str, seed: str) -> WorldConfig:
#     return WorldConfig(
#         tick_unit="week",
#         max_ticks=12,
#         num_agents=20,
#         agent_types=["regular", "newcomer"],
#         action_vocab=[
#             ActionDef(
#                 type="quality_improvement",
#                 description="Improve product quality",
#                 param_schema={"quality_boost": {"type": "float"}},
#             ),
#             ActionDef(
#                 type="marketing_push",
#                 description="Paid ads",
#                 param_schema={"budget": {"type": "float"}},
#             ),
#         ],
#         success_criteria={"our_rating": ">= 4.5", "our_rank": "<= 1"},
#         seed_summary="Stub summary.",
#     )
#
# def plan_branch(wc, ic, branch_id: str, prior_evals) -> BranchPlan:
#     return BranchPlan(
#         branch_id=branch_id,
#         parent_branch_id=None,
#         reasoning=f"Stub plan for branch {branch_id}",
#         action_schedule=[
#             Action(week=1, type="quality_improvement", params={"quality_boost": 0.15}),
#             Action(week=5, type="marketing_push",       params={"budget": 800.0}),
#             Action(week=9, type="quality_improvement", params={"quality_boost": 0.10}),
#         ],
#     )
#
# def run_simulation(wc, ic, plan) -> list[TickSnapshot]:
#     from simulation.runner import run_simulation as _real_run
#     return _real_run(wc, ic, plan)
#
# def evaluate_branch(goal, wc, plan, snaps) -> EvalResult:
#     final = snaps[-1] if snaps else None
#     passed = (
#         final is not None
#         and final.our_rating >= 4.5
#         and final.our_rank <= 1
#     )
#     return EvalResult(
#         branch_id=plan.branch_id,
#         passed=passed,
#         score=round(min(1.0, (final.our_rating / 4.5) * 0.8) if final else 0.0, 3),
#         bottleneck="rating growth too slow" if not passed else "none",
#         what_worked=["visit volume increased mid-run"],
#         suggested_mutations={"quality_improvement": {"quality_boost": 0.20}},
#         next_branch_hint="Increase quality investment earlier in the timeline.",
#     )
