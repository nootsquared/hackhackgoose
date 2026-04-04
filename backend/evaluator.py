"""
Branch evaluator — LLM call only.

evaluate_branch() downsamples the tick list, packages it with the goal and
success criteria, sends it to claude-sonnet-4-5, and parses the response into
an EvalResult.

No simulation logic here. No imports from mock_p1_output.
"""

import json
import os
import sys

_BACKEND = os.path.dirname(os.path.abspath(__file__))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from llm_config import get_anthropic_client, get_anthropic_model, get_max_tokens
from schemas import BranchPlan, EvalResult, TickSnapshot, WorldConfig

_PROMPT_PATH = os.path.join(os.path.dirname(__file__), "prompts", "evaluator.txt")


def evaluate_branch(
    goal: str,
    world_config: WorldConfig,
    plan: BranchPlan,
    snapshots: list[TickSnapshot],
) -> EvalResult:
    """
    Evaluate a completed simulation branch with an LLM and return EvalResult.

    Tick list is downsampled to ≤ 12 evenly spaced entries to keep token count
    manageable regardless of max_ticks.

    Args:
        goal:         The natural-language goal string (from input.py).
        world_config: WorldConfig produced by orchestrator.
        plan:         BranchPlan that was executed.
        snapshots:    All TickSnapshots from run_simulation().

    Returns:
        EvalResult parsed from LLM JSON response.
    """
    if not snapshots:
        raise ValueError("snapshots list is empty; cannot evaluate")

    sampled = _downsample(snapshots, target=12)
    final = snapshots[-1]

    payload = {
        "goal": goal,
        "success_criteria": world_config.success_criteria,
        "branch_plan": plan.model_dump(),
        "final_snapshot": final.model_dump(),
        "key_tick_samples": [s.model_dump() for s in sampled],
    }

    with open(_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    client = get_anthropic_client()
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=get_max_tokens(),
        system=system_prompt,
        messages=[{"role": "user", "content": json.dumps(payload)}],
    )

    raw = message.content[0].text.strip()
    raw = _strip_fences(raw)

    result = EvalResult(**json.loads(raw))

    print(
        f"  [eval] branch={result.branch_id}  passed={result.passed}  "
        f"score={result.score:.3f}"
    )
    print(f"  [eval] bottleneck: {result.bottleneck}")

    return result


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _downsample(snapshots: list[TickSnapshot], target: int) -> list[TickSnapshot]:
    """Return up to `target` evenly spaced snapshots including the final tick."""
    n = len(snapshots)
    if n <= target:
        return snapshots
    indices = [round(i * (n - 1) / (target - 1)) for i in range(target)]
    seen: set[int] = set()
    result: list[TickSnapshot] = []
    for idx in indices:
        if idx not in seen:
            seen.add(idx)
            result.append(snapshots[idx])
    # Always include last snapshot
    if (n - 1) not in seen:
        result.append(snapshots[-1])
    return result


def _strip_fences(text: str) -> str:
    """Remove markdown code fences if the LLM wraps its JSON response."""
    if text.startswith("```"):
        lines = text.splitlines()
        # Drop first line (```json or ```) and last line (```)
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


# ---------------------------------------------------------------------------
# __main__ — runs a full mini simulation then evaluates it
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    from db import init_db
    from schemas import Action, ActionDef, BranchPlan, InitialConditions, WorldConfig
    from simulation.runner import run_simulation

    init_db()

    ic = InitialConditions(
        our_starting_rating=3.1,
        our_starting_reviews=8,
        our_starting_rank=40,
        competitor_count=40,
        top_competitor_rating=4.6,
        top_competitor_reviews=300,
        avg_competitor_rating=3.7,
        market_size_descriptor="medium suburban",
        starting_budget=10000.0,
        location_descriptor="high-street, good foot traffic",
        price_level=2.2,
    )
    wc = WorldConfig(
        tick_unit="week",
        max_ticks=16,
        num_agents=40,
        agent_types=["regular", "newcomer", "explorer"],
        action_vocab=[
            ActionDef(
                type="marketing_push",
                description="Paid ads",
                param_schema={"budget": {"type": "float"}, "duration_weeks": {"type": "int"}},
            ),
            ActionDef(
                type="quality_improvement",
                description="Service and product quality",
                param_schema={"quality_boost": {"type": "float"}},
            ),
            ActionDef(
                type="event",
                description="Community event",
                param_schema={"attendance_estimate": {"type": "int"}, "pr_boost": {"type": "float"}},
            ),
        ],
        success_criteria={"our_rating": ">= 4.6", "our_rank": "<= 1"},
        seed_summary="Mid-size suburban market; top at 4.6 stars; 40 competitors.",
    )
    plan = BranchPlan(
        branch_id="EVAL_TEST",
        parent_branch_id=None,
        reasoning="Quality-first strategy with mid-run marketing push.",
        action_schedule=[
            Action(week=1,  type="quality_improvement", params={"quality_boost": 0.18}),
            Action(week=4,  type="marketing_push",       params={"budget": 1200.0, "duration_weeks": 2}),
            Action(week=7,  type="event",                params={"attendance_estimate": 80, "pr_boost": 0.18}),
            Action(week=11, type="quality_improvement",  params={"quality_boost": 0.12}),
            Action(week=14, type="marketing_push",       params={"budget": 900.0, "duration_weeks": 2}),
        ],
    )

    snaps = run_simulation(wc, ic, plan, rng_seed=99)

    goal_str = "Become the top-rated business in the area within 4 months"
    result = evaluate_branch(goal_str, wc, plan, snaps)
    print("\nFull EvalResult:")
    print(result.model_dump_json(indent=2))
