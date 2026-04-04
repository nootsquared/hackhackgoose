"""
Goal monitor — lightweight LLM call to check if the rubric has been satisfied.

Called every N turns from dialogue_runner. Separate from the main dialogue loop
so it never interrupts agent turns.
"""

import json
import os

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.schemas import DialogueTurn, GoalCheckResult

_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "goal_monitor.txt",
)


def _strip_fences(text: str) -> str:
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def _format_transcript(turns: list[DialogueTurn]) -> str:
    return "\n".join(f"{t.speaker}: {t.text}" for t in turns)


def check_goal(
    turns: list[DialogueTurn],
    success_rubric: str,
) -> GoalCheckResult:
    """
    Check whether the success rubric has been met given the conversation so far.

    Args:
        turns:          All dialogue turns in the current attempt so far.
        success_rubric: The goal condition from ScenarioSpec.

    Returns:
        GoalCheckResult with reached, reason, and confidence.
    """
    with open(_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    transcript = _format_transcript(turns)
    user_content = (
        f"SUCCESS RUBRIC:\n{success_rubric}\n\n"
        f"CONVERSATION TRANSCRIPT:\n{transcript}"
    )

    client = get_anthropic_client()
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=256,
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
        timeout=30.0,
    )

    raw = _strip_fences(message.content[0].text.strip())
    try:
        data = json.loads(raw)
        return GoalCheckResult.model_validate(data)
    except (json.JSONDecodeError, Exception):
        # Degrade gracefully: treat a broken monitor response as "not yet reached"
        # so the dialogue continues rather than crashing mid-run.
        return GoalCheckResult(
            reached=False,
            reason="Goal monitor returned an unparseable response — treating as not yet reached.",
            confidence=0.0,
        )
