"""
Simulation runner.

run_simulation() is the public entry point called by main.py.
It builds a config dict, initialises state entirely from that config,
loops over ticks calling run_tick(), saves each snapshot to the DB,
and returns the full list of TickSnapshots.

__main__ block: two synthetic fixtures with different parameters to prove
genericity — no imports from mock_p1_output or input.py.
"""

import hashlib
import os
import random
import sys

_BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

import torch

from db import init_db, save_snapshot
from schemas import BranchPlan, InitialConditions, TickSnapshot, WorldConfig
from simulation.config_builder import build_sim_config
from simulation.substeps import run_tick
from simulation.torch_transition import StateTransitionNet


def run_simulation(
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    plan: BranchPlan,
    rng_seed: int = 42,
) -> list[TickSnapshot]:
    """
    Run a full simulation branch and return all TickSnapshots.

    Every snapshot is persisted to the DB via save_snapshot().
    Do NOT call save_snapshot() again from the caller (main.py).

    Args:
        world_config:        WorldConfig from orchestrator.
        initial_conditions:  InitialConditions from seed_parser.
        plan:                BranchPlan from branch_planner.
        rng_seed:            Integer seed for reproducibility. Derived per branch.

    Returns:
        list[TickSnapshot] of length world_config.max_ticks.
    """
    config = build_sim_config(world_config, initial_conditions, plan)

    # Seed both Python RNG and torch deterministically from branch_id + seed
    branch_seed = _branch_seed(plan.branch_id, rng_seed)
    rng = random.Random(branch_seed)
    torch.manual_seed(branch_seed)

    # Instantiate the transition net (inference only in v1)
    net = StateTransitionNet(
        vocab_size=config["action_vocab_size"],
        hidden_dims=(64, 32),
    ).to(config["device"])
    net.eval()

    # Initialise state dict entirely from config — no hardcoded values
    state: dict = {
        "rating":                config["starting_rating"],
        "review_count":          config["starting_reviews"],
        "budget":                config["starting_budget"],
        "competitor_top_rating": config["competitor_top_rating"],
        "loyalty_boost":         0.0,
        "quality_boost":         0.0,
        "visit_multiplier":      1.0,
        "price_level":           config["starting_price_level"],
        "tick_fraction":         0.0,
        # Private runner state — not part of the simulation state vector
        "_config": config,
        "_net":    net,
        "_rng":    rng,
    }

    snapshots: list[TickSnapshot] = []

    print(f"\n{'─'*60}")
    print(f"  Branch {plan.branch_id}  |  ticks: {config['max_ticks']}  |  seed: {branch_seed}")
    print(f"  Reasoning: {plan.reasoning[:80]}...")
    print(f"{'─'*60}")
    print(f"  {'tick':>4}  {'rating':>7}  {'rank':>5}  {'reviews':>8}  "
          f"{'visits':>7}  {'revenue':>9}  {'action'}")
    print(f"  {'----':>4}  {'------':>7}  {'----':>5}  {'-------':>8}  "
          f"{'------':>7}  {'-------':>9}  {'------'}")

    for tick in range(1, config["max_ticks"] + 1):
        snap = run_tick(state, tick, config["action_schedule"], plan.branch_id)
        save_snapshot(snap)
        snapshots.append(snap)

        action_label = snap.action_fired or ""
        print(
            f"  {snap.tick:>4}  {snap.our_rating:>7.3f}  {snap.our_rank:>5}  "
            f"{snap.review_count:>8}  {snap.agent_visits_this_tick:>7}  "
            f"{snap.revenue:>9.2f}  {action_label}"
        )

    final = snapshots[-1]
    print(f"{'─'*60}")
    print(
        f"  Final → rating={final.our_rating:.3f}  rank={final.our_rank}  "
        f"reviews={final.review_count}  revenue={final.revenue:.2f}"
    )
    print(f"{'─'*60}\n")

    return snapshots


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _branch_seed(branch_id: str, base_seed: int) -> int:
    """Derive a deterministic integer seed from branch_id and base seed."""
    digest = hashlib.md5(f"{branch_id}:{base_seed}".encode()).hexdigest()
    return int(digest, 16) % (2 ** 31)


