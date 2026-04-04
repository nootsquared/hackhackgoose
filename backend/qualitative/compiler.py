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

# Cheap full-pipeline runs: enforce after every LLM compile (including beam recompiles).
_DEV_MAX_ACTORS = 2
_DEV_MAX_ATTEMPTS = 1
_DEV_MONITOR_EVERY_N = 1

_DEFAULT_VARIANTS: list[dict] = [
    {
        "variant_id": "v1",
        "title": "Emotional Storytelling",
        "description": "Lead with the human story behind the brand — founder mission, customer transformation, or community impact.",
        "behavior_instructions": (
            "The campaign leads with an emotional origin story or customer journey. "
            "React to the human narrative — does it feel genuine or performative? "
            "Express whether the story makes you trust or distrust the brand more."
        ),
    },
    {
        "variant_id": "v2",
        "title": "Social Proof & Testimonials",
        "description": "Lead with peer validation — reviews, community buzz, influencer endorsements, and word-of-mouth signals.",
        "behavior_instructions": (
            "The campaign leans heavily on what other people like you are saying and doing. "
            "React to the social signals — does the buzz feel authentic or manufactured? "
            "Express whether seeing others endorse it makes you more or less likely to engage."
        ),
    },
    {
        "variant_id": "v3",
        "title": "Value & Utility-First",
        "description": "Lead with concrete benefits, price-to-value ratio, and practical reasons this product solves a real problem.",
        "behavior_instructions": (
            "The campaign focuses on what the product actually does and why it is worth the cost. "
            "React to the functional claims — do they feel credible and relevant to your life? "
            "Express whether the practical value proposition changes your opinion of the brand."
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
            "Price-conscious and skeptical of marketing claims",
            "Relies on peer reviews before making decisions",
            "Trend-aware but values authenticity over hype",
        ]
    if not actor.get("voice_rules"):
        actor["voice_rules"] = (
            "One or two sentences max. "
            "React like a real person on social media — raw, opinionated, no corporate language."
        )
    return actor


def _apply_dev_run_limits(spec: ScenarioSpec) -> ScenarioSpec:
    """Cap actors, force single attempt, and check goal every turn (pairs with dialogue_runner turn cap)."""
    return spec.model_copy(
        update={
            "actors": spec.actors[:_DEV_MAX_ACTORS],
            "max_attempts": _DEV_MAX_ATTEMPTS,
            "monitor_every_n": _DEV_MONITOR_EVERY_N,
        }
    )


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
        max_tokens=4096,
        system=system_prompt,
        messages=[{"role": "user", "content": user_content}],
        timeout=60.0,
    )

    raw = _strip_fences(message.content[0].text.strip())

    # Try strict parse first; if it fails, attempt to recover a partial object
    data: dict | None = None
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        # Truncated JSON recovery: find the last valid top-level "}" by scanning back
        for end in range(len(raw), 0, -1):
            try:
                data = json.loads(raw[:end])
                break
            except json.JSONDecodeError:
                continue

    if data is None:
        # Total failure — build a minimal spec so the pipeline can still run
        data = {"actors": [], "variants": [], "scenario_summary": raw[:300]}

    # Guarantee required fields regardless of model version
    data = _ensure_variants(data)
    data["actors"] = [_ensure_actor_personality(a) for a in data.get("actors", [])]

    spec = ScenarioSpec.model_validate(data)
    return _apply_dev_run_limits(spec)
