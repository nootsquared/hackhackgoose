"""
End-to-end test using mock_p1_output.py as the P1 fixture.

No LLM calls — the evaluator is stubbed with a local check against
success_criteria. Exercises the full P2 pipeline:
  config_builder → torch_transition → substeps → runner → stub_evaluator → db

Run from backend/:
    python test_mock.py
    python test_mock.py --all-branches   # runs plans A–C with mutated params
"""

import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from db import init_db, save_branch, save_eval
from mock_p1_output import (
    MOCK_BRANCH_PLAN_A,
    MOCK_INITIAL_CONDITIONS,
    MOCK_WORLD_CONFIG,
)
from schemas import Action, BranchPlan, EvalResult, TickSnapshot
from simulation.runner import run_simulation


# ---------------------------------------------------------------------------
# Stub evaluator — no LLM call
# ---------------------------------------------------------------------------

def stub_evaluate(
    goal: str,
    world_config,
    plan: BranchPlan,
    snapshots: list[TickSnapshot],
) -> EvalResult:
    """
    Local stand-in for evaluate_branch().

    Checks success_criteria directly against the final snapshot, computes a
    proportional score, and produces plausible mutation suggestions based on
    which criteria were missed.
    """
    if not snapshots:
        raise ValueError("No snapshots to evaluate")

    final = snapshots[-1]
    snap_dict = final.model_dump()
    criteria = world_config.success_criteria

    # Check each criterion and track how close we are
    passed_all = True
    scores: list[float] = []
    missed: list[str] = []

    for field, expr in criteria.items():
        full_expr = f"{field} {expr}"
        try:
            ok = eval(full_expr, {}, snap_dict)
        except Exception:
            ok = False

        if not ok:
            passed_all = False
            missed.append(f"{field} {expr} (actual: {snap_dict.get(field, '?')})")

        # Proportional progress score for this criterion
        op, threshold = expr.split(None, 1)
        try:
            t = float(threshold)
            v = float(snap_dict.get(field, 0))
            if op in (">=", ">"):
                scores.append(min(1.0, v / t) if t > 0 else 1.0)
            elif op in ("<=", "<"):
                scores.append(min(1.0, t / v) if v > 0 else 1.0)
            else:
                scores.append(1.0 if ok else 0.0)
        except (ValueError, ZeroDivisionError):
            scores.append(1.0 if ok else 0.0)

    overall_score = round((sum(scores) / len(scores)) if scores else 0.0, 4)

    # Identify bottleneck from tick trend
    bottleneck = _identify_bottleneck(snapshots, missed)

    # Generic mutation suggestions: push quality and traffic harder
    mutations: dict = {}
    if any("our_rating" in m for m in missed):
        mutations["staff_training"] = {"quality_boost": 0.15}
        mutations["menu_change"] = {"quality_boost": 0.18, "items_added": 3}
    if any("our_rank" in m for m in missed):
        mutations["marketing_push"] = {"budget": 2500.0, "channel": "instagram", "duration_weeks": 3}
        mutations["event"] = {"attendance_estimate": 130, "pr_boost": 0.25}

    what_worked = _what_worked(snapshots)
    next_hint = _next_hint(missed, snapshots)

    return EvalResult(
        branch_id=plan.branch_id,
        passed=passed_all,
        score=overall_score,
        bottleneck=bottleneck,
        what_worked=what_worked,
        suggested_mutations=mutations,
        next_branch_hint=next_hint,
    )


def _identify_bottleneck(snapshots: list[TickSnapshot], missed: list[str]) -> str:
    if not missed:
        return "none"
    # Find the tick range where rating growth slowed most
    if len(snapshots) < 2:
        return f"Criteria not met: {'; '.join(missed)}"
    mid = len(snapshots) // 2
    early_growth = snapshots[mid].our_rating - snapshots[0].our_rating
    late_growth  = snapshots[-1].our_rating - snapshots[mid].our_rating
    slow_half    = "ticks 1–{} (early)".format(mid) if early_growth < late_growth else \
                   "ticks {}–{} (late)".format(mid, len(snapshots))
    return (
        f"Rating growth stalled in {slow_half}; "
        f"final={snapshots[-1].our_rating:.3f}. "
        f"Missed: {'; '.join(missed)}"
    )


def _what_worked(snapshots: list[TickSnapshot]) -> list[str]:
    if not snapshots:
        return []
    results: list[str] = []
    # Review growth
    review_gain = snapshots[-1].review_count - snapshots[0].review_count
    if review_gain > 0:
        results.append(f"Review count grew by {review_gain} over the run")
    # Peak visit week
    peak = max(snapshots, key=lambda s: s.agent_visits_this_tick)
    results.append(
        f"Peak visits ({peak.agent_visits_this_tick}) at tick {peak.tick}"
        + (f" after {peak.action_fired}" if peak.action_fired else "")
    )
    # Best revenue tick
    best_rev = max(snapshots, key=lambda s: s.revenue)
    results.append(f"Best revenue {best_rev.revenue:.0f} at tick {best_rev.tick}")
    # Rating trend
    rating_gain = snapshots[-1].our_rating - snapshots[0].our_rating
    if rating_gain > 0:
        results.append(f"Rating improved by {rating_gain:.3f} stars overall")
    return results[:4]


