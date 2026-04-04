"""
Branch planner — wraps the LLM-based _plan_branch from mcts_orchestrator.
Kept as a thin shim so main.py's original import continues to work.
"""

from __future__ import annotations

import json
import os
import sys

_BACKEND = os.path.dirname(os.path.abspath(__file__))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from llm_config import get_anthropic_client, get_anthropic_model, get_max_tokens
from schemas import BranchPlan, EvalResult, InitialConditions, WorldConfig


_PROMPT_PATH = os.path.join(_BACKEND, "prompts", "branch_planner.txt")


def _strip_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def plan_branch(
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    branch_id: str,
    prior_evals: list[EvalResult],
) -> BranchPlan:
    """
    LLM-based BranchPlan generation.

    Incorporates hints from prior_evals (if any) so each sequential branch
    in the linear main.py loop builds on lessons learned.
    """
    with open(_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    hint = "Generate the most effective initial strategy."
    if prior_evals:
        last = prior_evals[-1]
        hint = (
            f"Prior branch hint: {last.next_branch_hint}. "
            f"Bottleneck was: {last.bottleneck}. "
            f"What worked: {', '.join(last.what_worked)}."
        )

    client = get_anthropic_client()
    user_content = json.dumps({
        "branch_id": branch_id,
        "parent_branch_id": prior_evals[-1].branch_id if prior_evals else None,
        "max_ticks": world_config.max_ticks,
        "action_vocab": [av.model_dump() for av in world_config.action_vocab],
        "success_criteria": world_config.success_criteria,
        "initial_conditions": initial_conditions.model_dump(exclude_none=True),
        "strategy_hint": hint,
    })
    message = get_anthropic_client().messages.create(
        model=get_anthropic_model(),
        max_tokens=get_max_tokens(),
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
    )
    raw = _strip_fences(message.content[0].text)
    data = json.loads(raw)
    return BranchPlan(**data)
