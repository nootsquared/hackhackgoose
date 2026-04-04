"""
Ensemble simulation runner.

run_ensemble() runs one trial per externality scenario for a given strategy
(BranchPlan) and returns aggregate statistics: mean score, std dev, p(success),
floor (worst-case), ceiling (best-case), and per-trial breakdowns.

Trials are NOT persisted to the DB — ensemble runs are exploratory and would
bloat simulation.db with thousands of scratch rows.  Only the MCTS winner's
snapshots are persisted by the API layer when the search concludes.
"""

from __future__ import annotations

import copy
import hashlib
import math
import os
import random
import sys

_BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

import torch

from schemas import BranchPlan, EnsembleResult, InitialConditions, TickSnapshot, TrialResult, WorldConfig
from simulation.config_builder import build_sim_config
from simulation.externalities import SCENARIOS, ExternalityScenario
from simulation.substeps import run_tick
from simulation.torch_transition import StateTransitionNet


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def run_ensemble(
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    plan: BranchPlan,
    base_rng_seed: int = 42,
) -> EnsembleResult:
    """
    Run one trial per externality scenario and aggregate the results.

    Args:
        world_config:       WorldConfig produced by the orchestrator.
        initial_conditions: InitialConditions from the seed parser.
        plan:               BranchPlan to stress-test.
        base_rng_seed:      Base integer seed; each scenario gets a
                            deterministic derivation so runs are reproducible.

    Returns:
        EnsembleResult with mean/std/p_success/floor/ceiling + per-trial data.
    """
    trial_results: list[TrialResult] = []

    for i, scenario in enumerate(SCENARIOS):
        trial_seed = _derive_seed(plan.branch_id, base_rng_seed, i)
        snapshots = _run_trial(
            world_config=world_config,
            initial_conditions=initial_conditions,
            plan=plan,
            scenario=scenario,
            rng_seed=trial_seed,
        )
        final = snapshots[-1] if snapshots else None
        score = _compute_score(final, world_config.success_criteria) if final else 0.0
        passed = _check_passed(final, world_config.success_criteria) if final else False

        trial_results.append(TrialResult(
            scenario_name=scenario.name,
            scenario_description=scenario.description,
            score=round(score, 4),
            passed=passed,
            final_rating=round(final.our_rating, 4) if final else 0.0,
            final_rank=final.our_rank if final else 9999,
            final_revenue=round(final.revenue, 2) if final else 0.0,
            final_snapshot=final,
        ))

    scores = [t.score for t in trial_results]
    n = len(scores)
    mean_score = sum(scores) / n if n else 0.0
    variance = sum((s - mean_score) ** 2 for s in scores) / n if n else 0.0
    std_score = math.sqrt(variance)
    p_success = sum(1 for t in trial_results if t.passed) / n if n else 0.0
    floor_score = min(scores) if scores else 0.0
    ceiling_score = max(scores) if scores else 0.0
    robustness_index = (floor_score / ceiling_score) if ceiling_score > 0 else 0.0

    return EnsembleResult(
        mean_score=round(mean_score, 4),
        std_score=round(std_score, 4),
        p_success=round(p_success, 4),
        floor_score=round(floor_score, 4),
        ceiling_score=round(ceiling_score, 4),
        robustness_index=round(robustness_index, 4),
        trial_results=trial_results,
    )


# ---------------------------------------------------------------------------
# Internal: single trial (no DB writes)
# ---------------------------------------------------------------------------

def _run_trial(
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    plan: BranchPlan,
    scenario: ExternalityScenario,
    rng_seed: int,
) -> list[TickSnapshot]:
    """
    Run one simulation trial under the given externality scenario.

    State and config are deep-copied so the originals are never mutated.
    No DB persistence happens here.
    """
    config = build_sim_config(world_config, initial_conditions, plan)

    # Deep-copy hyper so scenario apply() can mutate it safely
    config["hyper"] = copy.copy(config["hyper"])

    rng = random.Random(rng_seed)
    torch.manual_seed(rng_seed)

    net = StateTransitionNet(
        vocab_size=config["action_vocab_size"],
        hidden_dims=(64, 32),
    ).to(config["device"])
    net.eval()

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
        "_config": config,
        "_net":    net,
        "_rng":    rng,
    }

    # Apply externality scenario modifications before any ticks run
    scenario.apply(state, config)

    snapshots: list[TickSnapshot] = []
    for tick in range(1, config["max_ticks"] + 1):
        snap = run_tick(state, tick, config["action_schedule"], plan.branch_id)
        snapshots.append(snap)

    return snapshots


# ---------------------------------------------------------------------------
# Scoring helpers
# ---------------------------------------------------------------------------

def _compute_score(snapshot: TickSnapshot, success_criteria: dict) -> float:
    """
    Return a 0–1 composite score reflecting how close the snapshot is to
    meeting all success criteria.

    For each criterion:
      - ">= threshold" → score = min(1, value / threshold)
      - "<= threshold" → score = min(1, threshold / max(value, 0.01))
    Final score is the geometric mean so all criteria must be strong.
    """
    snap_dict = snapshot.model_dump()
    per_criterion: list[float] = []

    for field, expr in success_criteria.items():
        val = snap_dict.get(field)
        if val is None:
            per_criterion.append(0.0)
            continue

        parts = expr.strip().split(None, 1)
        if len(parts) != 2:
            continue
        op, threshold_str = parts
        try:
            threshold = float(threshold_str)
        except ValueError:
            continue

        val_f = float(val)
        if op in (">=", ">"):
            s = min(1.0, val_f / threshold) if threshold > 0 else 1.0
        elif op in ("<=", "<"):
            s = min(1.0, threshold / max(val_f, 0.01))
        else:
            s = 0.0

        per_criterion.append(max(0.0, s))

    if not per_criterion:
        return 0.0

    # Geometric mean: all criteria must be good
    product = 1.0
    for s in per_criterion:
        product *= max(s, 1e-6)
    return product ** (1.0 / len(per_criterion))


def _check_passed(snapshot: TickSnapshot, success_criteria: dict) -> bool:
    """Return True only if every criterion is satisfied (mirrors main.py logic)."""
    snap_dict = snapshot.model_dump()
    for field, expr in success_criteria.items():
        full_expr = f"{field} {expr}"
        try:
            if not eval(full_expr, {}, snap_dict):  # noqa: S307
                return False
        except Exception:
            return False
    return True


def _derive_seed(branch_id: str, base_seed: int, scenario_idx: int) -> int:
    """Deterministic per-scenario seed derived from branch_id + base + scenario."""
    key = f"{branch_id}:{base_seed}:{scenario_idx}"
    digest = hashlib.md5(key.encode()).hexdigest()
    return int(digest, 16) % (2 ** 31)
