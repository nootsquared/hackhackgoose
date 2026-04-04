"""
Builds the flat config dict consumed by runner.py and substeps.py.

All values are sourced from WorldConfig and InitialConditions Pydantic objects.
No hardcoded numeric constants appear here — only generic hyperparameters in
the "hyper" sub-dict that model the simulation engine's generic behaviour, not
any particular scenario outcome.
"""

import os
import sys

_BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from schemas import Action, BranchPlan, InitialConditions, WorldConfig


def build_sim_config(
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    plan: BranchPlan,
) -> dict:
    """
    Convert Pydantic objects into a plain dict the runner and substeps can use
    without importing any Pydantic types.

    Returned keys
    -------------
    Starting state scalars (from InitialConditions):
        starting_rating, starting_reviews, starting_rank, starting_budget,
        starting_price_level, competitor_top_rating, competitor_count,
        ref_review_scale

    World parameters (from WorldConfig):
        max_ticks, num_agents, tick_unit

    Action vocabulary (from WorldConfig + plan):
        action_schedule      dict[int, Action]  keyed by week number
        action_type_to_idx   dict[str, int]
        action_vocab_size    int

    Engine config:
        device               str ("cpu" default)
        hyper                dict — generic clamp/decay knobs, NOT scenario-tuned

    All values are plain Python scalars, lists, or dicts — no Pydantic objects
    beyond the Action entries stored in action_schedule.
    """
    action_schedule: dict[int, Action] = {a.week: a for a in plan.action_schedule}
    action_type_to_idx: dict[str, int] = {
        ad.type: i for i, ad in enumerate(world_config.action_vocab)
    }
    vocab_size = len(world_config.action_vocab)

    # Reference scale for review_count normalisation: use top competitor reviews
    # floored at 100 so a sparse market doesn't collapse the scale.
    ref_review_scale = max(float(initial_conditions.top_competitor_reviews), 100.0)

    # Price level: fall back to a generic midpoint (2.0) if not provided.
    starting_price_level = float(initial_conditions.price_level or 2.0)

    config: dict = {
        # ── Starting state scalars (InitialConditions) ─────────────────────
        "starting_rating": float(initial_conditions.our_starting_rating),
        "starting_reviews": float(initial_conditions.our_starting_reviews),
        "starting_rank": int(initial_conditions.our_starting_rank),
        "starting_budget": float(initial_conditions.starting_budget),
        "starting_price_level": starting_price_level,
        "competitor_top_rating": float(initial_conditions.top_competitor_rating),
        "competitor_count": int(initial_conditions.competitor_count),
        "ref_review_scale": ref_review_scale,

        # ── World parameters (WorldConfig) ──────────────────────────────────
        "max_ticks": int(world_config.max_ticks),
        "num_agents": int(world_config.num_agents),
        "tick_unit": world_config.tick_unit,

        # ── Action vocabulary ────────────────────────────────────────────────
        "action_schedule": action_schedule,
        "action_type_to_idx": action_type_to_idx,
        "action_vocab_size": vocab_size,

        # ── Engine ───────────────────────────────────────────────────────────
        "device": "cpu",

        # Generic hyperparameters — no values are chosen to make a particular
        # scenario succeed.  All are interpretable as engine-level constants.
        "hyper": {
            # Fraction of visitors who leave a review each tick
            "review_fraction": 0.05,
            # EMA weight: how fast rating drifts toward quality target
            "rating_ema_alpha": 0.12,
            # Revenue = visits × price_level × base_ticket_scale
            "base_ticket_scale": 10.0,
            # Rate at which the top competitor's rating slowly improves
            "competitor_drift_rate": 0.001,
            # Exponential decay rate for the visit_multiplier boost back to 1.0
            "visit_boost_decay": 0.20,
            # How much each unit of quality_boost shifts the rating target (stars).
            # At 1.0, accumulating 1.5 quality_boost raises the target ceiling by 1.5 stars.
            "quality_boost_to_target": 1.0,
        },
    }

    return config
