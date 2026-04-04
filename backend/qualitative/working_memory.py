"""
Working memory module — maintains a rolling digest of the conversation
so actors can behave as if they remember key commitments and objections,
without receiving the full transcript on every turn.

The digest is a plain-text bullet list updated every N turns.
It is injected into the agent_turn.txt system prompt as {working_memory}.
"""

import os

from llm_config import get_anthropic_client, get_anthropic_model
from qualitative.schemas import DialogueTurn

_PROMPT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "prompts",
    "working_memory.txt",
)

# Only call the LLM if we have at least this many turns (avoid trivial calls)
_MIN_TURNS_FOR_DIGEST = 3


def _format_transcript(turns: list[DialogueTurn]) -> str:
    return "\n".join(f"{t.speaker}: {t.text}" for t in turns)


def update_working_memory(turns: list[DialogueTurn]) -> str:
    """
    Produce a compact bullet-point digest of the conversation so far.

    Returns plain-text bullets. Falls back to an empty string on any LLM failure
    so it never crashes the dialogue loop.

    Args:
        turns: All dialogue turns in the current attempt so far.

    Returns:
        Multi-line bullet string summarising the live state of the conversation.
    """
    if len(turns) < _MIN_TURNS_FOR_DIGEST:
        return ""

    try:
        with open(_PROMPT_PATH) as fh:
            system_prompt = fh.read()

        transcript = _format_transcript(turns)
        client = get_anthropic_client()
        message = client.messages.create(
            model=get_anthropic_model(),
            max_tokens=256,
            system=system_prompt,
            messages=[{"role": "user", "content": f"TRANSCRIPT:\n{transcript}"}],
            timeout=20.0,
        )
        return message.content[0].text.strip()
    except Exception:
        return ""


def make_memory_callback(update_every_n: int = 4):
    """
    Returns a stateful callback suitable for passing to run_dialogue.

    The digest is only recomputed every `update_every_n` turns to avoid
    an LLM call on every single speaker turn. Between refreshes the previous
    digest is returned unchanged.
    """
    cache: dict = {"digest": "", "last_updated_at": 0}

    def callback(turns: list[DialogueTurn]) -> str:
        n = len(turns)
        if n - cache["last_updated_at"] >= update_every_n:
            cache["digest"] = update_working_memory(turns)
            cache["last_updated_at"] = n
        return cache["digest"]

    return callback
