"""
Scenario Compiler — one LLM call that turns raw user input into a ScenarioSpec.

Never invents actors or facts not present in or directly inferable from the input.
"""

import json
import os

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.schemas import ScenarioInput, ScenarioSpec

_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "scenario_compiler.txt",
)


def _strip_fences(text: str) -> str:
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def compile_scenario(
    scenario_input: ScenarioInput,
    carry_forward_context: str | None = None,
) -> ScenarioSpec:
    """
    Convert raw user input (+ optional carry-forward from a prior failed attempt)
    into a validated ScenarioSpec.

    Args:
        scenario_input:       The original user seed.
        carry_forward_context: Structured lessons from a failed prior attempt,
                               injected to guide a different approach.

    Returns:
        ScenarioSpec validated by Pydantic.
    """
    with open(_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    user_content = f"USER INPUT:\n{scenario_input.raw_text}"

    if scenario_input.structured_hints:
        user_content += f"\n\nSTRUCTURED HINTS:\n{json.dumps(scenario_input.structured_hints, indent=2)}"

    if carry_forward_context:
        user_content += (
            f"\n\nPRIOR ATTEMPT LESSONS (use these to try a different approach):\n"
            f"{carry_forward_context}"
        )

    client = get_anthropic_client()
    message = client.messages.create(
        model=get_anthropic_model(),
        max_tokens=1024,
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
        timeout=30.0,
    )

    raw = _strip_fences(message.content[0].text.strip())
    data = json.loads(raw)
    return ScenarioSpec.model_validate(data)
