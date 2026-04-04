"""
Core dialogue loop — turn-by-turn multi-agent simulation.

Each agent turn is a SEPARATE LLM call with the full conversation history
accumulated so far. Agents improvise and react to what was actually said.

This module is independently importable without the API layer.
"""

import json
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
    StageEvent,
    TurnEvent,
)

_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "agent_turn.txt",
)

AnyYield = TurnEvent | MonitorEvent | StageEvent


def _load_agent_prompt_template() -> str:
    with open(_PROMPT_PATH) as fh:
        return fh.read()


def _build_system_prompt(actor: Actor, spec: ScenarioSpec, template: str) -> str:
    grounding = "\n".join(f"- {fact}" for fact in spec.grounding_facts)
    return template.format(
        name=actor.name,
        role=actor.role,
        goal=actor.goal,
        default_stance=actor.default_stance,
        grounding_facts=grounding,
        success_rubric=spec.success_rubric,
    )


def _build_messages(
    actor: Actor,
    turns: list[DialogueTurn],
    spec: ScenarioSpec,
) -> list[dict]:
    """
    Build the Anthropic messages list for this actor's turn.

    The conversation history is formatted as alternating user/assistant turns
    from the perspective of the current speaker: everything the OTHER actors
    said is "user", and everything this actor previously said is "assistant".
    This keeps the model in character.
    """
    messages: list[dict] = []

    for turn in turns:
        role = "assistant" if turn.speaker == actor.name else "user"
        # Prefix non-current speakers so context is clear
        content = turn.text if turn.speaker == actor.name else f"[{turn.speaker}]: {turn.text}"
        messages.append({"role": role, "content": content})

    # Ensure messages alternate properly: if last message is "assistant"
    # (meaning this actor just spoke), prepend a dummy user nudge
    if messages and messages[-1]["role"] == "assistant":
        messages.append({"role": "user", "content": "(continue)"})

    # Anthropic requires first message to be "user"
    if not messages:
        messages = [{"role": "user", "content": "(begin the conversation)"}]
    elif messages[0]["role"] == "assistant":
        messages.insert(0, {"role": "user", "content": "(begin)"})

    return messages


def run_dialogue(
    spec: ScenarioSpec,
    attempt_id: int,
) -> Generator[AnyYield, None, tuple[list[DialogueTurn], bool]]:
    """
    Run one full dialogue attempt. Yields events as they happen.

    Returns (turns, goal_reached) via the generator's return value.
    Use as:
        gen = run_dialogue(spec, attempt_id)
        try:
            while True:
                event = next(gen)
                # handle event
        except StopIteration as e:
            turns, goal_reached = e.value
    """
    template = _load_agent_prompt_template()
    client = get_anthropic_client()
    model = get_anthropic_model()

    turns: list[DialogueTurn] = []
    goal_reached = False
    turn_id = 0

    yield StageEvent(
        stage="dialogue_start",
        message=f"Attempt {attempt_id}: starting dialogue with {len(spec.actors)} actors, max {spec.max_turns} turns.",
        attempt_id=attempt_id,
    )

    # Round-robin speaker schedule
    actor_cycle = _make_cycle(spec.actors)

    while turn_id < spec.max_turns and not goal_reached:
        actor = next(actor_cycle)

        system_prompt = _build_system_prompt(actor, spec, template)
        messages = _build_messages(actor, turns, spec)

        response = client.messages.create(
            model=model,
            max_tokens=300,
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
        )

        # Periodic goal check
        if turn_id % spec.monitor_every_n == 0:
            yield StageEvent(
                stage="monitor",
                message=f"Checking goal after turn {turn_id}…",
                attempt_id=attempt_id,
            )
            result: GoalCheckResult = check_goal(turns, spec.success_rubric)
            yield MonitorEvent(
                attempt_id=attempt_id,
                reached=result.reached,
                reason=result.reason,
                confidence=result.confidence,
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
