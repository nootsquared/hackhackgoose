"""Vercel FastAPI entrypoint — re-exports the ASGI app from api.py."""

from api import app

__all__ = ["app"]