def _next_hint(missed: list[str], snapshots: list[TickSnapshot]) -> str:
    if not missed:
        return "Maintain current strategy; optimise budget allocation."
    if any("our_rating" in m for m in missed):
        return (
            "Concentrate high-quality-boost actions in weeks 1–6 to compound "
            "rating gains early, then use marketing to lock in the lead."
        )
    if any("our_rank" in m for m in missed):
        return (
            "Launch a sustained event + partnership combo in weeks 8–14 to "
            "spike visits and out-pace competitor rating drift."
        )
    return "Increase action density in the second half of the timeline."


# ---------------------------------------------------------------------------
# Mutated plans for --all-branches mode
# ---------------------------------------------------------------------------

def _make_plan_b() -> BranchPlan:
    """Heavier quality investment up front, lighter marketing."""
    return BranchPlan(
        branch_id="B",
        parent_branch_id="A",
        reasoning=(
            "Hypothesis: front-loading quality actions (staff training + menu "
            "change) in weeks 1–4 accelerates rating compounding, reducing "
            "reliance on late marketing spend."
        ),
        action_schedule=[
            Action(week=1,  type="staff_training",  params={"quality_boost": 0.15}),
            Action(week=2,  type="menu_change",      params={"items_added": 3, "quality_boost": 0.18}),
            Action(week=4,  type="staff_training",   params={"quality_boost": 0.10}),
            Action(week=6,  type="event",            params={"attendance_estimate": 110, "pr_boost": 0.22}),
            Action(week=8,  type="loyalty_program",  params={"discount_pct": 0.12, "threshold_visits": 4}),
            Action(week=12, type="marketing_push",   params={"budget": 1800.0, "channel": "instagram", "duration_weeks": 3}),
            Action(week=17, type="partnership",      params={"partner_reach": 350, "duration_weeks": 3}),
            Action(week=21, type="event",            params={"attendance_estimate": 140, "pr_boost": 0.18}),
            Action(week=24, type="marketing_push",   params={"budget": 1200.0, "channel": "google", "duration_weeks": 2}),
        ],
    )


def _make_plan_c() -> BranchPlan:
    """Event-heavy strategy to grow review volume fast."""
    return BranchPlan(
        branch_id="C",
        parent_branch_id="B",
        reasoning=(
            "Hypothesis: running events every 4–5 weeks generates enough "
            "review velocity that organic rating improvement overtakes "
            "competitors without heavy ad spend."
        ),
        action_schedule=[
            Action(week=1,  type="menu_change",     params={"items_added": 2, "quality_boost": 0.12}),
            Action(week=3,  type="event",           params={"attendance_estimate": 100, "pr_boost": 0.20}),
            Action(week=5,  type="staff_training",  params={"quality_boost": 0.10}),
            Action(week=7,  type="event",           params={"attendance_estimate": 120, "pr_boost": 0.22}),
            Action(week=10, type="loyalty_program", params={"discount_pct": 0.10, "threshold_visits": 5}),
            Action(week=12, type="event",           params={"attendance_estimate": 130, "pr_boost": 0.20}),
            Action(week=15, type="staff_training",  params={"quality_boost": 0.12}),
            Action(week=18, type="event",           params={"attendance_estimate": 150, "pr_boost": 0.25}),
            Action(week=21, type="marketing_push",  params={"budget": 1500.0, "channel": "tiktok", "duration_weeks": 2}),
            Action(week=24, type="event",           params={"attendance_estimate": 160, "pr_boost": 0.20}),
        ],
    )


# ---------------------------------------------------------------------------
# Run
# ---------------------------------------------------------------------------

def run_branch(run_id: str, plan: BranchPlan, goal: str) -> EvalResult:
    print(f"\n{'=' * 70}")
    print(f"  Branch {plan.branch_id}")
    print(f"  {plan.reasoning[:80]}")
    print(f"{'=' * 70}")

    save_branch(run_id, plan)
    snapshots = run_simulation(MOCK_WORLD_CONFIG, MOCK_INITIAL_CONDITIONS, plan)

    result = stub_evaluate(goal, MOCK_WORLD_CONFIG, plan, snapshots)
    save_eval(result)

    print(f"\n  [stub eval] passed={result.passed}  score={result.score:.4f}")
    print(f"  [stub eval] bottleneck: {result.bottleneck}")
    print(f"  [stub eval] what worked: {result.what_worked}")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Test sim engine with mock P1 output")
    parser.add_argument(
        "--all-branches",
        action="store_true",
        help="Run plans A, B, and C instead of just A",
    )
    args = parser.parse_args()

    init_db()
    run_id = "MOCK01"
    goal = "Become the #1 rated bakery in Austin within 6 months"

    plans = [MOCK_BRANCH_PLAN_A]
    if args.all_branches:
        plans += [_make_plan_b(), _make_plan_c()]

    evals: list[EvalResult] = []
    winner: EvalResult | None = None

    for plan in plans:
        result = run_branch(run_id, plan, goal)
        evals.append(result)
        if result.passed:
            winner = result
            break

    print(f"\n{'=' * 70}")
    if winner:
        print(f"  SUCCESS on branch {winner.branch_id}  score={winner.score:.4f}")
    else:
        best = max(evals, key=lambda e: e.score)
        print(f"  No branch passed. Best: branch {best.branch_id}  score={best.score:.4f}")
        print(f"  Bottleneck : {best.bottleneck}")
        print(f"  Next hint  : {best.next_branch_hint}")
    print(f"{'=' * 70}\n")


if __name__ == "__main__":
    main()
