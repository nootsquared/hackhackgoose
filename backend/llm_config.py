"""
Centralised LLM client and model configuration — Ollama backend.

Environment variables (set in backend/.env):
  OLLAMA_BASE_URL   — e.g. http://127.0.0.1:11434/v1
  OLLAMA_MODEL      — e.g. llama3.2
  OLLAMA_MAX_TOKENS — optional; default 1024
  OLLAMA_RPM        — optional; 0 = no throttling (default)
"""

import os
import sys
import threading
import time
from collections import deque
from types import SimpleNamespace

from openai import OpenAI, RateLimitError
from dotenv import load_dotenv

load_dotenv()

_DEFAULT_MODEL     = "llama3.2"
_DEFAULT_MAX_TOKENS = 1024
_DEFAULT_RPM       = 0
_RETRY_ATTEMPTS    = 8
_RETRY_BASE        = 2.0


class _RateLimiter:
    def __init__(self, max_calls: int, window: float = 60.0) -> None:
        self._max = max_calls
        self._window = window
        self._timestamps: deque = deque()
        self._lock = threading.Lock()

    def acquire(self) -> None:
        if self._max <= 0:
            return
        witck:
            while True:
                now = time.monotonic()
                while self._timestamps and now - self._timestamps[0] >= self._window:
                    self._timestamps.popleft()
                if len(self._timestamps) < self._max:
                    self._timestamps.append(now)
                    return
                sleep_for = self._window - (now - self._timestamps[0]) + 0.05
                print(f"  [rate-limit] sleeping {sleep_for:.1f}s…", flush=True, file=sys.stderr)
                time.sleep(sleep_for)


def _get_rpm() -> int:
    try:
        return int(os.environ.get("OLLAMA_RPM", str(_DEFAULT_RPM)))
    except ValueError:
        return _DEFAULT_RPM


_rate_limiter = _RateLimiter(max_calls=_get_rpm())


class _ThrottledMessages:
    def __init__(self, openai_client: OpenAI) -> None:
        self._client = openai_client

    def create(self, **kwargs):
        # Convert Anthropic-style args to OpenAI-style
        messages = list(kwargs.get("messages", []))
        sysm = kwargs.get("system")
        if system:
            messages = [{"role": "system", "content": system}] + messages

        model      = kwargs.get("model", get_anthropic_model())
        max_tokens = kwargs.get("max_tokens", get_max_tokens())

        last_exc = None
        for attempt in range(_RETRY_ATTEMPTS):
            _rate_limiter.acquire()
            try:
                resp = self._client.chat.completions.create(
                    model=model,
                    messages=messages,
                    max_tokens=max_tokens,
                    stream=False,
                )
                text = resp.choices[0].message.content
                # Return object shaped like Anthropic's response
                return SimpleNamespace(content=[SimpleNamespace(text=text)])
            except RateLimitError as exc:
                last_exc = exc
                wait = min(60.0, _RETRY_BASE ** attempt)
                print(f"  [429] retry {attempt+1}/{_RETRY_ATTEMPTS} in {wait:.1f}s…", file=systderr)
                time.sleep(wait)
        raise last_exc


class _ThrottledClient:
    def __init__(self, client: OpenAI) -> None:
        self._client = client
        self.messages = _ThrottledMessages(client)


def get_anthropic_model() -> str:
    return os.environ.get("OLLAMA_MODEL", _DEFAULT_MODEL)


def get_max_tokens() -> int:
    try:
        return int(os.environ.get("OLLAMA_MAX_TOKENS", str(_DEFAULT_MAX_TOKENS)))
    except ValueError:
        return _DEFAULT_MAX_TOKENS


def get_anthropic_client() -> _ThrottledClient:
    base_url = os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434/v1")
    raw_client = OpenAI(base_url=base_url, api_key="ollama")
    return _ThrottledClient(raw_client)
