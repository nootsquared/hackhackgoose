from __future__ import annotations

import json
import os
from pathlib import Path

import anthropic
from dotenv import load_dotenv

from schemas import WorldConfig

load_dotenv()

_PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"


def _load_orchestrator_system_prompt() -> str:
    path = _PROMPTS_DIR / "orchestrator.txt"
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


def build_world_config(goal: str, seed: str) -> WorldConfig:
    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    system = _load_orchestrator_system_prompt()
    user_content = json.dumps({"goal": goal, "seed": seed}, ensure_ascii=False)

    message = client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=4096,
        system=system,
        messages=[{"role": "user", "content": user_content}],
    )

    raw_text = message.content[0].text
    data = _extract_json_object(raw_text)
    config = WorldConfig.model_validate(data)

    print("=== WorldConfig summary ===")
    print(f"  tick_unit: {config.tick_unit}")
    print(f"  max_ticks: {config.max_ticks}")
    print(f"  num_agents: {config.num_agents}")
    print(f"  agent_types: {config.agent_types}")
    print(f"  action types: {[a.type for a in config.action_vocab]}")
    print(f"  success_criteria keys: {list(config.success_criteria.keys())}")
    print(f"  seed_summary: {config.seed_summary}")
    print("===========================")

    return config


if __name__ == "__main__":
    from input import GOAL, SEED

    wc = build_world_config(GOAL, SEED)
    print("\nFull WorldConfig JSON:")
    print(wc.model_dump_json(indent=2))
