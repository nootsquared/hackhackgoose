"""
Core dialogue loop — turn-by-turn multi-agent simulation.

Each agent turn is a separate LLM call with per-actor personality,
variant-specific strategy instructions, and a compact working-memory digest
injected into the system prompt.

Turns are kept short (max_tokens=72) so the simulation feels punchy.
"""

import os
from collections.abc import Generator

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.monitor import check_goal
from qualitative.schemas import (
    Actor,
    DialogueTurn,
    GoalCheckResult,
    MonitorEvent,
    ScenarioSpec,
    SimulationVariant,
    StageEvent,
    TurnEvent,
)

_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "agent_turn.txt",
)

AnyYield = TurnEvent | MonitorEvent | StageEvent

# Temporary: upper bound on dialogue length for quick local testing. Set to None to disable.
_TEST_MAX_TURNS_CAP: int | None = 2

_NO_MEMORY = "(conversation just started)"
_NO_VARIANT = "(no specific strategy variant — respond naturally)"


def _load_template() -> str:
    with open(_PROMPT_PATH) as fh:
        return fh.read()


def _build_system_prompt(
    actor: Actor,
    spec: ScenarioSpec,
    template: str,
    variant: SimulationVariant | None,
    working_memory: str,
) -> str:
    grounding = "\n".join(f"- {fact}" for fact in spec.grounding_facts)
    personality = "\n".join(f"- {trait}" for trait in actor.personality_profile) if actor.personality_profile else "- No special traits defined."
    variant_instructions = variant.behavior_instructions if variant else _NO_VARIANT
    memory_block = working_memory if working_memory else _NO_MEMORY
    return template.format(
        name=actor.name,
        role=actor.role,
        goal=actor.goal,
        default_stance=actor.default_stance,
        personality_profile=personality,
        voice_rules=actor.voice_rules,
        grounding_facts=grounding,
        success_rubric=spec.success_rubric,
        variant_instructions=variant_instructions,
        working_memory=memory_block,
    )


def _build_messages(actor: Actor, turns: list[DialogueTurn]) -> list[dict]:
    """
    Build the Anthropic messages list for this actor's perspective.

    Own prior turns are "assistant", everyone else's are "user".
    """
    messages: list[dict] = []

    for turn in turns:
        if turn.speaker == actor.name:
            messages.append({"role": "assistant", "content": turn.text})
        else:
            messages.append({"role": "user", "content": f"[{turn.speaker}]: {turn.text}"})

    # Anthropic requires last message to be "user" if model has spoken
    if messages and messages[-1]["role"] == "assistant":
        messages.append({"role": "user", "content": "(continue)"})

    # Anthropic requires first message to be "user"
    if not messages:
        messages = [{"role": "user", "content": "(begin the conversation)"}]
    elif messages[0]["role"] == "assistant":
        messages.insert(0, {"role": "user", "content": "(begin)"})

    return messages


def _effective_max_turns(spec: ScenarioSpec) -> int:
    m = spec.max_turns
    if _TEST_MAX_TURNS_CAP is not None:
        m = min(m, _TEST_MAX_TURNS_CAP)
    return m


def run_dialogue(
    spec: ScenarioSpec,
    attempt_id: int,
    variant: SimulationVariant | None = None,
    working_memory_callback=None,
) -> Generator[AnyYield, None, tuple[list[DialogueTurn], bool]]:
    """
    Run one full dialogue attempt. Yields events as they happen.

    Args:
        spec:                    The ScenarioSpec for this attempt.
        attempt_id:              Attempt counter (for event labeling).
        variant:                 The active SimulationVariant (or None for legacy mode).
        working_memory_callback: Callable(turns) -> str that returns the current
                                 working memory digest. Called before each speaker
                                 turn so actors have fresh context.

    Returns (turns, goal_reached) via the generator's return value.
    """
    template = _load_template()
    client = get_anthropic_client()
    model = get_anthropic_model()
    variant_id = variant.variant_id if variant else None

    turns: list[DialogueTurn] = []
    goal_reached = False
    turn_id = 0
    working_memory = ""
    max_turns_limit = _effective_max_turns(spec)

    yield StageEvent(
        stage="dialogue_start",
        message=f"Attempt {attempt_id}: {len(spec.actors)} actors, max {max_turns_limit} turns.",
        attempt_id=attempt_id,
        variant_id=variant_id,
    )

    actor_cycle = _make_cycle(spec.actors)

    while turn_id < max_turns_limit and not goal_reached:
        actor = next(actor_cycle)

        # Refresh working memory before each turn if a callback is provided
        if working_memory_callback and turns:
            working_memory = working_memory_callback(turns)

        system_prompt = _build_system_prompt(actor, spec, template, variant, working_memory)
        messages = _build_messages(actor, turns)

        response = client.messages.create(
            model=model,
            max_tokens=72,
            system=system_prompt,
            messages=messages,
            temperature=actor.temperature,
            timeout=30.0,
        )

        text = response.content[0].text.strip()
        turn_id += 1

        dialogue_turn = DialogueTurn(
            turn_id=turn_id,
            attempt_id=attempt_id,
            speaker=actor.name,
            text=text,
        )
        turns.append(dialogue_turn)

        yield TurnEvent(
            attempt_id=attempt_id,
            turn_id=turn_id,
            speaker=actor.name,
            text=text,
            variant_id=variant_id,
        )

        if turn_id % spec.monitor_every_n == 0:
            yield StageEvent(
                stage="monitor",
                message=f"Checking goal after turn {turn_id}…",
                attempt_id=attempt_id,
                variant_id=variant_id,
            )
            result: GoalCheckResult = check_goal(turns, spec.success_rubric)
            yield MonitorEvent(
                attempt_id=attempt_id,
                reached=result.reached,
                reason=result.reason,
                confidence=result.confidence,
                variant_id=variant_id,
            )
            if result.reached:
                goal_reached = True

    return turns, goal_reached


def _make_cycle(actors: list[Actor]):
    """Infinite round-robin generator over actors."""
    i = 0
    while True:
        yield actors[i % len(actors)]
        i += 1
