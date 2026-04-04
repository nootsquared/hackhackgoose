"""
FastAPI application — unified simulation API.

Qualitative endpoints (dialogue simulation):
  POST /qualitative/runs              — start a qualitative run
  GET  /qualitative/runs/{id}/stream  — SSE stream of dialogue events
  GET  /qualitative/runs/{id}/result  — full result once complete

Quantitative endpoints (MCTS strategy search):
  POST /runs                          — start an MCTS quantitative run
  GET  /runs/{id}/stream              — SSE stream of MCTS events
  GET  /runs/{id}/result              — MCTSRunResult once complete

Utility:
  GET  /health
"""

import threading
import time
import traceback
import uuid
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from qualitative.attempt_orchestrator import run as orchestrate_qual_run
from qualitative.schemas import QualitativeRunResult, ScenarioInput, StageEvent
import mcts_orchestrator
from schemas import MCTSRunResult, MCTSCompleteEvent

load_dotenv()

app = FastAPI(title="Strategy Simulation API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory stores: run_id → {queue, result, done}
_qual_runs: dict[str, dict[str, Any]] = {}
_mcts_runs: dict[str, dict[str, Any]] = {}


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------

class StartQualRunRequest(BaseModel):
    raw_text: str
    structured_hints: dict | None = None


class StartQualRunResponse(BaseModel):
    run_id: str


class StartMCTSRunRequest(BaseModel):
    goal: str
    seed: str
    budget: int = 12


class StartMCTSRunResponse(BaseModel):
    run_id: str


# ---------------------------------------------------------------------------
# SSE generator (shared pattern for both pipelines)
# ---------------------------------------------------------------------------

def _sse_generator(store: dict):
    """Yields SSE data frames from a run store's queue until done."""
    sent = 0
    keepalive_counter = 0
    while True:
        queue: list = store["queue"]
        while sent < len(queue):
            event = queue[sent]
            sent += 1
            data = event.model_dump_json()
            yield f"data: {data}\n\n"
            keepalive_counter = 0
        if store["done"] and sent >= len(store["queue"]):
            break
        time.sleep(0.1)
        keepalive_counter += 1
        # Send a comment every 5 seconds to keep the connection alive
        if keepalive_counter >= 50:
            yield ": keepalive\n\n"
            keepalive_counter = 0


# ---------------------------------------------------------------------------
# Qualitative pipeline
# ---------------------------------------------------------------------------

def _qual_worker(run_id: str, scenario_input: ScenarioInput) -> None:
    store = _qual_runs[run_id]
    try:
        result = orchestrate_qual_run(
            scenario_input=scenario_input,
            run_id=run_id,
            event_queue=store["queue"],
        )
        store["result"] = result
    except Exception:
        err = traceback.format_exc()
        store["queue"].append(
            StageEvent(stage="error", message=f"Backend crashed: {err}")
        )
    finally:
        store["done"] = True


@app.post("/qualitative/runs", response_model=StartQualRunResponse)
def start_qual_run(body: StartQualRunRequest) -> StartQualRunResponse:
    run_id = str(uuid.uuid4())[:8]
    scenario_input = ScenarioInput(
        raw_text=body.raw_text,
        structured_hints=body.structured_hints,
    )
    _qual_runs[run_id] = {"queue": [], "result": None, "done": False}
    thread = threading.Thread(
        target=_qual_worker,
        args=(run_id, scenario_input),
        daemon=True,
    )
    thread.start()
    return StartQualRunResponse(run_id=run_id)


@app.get("/qualitative/runs/{run_id}/stream")
def stream_qual_run(run_id: str) -> StreamingResponse:
    if run_id not in _qual_runs:
        raise HTTPException(status_code=404, detail="Run not found")
    return StreamingResponse(
        _sse_generator(_qual_runs[run_id]),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/qualitative/runs/{run_id}/result")
def get_qual_result(run_id: str) -> QualitativeRunResult:
    if run_id not in _qual_runs:
        raise HTTPException(status_code=404, detail="Run not found")
    store = _qual_runs[run_id]
    if not store["done"]:
        raise HTTPException(status_code=202, detail="Run still in progress")
    return store["result"]


# ---------------------------------------------------------------------------
# MCTS quantitative pipeline
# ---------------------------------------------------------------------------

def _mcts_worker(run_id: str, goal: str, seed: str, budget: int) -> None:
    store = _mcts_runs[run_id]
    try:
        result = mcts_orchestrator.run(
            goal=goal,
            seed=seed,
            budget=budget,
            event_queue=store["queue"],
        )
        store["result"] = result
    except Exception:
        err = traceback.format_exc()
        store["queue"].append(
            MCTSCompleteEvent(
                run_id=run_id,
                best_node_id=None,
                robust_node_id=None,
                upside_node_id=None,
                total_nodes_explored=0,
                total_nodes_pruned=0,
                recommendation=f"Run failed: {err}",
            )
        )
    finally:
        store["done"] = True


@app.post("/runs", response_model=StartMCTSRunResponse)
def start_mcts_run(body: StartMCTSRunRequest) -> StartMCTSRunResponse:
    run_id = str(uuid.uuid4())[:8]
    _mcts_runs[run_id] = {"queue": [], "result": None, "done": False}
    thread = threading.Thread(
        target=_mcts_worker,
        args=(run_id, body.goal, body.seed, body.budget),
        daemon=True,
    )
    thread.start()
    return StartMCTSRunResponse(run_id=run_id)


@app.get("/runs/{run_id}/stream")
def stream_mcts_run(run_id: str) -> StreamingResponse:
    if run_id not in _mcts_runs:
        raise HTTPException(status_code=404, detail="Run not found")
    return StreamingResponse(
        _sse_generator(_mcts_runs[run_id]),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/runs/{run_id}/result")
def get_mcts_result(run_id: str) -> MCTSRunResult:
    if run_id not in _mcts_runs:
        raise HTTPException(status_code=404, detail="Run not found")
    store = _mcts_runs[run_id]
    if not store["done"]:
        raise HTTPException(status_code=202, detail="Run still in progress")
    return store["result"]


# ---------------------------------------------------------------------------
# Utility
# ---------------------------------------------------------------------------

@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
