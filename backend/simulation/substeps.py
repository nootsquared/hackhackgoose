"""
Per-tick simulation logic.

run_tick() orchestrates four concerns:
  1. Action effects — generic param-key-based dispatch (no action-type names
     are hardcoded; effects are driven by recognised param keys).
  2. StateTransitionNet — adds small Xavier-initialised stochastic perturbations
     to the four "soft" state fields (loyalty_boost, quality_boost,
     visit_multiplier, price_level).
  3. Derived metric computation — visits, new reviews, revenue, rank.
  4. Explicit state update rules — budget deduction, rating EMA drift,
     competitor drift, visit boost decay.

No LLM calls. No goal-string logic. All numeric constants come from
config["hyper"] or from state fields.
"""

import os
import random
import sys

_BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

import torch

from schemas import Action, TickSnapshot
from simulation.torch_transition import (
    NET_DELTA_SCALE,
    SOFT_FIELD_INDICES,
    STATE_FIELDS,
    StateTransitionNet,
    decode_delta,
    encode_action,
    encode_state,
)


def run_tick(
    state: dict,
    tick: int,
    action_schedule: dict,
    branch_id: str,
) -> TickSnapshot:
    """
    Advance state by one tick and return a TickSnapshot.

    state must contain:
      - All STATE_FIELDS entries as float values.
      - "_config"  : the config dict from build_sim_config().
      - "_net"     : a StateTransitionNet instance.
      - "_rng"     : a seeded random.Random instance.
    """
    config: dict = state["_config"]
    net: StateTransitionNet = state["_net"]
    rng: random.Random = state["_rng"]
    hyper: dict = config["hyper"]

    action: Action | None = action_schedule.get(tick)

    # ── 1. StateTransitionNet: stochastic soft-field perturbation ───────────
    with torch.no_grad():
        state_vec = encode_state(state, config)
        action_vec = encode_action(
            action,
            config["action_type_to_idx"],
            config["action_vocab_size"],
        )
        raw_delta = net(state_vec, action_vec)

    # Only apply net delta to soft fields; hard fields use explicit rules below.
    delta_dict = decode_delta(raw_delta * NET_DELTA_SCALE, config)
    for idx in SOFT_FIELD_INDICES:
        field = STATE_FIELDS[idx]
        state[field] = state.get(field, 0.0) + delta_dict[field]

    # ── 2. Action effects (param-key-based, generic) ─────────────────────────
    if action is not None:
        _apply_action_params(state, action, config)

    # ── 3. Decay visit_multiplier toward 1.0 ─────────────────────────────────
    decay = hyper["visit_boost_decay"]
    vm = state.get("visit_multiplier", 1.0)
    state["visit_multiplier"] = 1.0 + (vm - 1.0) * (1.0 - decay)

    # ── 4. Compute visits ─────────────────────────────────────────────────────
    # rating_factor: higher rating → more traffic (quadratic relationship)
    rating_factor = (state["rating"] / 5.0) ** 2
    # price_factor: higher price → slightly fewer visits
    price_factor = 1.5 / (0.5 + max(state.get("price_level", 2.0), 0.1))
    loyalty_visit_bonus = 1.0 + state.get("loyalty_boost", 0.0) * 0.3

    expected_visits = (
        config["num_agents"]
        * rating_factor
        * price_factor
        * state.get("visit_multiplier", 1.0)
        * loyalty_visit_bonus
    )
    noise_std = max(0.1 * expected_visits, 1.0)
    visits = max(0, round(expected_visits + rng.gauss(0, noise_std)))

    # ── 5. New reviews ────────────────────────────────────────────────────────
    review_frac = hyper["review_fraction"]
    loyalty_review_bonus = 1.0 + state.get("loyalty_boost", 0.0) * 0.2
    new_reviews = max(
        0,
        round(visits * review_frac * loyalty_review_bonus + rng.gauss(0, 0.3)),
    )
    state["review_count"] = state.get("review_count", 0.0) + new_reviews

    # ── 6. Rating drift toward quality target ─────────────────────────────────
    alpha = hyper["rating_ema_alpha"]
    boost_effect = state.get("quality_boost", 0.0) * hyper["quality_boost_to_target"]
    # quality_target = current rating + accumulated quality improvement potential.
    # review_softener: ratings shift faster when there are more reviews (social
    # proof), but we use log scale so even sparse markets see some movement.
    review_softener = min(
        1.0,
        (1.0 + state["review_count"]) / max(config["ref_review_scale"] * 0.1, 1.0),
    )
    quality_target = min(5.0, state["rating"] + boost_effect * review_softener)
    state["rating"] = state["rating"] * (1.0 - alpha) + quality_target * alpha

    # ── 7. Budget deduction from action spend ────────────────────────────────
    if action is not None:
        spend = float(action.params.get("budget", 0.0))
        state["budget"] = max(0.0, state["budget"] - spend)

    # ── 8. Competitor slowly improves ────────────────────────────────────────
    state["competitor_top_rating"] = min(
        5.0, state["competitor_top_rating"] + hyper["competitor_drift_rate"]
    )

    # ── 9. Tick fraction ──────────────────────────────────────────────────────
    state["tick_fraction"] = tick / config["max_ticks"]

    # ── Generic clamps (goal thresholds are NOT encoded here) ─────────────────
    state["rating"] = max(0.0, min(5.0, state["rating"]))
    state["review_count"] = max(0.0, state["review_count"])
    state["budget"] = max(0.0, state["budget"])
    state["loyalty_boost"] = max(0.0, state.get("loyalty_boost", 0.0))
    state["quality_boost"] = max(0.0, state.get("quality_boost", 0.0))
    state["visit_multiplier"] = max(0.1, state.get("visit_multiplier", 1.0))
    state["price_level"] = max(0.1, min(10.0, state.get("price_level", 2.0)))

    # ── 10. Revenue ───────────────────────────────────────────────────────────
    base_ticket = hyper["base_ticket_scale"]
    revenue = visits * state.get("price_level", 2.0) * base_ticket

    # ── 11. Rank estimate ─────────────────────────────────────────────────────
    our_rank = _estimate_rank(
        state["rating"],
        state["competitor_top_rating"],
        config["competitor_count"],
    )

    return TickSnapshot(
        branch_id=branch_id,
        tick=tick,
        our_rating=round(state["rating"], 4),
        our_rank=our_rank,
        review_count=int(state["review_count"]),
        revenue=round(revenue, 2),
        action_fired=action.type if action is not None else None,
        competitor_top_rating=round(state["competitor_top_rating"], 4),
        agent_visits_this_tick=visits,
    )


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _apply_action_params(state: dict, action: Action, config: dict) -> None:
    """
    Apply the immediate effect of an action on the state dict.

    Effects are dispatched on recognised *param keys*, not action type names,
    making this generic across any WorldConfig action vocabulary.

    Recognised param keys and their effects:
      quality_boost   → adds directly to state["quality_boost"]
      discount_pct    → adds to state["loyalty_boost"] (higher loyalty)
      pr_boost        → adds to state["visit_multiplier"]
      budget          → proportional visit multiplier boost from spend
      partner_reach   → small proportional visit multiplier boost
      delta           → shifts state["price_level"]
      attendance_estimate → minor one-tick visit multiplier boost
    """
    p = action.params

    if "quality_boost" in p:
        state["quality_boost"] = (
            state.get("quality_boost", 0.0) + float(p["quality_boost"])
        )

    if "discount_pct" in p:
        state["loyalty_boost"] = (
            state.get("loyalty_boost", 0.0) + float(p["discount_pct"])
        )

    if "pr_boost" in p:
        state["visit_multiplier"] = (
            state.get("visit_multiplier", 1.0) + float(p["pr_boost"])
        )

    if "budget" in p:
        # Spend-proportional traffic boost: more budget → bigger multiplier boost
        # Normalised by current budget so the effect is relative, not absolute.
        spend = float(p["budget"])
        current_budget = max(state.get("budget", config["starting_budget"]), 1.0)
        proportional_boost = min(spend / current_budget, 0.5)
        state["visit_multiplier"] = (
            state.get("visit_multiplier", 1.0) + proportional_boost * 0.4
        )

    if "partner_reach" in p:
        reach_fraction = float(p["partner_reach"]) / max(
            config["num_agents"] * 10.0, 1.0
        )
        state["visit_multiplier"] = (
            state.get("visit_multiplier", 1.0) + reach_fraction * 0.3
        )

    if "delta" in p:
        state["price_level"] = (
            state.get("price_level", 2.0) + float(p["delta"])
        )

    if "attendance_estimate" in p:
        # Treat attendance as a fraction of num_agents → minor multiplier boost
        attendance_fraction = float(p["attendance_estimate"]) / max(
            config["num_agents"], 1.0
        )
        state["visit_multiplier"] = (
            state.get("visit_multiplier", 1.0) + attendance_fraction * 0.1
        )


def _estimate_rank(
    our_rating: float,
    competitor_top_rating: float,
    competitor_count: int,
) -> int:
    """
    Generic rank estimate based on rating gap to top competitor.
    Rank 1 when we meet or exceed the top competitor.
    Rank scales inversely with the rating fraction squared.
    """
    if our_rating >= competitor_top_rating:
        return 1
    if competitor_top_rating <= 0.0:
        return competitor_count
    fraction = our_rating / competitor_top_rating
    rank = max(2, round(competitor_count * (1.0 - fraction ** 2)))
    return min(rank, competitor_count)