# ---------------------------------------------------------------------------
# __main__ — two synthetic fixtures; does NOT import mock_p1_output or input.py
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    from schemas import Action, ActionDef, BranchPlan, InitialConditions, WorldConfig

    init_db()

    # ── Fixture A: small market, short horizon, tight budget ─────────────────
    ic_a = InitialConditions(
        our_starting_rating=3.0,
        our_starting_reviews=5,
        our_starting_rank=30,
        competitor_count=30,
        top_competitor_rating=4.5,
        top_competitor_reviews=200,
        avg_competitor_rating=3.6,
        market_size_descriptor="small suburban market",
        starting_budget=5000.0,
        location_descriptor="strip mall, moderate foot traffic",
        price_level=1.8,
        estimated_weekly_visitors=300,
    )
    wc_a = WorldConfig(
        tick_unit="week",
        max_ticks=12,
        num_agents=30,
        agent_types=["regular", "newcomer", "deal_seeker"],
        action_vocab=[
            ActionDef(
                type="marketing_push",
                description="Paid ad campaign",
                param_schema={"budget": {"type": "float"}, "duration_weeks": {"type": "int"}},
            ),
            ActionDef(
                type="quality_improvement",
                description="Menu and service quality upgrade",
                param_schema={"quality_boost": {"type": "float"}},
            ),
            ActionDef(
                type="loyalty_program",
                description="Repeat-visit discount program",
                param_schema={"discount_pct": {"type": "float"}, "threshold_visits": {"type": "int"}},
            ),
        ],
        success_criteria={"our_rating": ">= 4.5", "our_rank": "<= 1"},
        seed_summary="Small suburban market; 30 competitors; top at 4.5 stars.",
    )
    plan_a = BranchPlan(
        branch_id="SYN_A",
        parent_branch_id=None,
        reasoning="Focus on quality improvement early to build organic review volume.",
        action_schedule=[
            Action(week=1,  type="quality_improvement", params={"quality_boost": 0.15}),
            Action(week=3,  type="marketing_push",       params={"budget": 800.0, "duration_weeks": 2}),
            Action(week=6,  type="loyalty_program",      params={"discount_pct": 0.12, "threshold_visits": 4}),
            Action(week=9,  type="quality_improvement",  params={"quality_boost": 0.10}),
            Action(week=11, type="marketing_push",       params={"budget": 600.0, "duration_weeks": 1}),
        ],
    )

    print("\n" + "=" * 60)
    print("FIXTURE A — small market / 12 ticks / $5k budget")
    print("=" * 60)
    run_simulation(wc_a, ic_a, plan_a, rng_seed=7)

    # ── Fixture B: large market, long horizon, larger budget ─────────────────
    ic_b = InitialConditions(
        our_starting_rating=2.8,
        our_starting_reviews=2,
        our_starting_rank=90,
        competitor_count=90,
        top_competitor_rating=4.8,
        top_competitor_reviews=900,
        avg_competitor_rating=3.5,
        market_size_descriptor="large metro market",
        starting_budget=25000.0,
        location_descriptor="city centre, high foot traffic",
        price_level=3.0,
        estimated_weekly_visitors=2000,
    )
    wc_b = WorldConfig(
        tick_unit="week",
        max_ticks=24,
        num_agents=90,
        agent_types=["local_regular", "tourist", "food_critic", "deal_seeker", "commuter"],
        action_vocab=[
            ActionDef(
                type="event",
                description="Community event to drive visits",
                param_schema={"attendance_estimate": {"type": "int"}, "pr_boost": {"type": "float"}},
            ),
            ActionDef(
                type="partnership",
                description="Co-marketing with complementary business",
                param_schema={"partner_reach": {"type": "int"}, "duration_weeks": {"type": "int"}},
            ),
            ActionDef(
                type="staff_training",
                description="Service quality upgrade",
                param_schema={"quality_boost": {"type": "float"}},
            ),
            ActionDef(
                type="pricing_shift",
                description="Adjust price tier",
                param_schema={"delta": {"type": "float"}},
            ),
            ActionDef(
                type="marketing_push",
                description="Paid advertising",
                param_schema={"budget": {"type": "float"}, "channel": {"type": "str"}},
            ),
        ],
        success_criteria={"our_rating": ">= 4.8", "our_rank": "<= 1"},
        seed_summary="Large metro market; 90 competitors; top at 4.8 stars.",
    )
    plan_b = BranchPlan(
        branch_id="SYN_B",
        parent_branch_id=None,
        reasoning="Aggressive event and partnership strategy to rapidly grow review volume.",
        action_schedule=[
            Action(week=2,  type="staff_training", params={"quality_boost": 0.12}),
            Action(week=4,  type="event",          params={"attendance_estimate": 150, "pr_boost": 0.25}),
            Action(week=7,  type="partnership",    params={"partner_reach": 500, "duration_weeks": 3}),
            Action(week=10, type="marketing_push", params={"budget": 3000.0, "channel": "social"}),
            Action(week=13, type="staff_training", params={"quality_boost": 0.10}),
            Action(week=16, type="event",          params={"attendance_estimate": 200, "pr_boost": 0.20}),
            Action(week=20, type="marketing_push", params={"budget": 2500.0, "channel": "search"}),
            Action(week=23, type="pricing_shift",  params={"delta": -0.2}),
        ],
    )

    print("\n" + "=" * 60)
    print("FIXTURE B — large market / 24 ticks / $25k budget")
    print("=" * 60)
    run_simulation(wc_b, ic_b, plan_b, rng_seed=13)
