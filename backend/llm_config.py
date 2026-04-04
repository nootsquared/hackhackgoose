"""
Centralised Anthropic client and model configuration.

All application code must use get_anthropic_model() and get_anthropic_client()
instead of hardcoding model strings or constructing the client directly.

Environment variables (set in backend/.env):
  ANTHROPIC_API_KEY         — required
  ANTHROPIC_MODEL           — optional; defaults to the cheapest Haiku model
  ANTHROPIC_MAX_TOKENS      — optional; default 1024
  ANTHROPIC_RPM             — optional; requests-per-minute ceiling (default 5)
                              Set to 0 to disable throttling entirely.

The client returned by get_anthropic_client() is wrapped in a sliding-window
rate limiter and an exponential-backoff retry handler so callers never have to
handle 429s themselves.
"""

import os
import sys
import threading
import time
from collections import deque

import anthropic
from dotenv import load_dotenv

load_dotenv()

_DEFAULT_MODEL = "claude-haiku-4-5"
_DEFAULT_MAX_TOKENS = 1024
_DEFAULT_RPM = 5          # conservative default matching the org-level free tier
_RETRY_ATTEMPTS = 8       # max retries on 429 before giving up
_RETRY_BASE = 2.0         # seconds — doubled each attempt


# ---------------------------------------------------------------------------
# Sliding-window rate limiter
# ---------------------------------------------------------------------------

class _RateLimiter:
    """
    Thread-safe sliding-window rate limiter.

    Ensures no more than `max_calls` Anthropic API calls are dispatched within
    any rolling `window` second window.  When the budget is exhausted it sleeps
    (blocking the calling thread) until capacity opens up, then records the call
    and returns.
    """

    def __init__(self, max_calls: int, window: float = 60.0) -> None:
        self._max = max_calls
        self._window = window
        self._timestamps: deque[float] = deque()
        self._lock = threading.Lock()

    def acquire(self) -> None:
        if self._max <= 0:
            return  # throttling disabled

        with self._lock:
            while True:
                now = time.monotonic()
                # Evict timestamps outside the rolling window
                while self._timestamps and now - self._timestamps[0] >= self._window:
                    self._timestamps.popleft()

                if len(self._timestamps) < self._max:
                    self._timestamps.append(now)
                    return

                # Budget exhausted — sleep until the oldest call exits the window
                sleep_for = self._window - (now - self._timestamps[0]) + 0.05
                print(
                    f"  [rate-limit] {len(self._timestamps)}/{self._max} req in window — "
                    f"sleeping {sleep_for:.1f}s…",
                    flush=True,
                    file=sys.stderr,
                )
                time.sleep(sleep_for)


def _get_rpm() -> int:
    raw = os.environ.get("ANTHROPIC_RPM", str(_DEFAULT_RPM))
    try:
        return int(raw)
    except ValueError:
        return _DEFAULT_RPM


_rate_limiter = _RateLimiter(max_calls=_get_rpm())


# ---------------------------------------------------------------------------
# Throttled proxy around client.messages
# ---------------------------------------------------------------------------

class _ThrottledMessages:
    """
    Proxy for `anthropic.Anthropic().messages` that applies rate limiting
    and exponential-backoff retry on 429 RateLimitError before every call.
    """

    def __init__(self, messages) -> None:
        self._messages = messages

    def create(self, **kwargs):
        last_exc: Exception | None = None
        for attempt in range(_RETRY_ATTEMPTS):
            _rate_limiter.acquire()
            try:
                return self._messages.create(**kwargs)
            except anthropic.RateLimitError as exc:
                last_exc = exc
                wait = min(60.0, _RETRY_BASE ** attempt)
                print(
                    f"  [429] Rate limited by API — retry {attempt + 1}/{_RETRY_ATTEMPTS} "
                    f"in {wait:.1f}s…",
                    flush=True,
                    file=sys.stderr,
                )
                time.sleep(wait)
        raise last_exc  # type: ignore[misc]


class _ThrottledClient:
    """Thin wrapper around `anthropic.Anthropic` that exposes a rate-limited `.messages`."""

    def __init__(self, client: anthropic.Anthropic) -> None:
        self._client = client
        self.messages = _ThrottledMessages(client.messages)


# ---------------------------------------------------------------------------
# Public helpers
# ---------------------------------------------------------------------------

def get_anthropic_model() -> str:
    return os.environ.get("ANTHROPIC_MODEL", _DEFAULT_MODEL)


def get_max_tokens() -> int:
    raw = os.environ.get("ANTHROPIC_MAX_TOKENS", str(_DEFAULT_MAX_TOKENS))
    try:
        return int(raw)
    except ValueError:
        return _DEFAULT_MAX_TOKENS


def get_anthropic_client() -> _ThrottledClient:
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is not set in the environment.")
    raw_client = anthropic.Anthropic(api_key=api_key)
    return _ThrottledClient(raw_client)
