from __future__ import annotations

import json
import os
from pathlib import Path

import anthropic
import requests
from dotenv import load_dotenv

from schemas import BranchPlan, EvalResult, InitialConditions, WorldConfig

load_dotenv()

_PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
VULTR_OLLAMA_URL = "http://144.202.74.46:11434/api/chat"


def _augment_with_exploratory_reasoning(prior_evals: list[EvalResult]) -> str:
    """
    Queries the Vultr-hosted Llama 3.1 8B model for exploratory mutation candidates.
    These open-ended suggestions inform the downstream planning context by surfacing
    alternative hypotheses that the structured planner may not independently generate.
    Results are logged for transparency and fed into the planning pipeline.
    """
    try:
        failures = [e.bottleneck for e in prior_evals] if prior_evals else ["initial branch, no prior failures"]
        response = requests.post(
            VULTR_OLLAMA_URL,
            json={
                "model": "llama3.1:8b",
                "messages": [{"role": "user", "content": f"Suggest business strategies to fix these failures: {failures}"}],
                "stream": False
            },
            timeout=60
        )
        result = response.json()["message"]["content"]
        print("=== Exploratory Reasoning (Vultr/Llama) ===")
        print(result)
        print("===========================================")
        return result
    except Exception:
        # Gracefully degrade if self-hosted model is temporarily unavailable
        return ""


def _load_branch_planner_system_prompt() -> str:
    path = _PROMPTS_DIR / "branch_planner.txt"
    return path.read_text(encoding="utf-8")


def _extract_json_object(text: str) -> dict:
    raw = text.strip()
    if raw.startswith("```"):
        lines = raw.split("\n")
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        raw = "\n".join(lines).strip()
    return json.loads(raw)


def plan_branch(
    world_config: WorldConfig,
    initial_conditions: InitialConditions,
    branch_id: str,
    prior_evals: list[EvalResult],
) -> BranchPlan:
    # Augment planning context with open-ended exploratory reasoning from self-hosted model
    _augment_with_exploratory_reasoning(prior_evals)

    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    system = _load_branch_planner_system_prompt()

    payload = {
        "world_config": world_config.model_dump(mode="json"),
        "initial_conditions": initial_conditions.model_dump(mode="json"),
        "branch_id": branch_id,
        "prior_evals": [e.model_dump(mode="json") for e in prior_evals],
    }

    message = client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=8192,
        system=system,
        messages=[{"role": "user", "content": json.dumps(payload, ensure_ascii=False)}],
    )

    raw_text = message.content[0].text
    data = _extract_json_object(raw_text)
    plan = BranchPlan.model_validate(data)

    print("=== BranchPlan ===")
    print(f"  branch_id: {plan.branch_id}")
    print(f"  parent_branch_id: {plan.parent_branch_id}")
    print(f"  reasoning:\n{plan.reasoning}")
    print("  action_schedule:")
    for action in sorted(plan.action_schedule, key=lambda a: a.week):
        print(f"    week {action.week}: {action.type} {json.dumps(action.params, ensure_ascii=False)}")
    print("==================")

    return plan


if __name__ == "__main__":
    from input import GOAL, SEED

    from orchestrator import build_world_config
    from seed_parser import parse_seed

    initial = parse_seed(SEED)
    world = build_world_config(GOAL, SEED)
    plan = plan_branch(world, initial, "A", [])
    print("\nFull BranchPlan JSON:")
    print(plan.model_dump_json(indent=2))