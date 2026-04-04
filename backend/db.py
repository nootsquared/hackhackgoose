"""
Database layer — Supabase Postgres backend (replaces SQLite).

Public API is unchanged from the previous sqlite3 version so all callers
(main.py, mcts_orchestrator.py, evaluator.py, test_mock.py) work without
any import changes.

Connection: reads DATABASE_URL from backend/.env
  postgresql://postgres:[password]@[host]:5432/postgres?sslmode=require
  (copy the Direct Connection string from Supabase → Project Settings → Database)
"""

import json
import os

import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

from schemas import BranchPlan, EvalResult, TickSnapshot

load_dotenv()

_DATABASE_URL = os.getenv("DATABASE_URL", "")


def _connect() -> psycopg2.extensions.connection:
    """Return a new psycopg2 connection with RealDictCursor as default."""
    conn = psycopg2.connect(
        _DATABASE_URL,
        cursor_factory=psycopg2.extras.RealDictCursor,
    )
    return conn


def init_db() -> None:
    """
    Ensure required tables exist. Safe to call on every startup — all DDL
    is idempotent. If you ran the Supabase migration (001_initial.sql) the
    tables already exist; this is a belt-and-suspenders safety net.
    """
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS branches (
                        branch_id        TEXT PRIMARY KEY,
                        run_id           TEXT NOT NULL,
                        parent_branch_id TEXT,
                        reasoning        TEXT,
                        action_schedule  TEXT,
                        status           TEXT DEFAULT 'pending',
                        score            DOUBLE PRECISION,
                        eval_json        TEXT
                    )
                """)
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS snapshots (
                        id          BIGSERIAL PRIMARY KEY,
                        branch_id   TEXT NOT NULL,
                        tick        INTEGER NOT NULL,
                        state_json  TEXT NOT NULL
                    )
                """)
                cur.execute("""
                    CREATE INDEX IF NOT EXISTS idx_snapshots_branch_id
                    ON snapshots (branch_id)
                """)
    finally:
        conn.close()


def save_branch(run_id: str, plan: BranchPlan) -> None:
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO branches
                        (branch_id, run_id, parent_branch_id, reasoning,
                         action_schedule, status)
                    VALUES (%s, %s, %s, %s, %s, 'running')
                    ON CONFLICT (branch_id) DO UPDATE SET
                        run_id           = EXCLUDED.run_id,
                        parent_branch_id = EXCLUDED.parent_branch_id,
                        reasoning        = EXCLUDED.reasoning,
                        action_schedule  = EXCLUDED.action_schedule,
                        status           = 'running'
                    """,
                    (
                        plan.branch_id,
                        run_id,
                        plan.parent_branch_id,
                        plan.reasoning,
                        json.dumps([a.model_dump() for a in plan.action_schedule]),
                    ),
                )
    finally:
        conn.close()


def save_snapshot(snap: TickSnapshot) -> None:
    conn = _connect()
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO snapshots (branch_id, tick, state_json) VALUES (%s, %s, %s)",
                    (snap.branch_id, snap.tick, snap.model_dump_json()),
                )
    finally:
        conn.close()


def save_eval(result: EvalResult) -> None:
    conn = _connect()
    status = "passed" if result.passed else "failed"
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE branches
                    SET status = %s, score = %s, eval_json = %s
                    WHERE branch_id = %s
                    """,
                    (status, result.score, result.model_dump_json(), result.branch_id),
                )
    finally:
        conn.close()


def get_all_evals(run_id: str) -> list[dict]:
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT eval_json FROM branches WHERE run_id = %s AND eval_json IS NOT NULL",
                (run_id,),
            )
            rows = cur.fetchall()
        return [json.loads(row["eval_json"]) for row in rows]
    finally:
        conn.close()


def get_snapshots(branch_id: str) -> list[dict]:
    conn = _connect()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT state_json FROM snapshots WHERE branch_id = %s ORDER BY tick ASC",
                (branch_id,),
            )
            rows = cur.fetchall()
        return [json.loads(row["state_json"]) for row in rows]
    finally:
        conn.close()
