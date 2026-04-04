"""
Centralised Anthropic client and model configuration.

All application code must use get_anthropic_model() and get_anthropic_client()
instead of hardcoding model strings or constructing the client directly.

Environment variables (set in backend/.env):
  ANTHROPIC_API_KEY     — required
  ANTHROPIC_MODEL       — optional; defaults to the cheapest Haiku model
  ANTHROPIC_MAX_TOKENS  — optional; default 1024
"""

import os

import anthropic
from dotenv import load_dotenv

load_dotenv()

_DEFAULT_MODEL = "claude-haiku-4-5"
_DEFAULT_MAX_TOKENS = 1024


def get_anthropic_model() -> str:
    return os.environ.get("ANTHROPIC_MODEL", _DEFAULT_MODEL)


def get_max_tokens() -> int:
    raw = os.environ.get("ANTHROPIC_MAX_TOKENS", str(_DEFAULT_MAX_TOKENS))
    try:
        return int(raw)
    except ValueError:
        return _DEFAULT_MAX_TOKENS


def get_anthropic_client() -> anthropic.Anthropic:
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is not set in the environment.")
    return anthropic.Anthropic(api_key=api_key)
