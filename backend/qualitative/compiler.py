"""
Scenario Compiler — one LLM call that turns raw user input into a ScenarioSpec
with actor personalities and auto-generated strategy variants.

Falls back to 3 default variants if the model omits them so the pipeline
never crashes on migration-era responses.
"""

import json
import os

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.schemas import ScenarioInput, ScenarioSpec, SimulationVariant

_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "scenario_compiler.txt",
)

_DEFAULT_VARIANTS: list[dict] = [
    {
        "variant_id": "v1",
        "title": "Direct & Bold",
        "description": "Lead with the core ask immediately and push for a clear yes/no.",
        "behavior_instructions": (
            "State your position in the first turn. "
            "Push for a decision within 4 turns. Do not hedge or over-explain."
        ),
    },
    {
        "variant_id": "v2",
        "title": "Consultative",
        "description": "Build trust first by surfacing the other party's concerns before pitching.",
        "behavior_instructions": (
            "Open with a question about their biggest concern. "
            "Let them talk for 2 turns before presenting your case. "
            "Adapt your pitch based on what they reveal."
        ),
    },
    {
        "variant_id": "v3",
        "title": "Evidence-First",
        "description": "Lead with concrete data and proof points to pre-empt skepticism.",
        "behavior_instructions": (
            "Open with a specific number, case study, or reference that supports your position. "
            "Treat every objection as a request for more evidence. "
            "Never make a claim without backing it up immediately."
        ),
    },
]


def _strip_fences(text: str) -> str:
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def _ensure_variants(data: dict) -> dict:
    """Guarantee at least 3 variants exist, falling back to defaults if the model omits them."""
    variants = data.get("variants") or []
    if len(variants) < 3:
        existing_ids = {v.get("variant_id") for v in variants}
        for default in _DEFAULT_VARIANTS:
            if default["variant_id"] not in existing_ids:
                variants.append(default)
            if len(variants) >= 3:
                break
    data["variants"] = variants
    return data


def _ensure_actor_personality(actor: dict) -> dict:
    """Fill personality defaults for actors that lack them (legacy or partial responses)."""
    if not actor.get("personality_profile"):
        actor["personality_profile"] = [
            "Direct communicator",
            "Goal-oriented",
            "Skeptical of vague promises",
        ]
    if not actor.get("voice_rules"):
        actor["voice_rules"] = "Max 2 sentences per turn. Be direct and specific."
    return actor


def compile_scenario(
    scenario_input: ScenarioInput,
    carry_forward_context: str | None = None,
) -> ScenarioSpec:
    """
    Convert raw user input (+ optional carry-forward from a prior failed attempt)
    into a validated ScenarioSpec with personalities and strategy variants.

    Args:
        scenario_input:        The original user seed.
        carry_forward_context: Structured lessons from a failed prior attempt.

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
        max_tokens=2048,
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
        timeout=45.0,
    )

    raw = _strip_fences(message.content[0].text.strip())

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise RuntimeError(
            f"Scenario compiler returned malformed JSON: {exc}\n"
            f"Raw response (first 500 chars): {raw[:500]}"
        ) from exc

    # Guarantee required fields regardless of model version
    data = _ensure_variants(data)
    data["actors"] = [_ensure_actor_personality(a) for a in data.get("actors", [])]

    return ScenarioSpec.model_validate(data)
