import json
import sqlite3
from pathlib import Path

from schemas import BranchPlan, EvalResult, TickSnapshot

DB_PATH = Path(__file__).parent / "simulation.db"


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = _connect()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS branches (
            branch_id       TEXT PRIMARY KEY,
            run_id          TEXT NOT NULL,
            parent_branch_id TEXT,
            reasoning       TEXT,
            action_schedule TEXT,
            status          TEXT DEFAULT 'pending',
            score           REAL,
            eval_json       TEXT
        );

        CREATE TABLE IF NOT EXISTS snapshots (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_id   TEXT NOT NULL,
            tick        INTEGER NOT NULL,
            state_json  TEXT NOT NULL
        );
        """
    )
    conn.commit()
    conn.close()


def save_branch(run_id: str, plan: BranchPlan) -> None:
    conn = _connect()
    conn.execute(
        """
        INSERT OR REPLACE INTO branches
            (branch_id, run_id, parent_branch_id, reasoning, action_schedule, status)
        VALUES (?, ?, ?, ?, ?, 'running')
        """,
        (
            plan.branch_id,
            run_id,
            plan.parent_branch_id,
            plan.reasoning,
            json.dumps([a.model_dump() for a in plan.action_schedule]),
        ),
    )
    conn.commit()
    conn.close()


def save_snapshot(snap: TickSnapshot) -> None:
    conn = _connect()
    conn.execute(
        "INSERT INTO snapshots (branch_id, tick, state_json) VALUES (?, ?, ?)",
        (snap.branch_id, snap.tick, snap.model_dump_json()),
    )
    conn.commit()
    conn.close()


def save_eval(result: EvalResult) -> None:
    conn = _connect()
    status = "passed" if result.passed else "failed"
    conn.execute(
        """
        UPDATE branches
        SET status = ?, score = ?, eval_json = ?
        WHERE branch_id = ?
        """,
        (status, result.score, result.model_dump_json(), result.branch_id),
    )
    conn.commit()
    conn.close()


def get_all_evals(run_id: str) -> list[dict]:
    conn = _connect()
    rows = conn.execute(
        "SELECT eval_json FROM branches WHERE run_id = ? AND eval_json IS NOT NULL",
        (run_id,),
    ).fetchall()
    conn.close()
    return [json.loads(row["eval_json"]) for row in rows]


def get_snapshots(branch_id: str) -> list[dict]:
    conn = _connect()
    rows = conn.execute(
        "SELECT state_json FROM snapshots WHERE branch_id = ? ORDER BY tick ASC",
        (branch_id,),
    ).fetchall()
    conn.close()
    return [json.loads(row["state_json"]) for row in rows]
