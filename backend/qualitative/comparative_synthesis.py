"""
Comparative synthesis — summarise and rank all variant simulation outcomes
into a single actionable recommendation for the user.
"""

import json
import os

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.schemas import ComparativeSummary, ScenarioSpec, VariantRunResult


_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "comparative_summary.txt",
)


def _strip_fences(text: str) -> str:
    if text.startswith("```"):
        lines = text.splitlines()
        inner = lines[1:] if len(lines) > 1 else lines
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner)
    return text.strip()


def _summarise_variant(result: VariantRunResult) -> dict:
    """Build a compact dict describing one variant's outcome for the LLM."""
    total_turns = sum(len(a.turns) for a in result.attempts)
    final_attempt = result.attempts[-1] if result.attempts else None
    cf_summary = ""
    if final_attempt and final_attempt.carry_forward:
        cf_summary = final_attempt.carry_forward.what_failed

    return {
        "variant_id": result.variant_id,
        "title": result.title,
        "status": result.status,
        "total_turns": total_turns,
        "attempts_made": len(result.attempts),
        "goal_reached": result.status == "completed",
        "failure_reason": cf_summary or None,
        "plan_steps": (
            len(result.final_plan.steps) if result.final_plan else 0
        ),
    }


def synthesize_comparison(
    simulation_results: list[VariantRunResult],
    spec: ScenarioSpec,
) -> ComparativeSummary:
    """
    Compare all variant outcomes and produce a ranked, actionable summary.

    Args:
        simulation_results: All VariantRunResult objects from the orchestrator.
        spec:               The shared ScenarioSpec (for the success rubric).

    Returns:
        ComparativeSummary validated by Pydantic, or a fallback if the LLM fails.
    """
    with open(_PROMPT_PATH) as fh:
        system_prompt = fh.read()

    variant_summaries = [_summarise_variant(r) for r in simulation_results]

    user_content = (
        f"SUCCESS RUBRIC:\n{spec.success_rubric}\n\n"
        f"VARIANT OUTCOMES:\n{json.dumps(variant_summaries, indent=2)}"
    )

    try:
        client = get_anthropic_client()
        message = client.messages.create(
            model=get_anthropic_model(),
            max_tokens=1024,
            system=system_prompt,
            messages=[{"role": "user", "content": user_content}],
            timeout=45.0,
        )

        raw = _strip_fences(message.content[0].text.strip())
        data = json.loads(raw)
        return ComparativeSummary.model_validate(data)

    except Exception:
        # Fallback: rank by goal_reached then total_turns (fewer = better)
        sorted_results = sorted(
            simulation_results,
            key=lambda r: (0 if r.status == "completed" else 1, sum(len(a.turns) for a in r.attempts)),
        )
        ranked = [
            {
                "variant_id": r.variant_id,
                "title": r.title,
                "rank": i + 1,
                "rationale": "Ranked by goal completion and turn efficiency.",
                "when_to_use": "Consult the individual simulation transcripts for details.",
            }
            for i, r in enumerate(sorted_results)
        ]
        return ComparativeSummary(
            ranked_approaches=ranked,
            common_failure_modes=[],
            recommended_next_experiment="Review the variant transcripts and try the top-ranked approach first.",
        )
