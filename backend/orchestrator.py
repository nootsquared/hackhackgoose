"""
World config builder — wraps the LLM-based build_world_config from mcts_orchestrator.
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
from schemas import WorldConfig


_PROMPT_PATH = os.path.join(_BACKEND, "prompts", "world_builder.txt")


def _strip_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def build_world_config(goal: str, seed: str) -> WorldConfig:
    """LLM-based WorldConfig construction from a goal and seed description."""
    with open(_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    client = get_anthropic_client()
    user_content = f"GOAL: {goal}\n\nSCENARIO SEED:\n{seed}"
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=get_max_tokens(),
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
    )
    raw = _strip_fences(message.content[0].text)
    data = json.loads(raw)
    return WorldConfig(**data)
