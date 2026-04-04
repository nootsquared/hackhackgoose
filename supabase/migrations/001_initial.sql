-- ═══════════════════════════════════════════════════════════════════════
-- Meridian — Supabase migration 001: initial schema
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New query)
-- ═══════════════════════════════════════════════════════════════════════

-- ── Quantitative pipeline tables (used by Python backend) ────────────────

CREATE TABLE IF NOT EXISTS branches (
  branch_id        TEXT PRIMARY KEY,
  run_id           TEXT NOT NULL,
  parent_branch_id TEXT,
  reasoning        TEXT,
  action_schedule  TEXT,
  status           TEXT DEFAULT 'pending',
  score            DOUBLE PRECISION,
  eval_json        TEXT
);

CREATE TABLE IF NOT EXISTS snapshots (
  id          BIGSERIAL PRIMARY KEY,
  branch_id   TEXT NOT NULL,
  tick        INTEGER NOT NULL,
  state_json  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snapshots_branch_id ON snapshots (branch_id);

-- ── Qualitative runs (saved by the frontend after each simulation) ────────

CREATE TABLE IF NOT EXISTS qualitative_runs (
  id           TEXT PRIMARY KEY,
  user_id      UUID REFERENCES auth.users (id) ON DELETE CASCADE,
  timestamp    BIGINT NOT NULL,
  scenario     TEXT NOT NULL DEFAULT '',
  context      TEXT NOT NULL DEFAULT '',
  qual_result  JSONB,
  qual_summary TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for fast per-user queries sorted by newest first
CREATE INDEX IF NOT EXISTS idx_qual_runs_user_timestamp
  ON qualitative_runs (user_id, timestamp DESC);

-- ── Row-Level Security for qualitative_runs ──────────────────────────────

ALTER TABLE qualitative_runs ENABLE ROW LEVEL SECURITY;

-- Users can only read, insert, update and delete their own runs
CREATE POLICY "users_own_runs"
  ON qualitative_runs
  FOR ALL
  USING  (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ── Enable Google OAuth in Supabase Auth ─────────────────────────────────
-- NOTE: After running this SQL you must also:
--   1. Go to Supabase Dashboard → Authentication → Providers → Google
--   2. Enable Google, paste your Google OAuth Client ID and Secret
--   3. Add http://localhost:3000/auth/callback to "Redirect URLs"
--      (and your production domain/auth/callback for prod)
