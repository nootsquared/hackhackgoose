"""
Final synthesis — one LLM call that turns the winning conversation into
a structured implementation plan (FinalPlanOutput).
"""

import json
import os

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.schemas import DialogueTurn, FinalPlanOutput, ScenarioSpec

_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "final_plan.txt",
)


def _strip_fences(text: str) -> str:
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def synthesize(
    turns: list[DialogueTurn],
    spec: ScenarioSpec,
) -> FinalPlanOutput:
    """
    Produce a FinalPlanOutput from the successful conversation.

    Args:
        turns: All dialogue turns from the winning attempt.
        spec:  The ScenarioSpec used for that attempt.

    Returns:
        FinalPlanOutput validated by Pydantic.
    """
    with open(_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    transcript = "\n".join(f"{t.speaker}: {t.text}" for t in turns)
    grounding = "\n".join(f"- {fact}" for fact in spec.grounding_facts)

    user_content = (
        f"SUCCESS RUBRIC:\n{spec.success_rubric}\n\n"
        f"GROUNDING FACTS:\n{grounding}\n\n"
        f"CONVERSATION TRANSCRIPT:\n{transcript}"
    )

    client = get_anthropic_client()
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=1024,
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
        timeout=60.0,
    )

    raw = _strip_fences(message.content[0].text.strip())
    data = json.loads(raw)
    return FinalPlanOutput.model_validate(data)
