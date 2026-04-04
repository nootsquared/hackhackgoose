"""
Externality scenarios for ensemble simulation.

Each scenario defines named parameter modifiers applied to the sim state and
config before running a trial, allowing strategies to be stress-tested under
different real-world conditions without changing the core simulation logic.

apply(state, config) modifies both dicts in-place before the tick loop starts.
config["hyper"] is always shallow-copied so the original hyper dict is safe.
"""

from __future__ import annotations

import copy
from dataclasses import dataclass
from typing import Callable


@dataclass
class ExternalityScenario:
    name: str
    description: str
    apply: Callable[[dict, dict], None]


# ---------------------------------------------------------------------------
# Scenario implementations
# ---------------------------------------------------------------------------

def _baseline(state: dict, config: dict) -> None:
    """Control condition — no modification."""
    pass


def _market_downturn(state: dict, config: dict) -> None:
    """
    Local foot traffic drops 40%; consumer spending turns cautious.
    Models a recession, seasonal dip, or neighbourhood decline.
    """
    config["num_agents"] = max(1, int(config["num_agents"] * 0.60))
    config["hyper"] = copy.copy(config["hyper"])
    config["hyper"]["visit_boost_decay"] = config["hyper"]["visit_boost_decay"] * 1.6
    config["hyper"]["review_fraction"] = config["hyper"]["review_fraction"] * 0.8


def _competitor_surge(state: dict, config: dict) -> None:
    """
    Top competitor launches aggressive quality + marketing blitz.
    Models a well-funded rival or a new entrant with momentum.
    """
    state["competitor_top_rating"] = min(5.0, state["competitor_top_rating"] + 0.30)
    config["hyper"] = copy.copy(config["hyper"])
    config["hyper"]["competitor_drift_rate"] = (
        config["hyper"]["competitor_drift_rate"] * 5.0
    )


def _viral_moment(state: dict, config: dict) -> None:
    """
    Unexpected viral social-media attention spikes early visits 3×.
    The visit multiplier is set very high but decays rapidly—
    this tests whether a strategy can convert a windfall into durable growth.
    """
    state["visit_multiplier"] = state.get("visit_multiplier", 1.0) * 3.0
    config["hyper"] = copy.copy(config["hyper"])
    # Faster decay so the spike collapses within 3–4 ticks unless sustained
    config["hyper"]["visit_boost_decay"] = min(
        0.9, config["hyper"]["visit_boost_decay"] * 3.0
    )


def _budget_shock(state: dict, config: dict) -> None:
    """
    Operational costs spike 40%; effective marketing and action budget shrinks.
    Models supply-chain disruption, sudden rent increases, or staff turnover costs.
    """
    state["budget"] = state.get("budget", config["starting_budget"]) * 0.60
    config["starting_budget"] = config["starting_budget"] * 0.60


def _regulatory_change(state: dict, config: dict) -> None:
    """
    New compliance requirements slow quality improvement pace by half.
    Models health-code overhauls, licensing delays, or permit bottlenecks.
    """
    config["hyper"] = copy.copy(config["hyper"])
    config["hyper"]["quality_boost_to_target"] = (
        config["hyper"]["quality_boost_to_target"] * 0.45
    )
    config["hyper"]["rating_ema_alpha"] = (
        config["hyper"]["rating_ema_alpha"] * 0.7
    )


# ---------------------------------------------------------------------------
# Canonical scenario list (order matters — index 0 is always baseline)
# ---------------------------------------------------------------------------

SCENARIOS: list[ExternalityScenario] = [
    ExternalityScenario(
        name="baseline",
        description="No external shocks — control condition",
        apply=_baseline,
    ),
    ExternalityScenario(
        name="market_downturn",
        description="Local foot traffic drops 40%; consumer spending turns cautious",
        apply=_market_downturn,
    ),
    ExternalityScenario(
        name="competitor_surge",
        description="Top competitor launches aggressive quality and marketing blitz",
        apply=_competitor_surge,
    ),
    ExternalityScenario(
        name="viral_moment",
        description="Unexpected viral attention triples early visits before decaying",
        apply=_viral_moment,
    ),
    ExternalityScenario(
        name="budget_shock",
        description="Operational costs spike 40%; effective action budget shrinks",
        apply=_budget_shock,
    ),
    ExternalityScenario(
        name="regulatory_change",
        description="Compliance requirements slow quality improvement pace by 55%",
        apply=_regulatory_change,
    ),
]
