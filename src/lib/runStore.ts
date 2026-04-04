/**
 * Run store — persists completed qualitative simulation runs.
 *
 * Strategy:
 *  - localStorage is always used as an immediate local cache.
 *  - When Supabase is configured AND the user is authenticated, runs are
 *    also synced to the `qualitative_runs` Postgres table (with RLS).
 *  - All public functions are async so callers can await them; localStorage
 *    operations are synchronous under the hood and return immediately.
 */

import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const STORE_KEY  = "meridian_runs";
const MAX_STORED = 20;

// ── Types ─────────────────────────────────────────────────────────────────

export interface FinalPlanStep {
  step_number: number;
  action:      string;
  rationale:   string;
}

export interface FinalPlanOutput {
  steps:               FinalPlanStep[];
  risks:               string[];
  open_questions:      string[];
  grounding_citations: string[];
}

export interface DialogueTurn {
  turn_id:    number;
  attempt_id: number;
  speaker:    string;
  text:       string;
  timestamp:  number;
}

export interface CarryForward {
  what_failed:         string;
  constraints_violated: string[];
  suggested_pivots:    string[];
}

export interface SimAttemptTrace {
  attempt_id:   number;
  turns:        DialogueTurn[];
  carry_forward: CarryForward | null;
  passed:       boolean;
}

export interface VariantRunResult {
  variant_id: string;
  title:      string;
  status:     "completed" | "failed";
  attempts:   SimAttemptTrace[];
  final_plan: FinalPlanOutput | null;
}

export interface RankedApproach {
  variant_id:  string;
  title:       string;
  rank:        number;
  rationale:   string;
  when_to_use: string;
}

export interface ComparativeSummary {
  ranked_approaches:           RankedApproach[];
  common_failure_modes:        string[];
  recommended_next_experiment: string;
}

export interface QualitativeRunResult {
  run_id:              string;
  status:              "running" | "completed" | "failed";
  simulations:         VariantRunResult[];
  comparative_summary: ComparativeSummary | null;
  attempts:            SimAttemptTrace[];
  final_plan:          FinalPlanOutput | null;
}

export interface StoredRun {
  id:          string;
  timestamp:   number;
  scenario:    string;
  context:     string;
  qualResult:  QualitativeRunResult | null;
  qualSummary: string;
}

// ── localStorage helpers ──────────────────────────────────────────────────

function readLocal(): StoredRun[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as StoredRun[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(runs: StoredRun[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(runs.slice(0, MAX_STORED)));
  } catch {
    // Storage quota — ignore silently
  }
}

// ── Supabase helpers ──────────────────────────────────────────────────────

async function getAuthUserId(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

function rowToStoredRun(row: Record<string, unknown>): StoredRun {
  return {
    id:          row.id as string,
    timestamp:   row.timestamp as number,
    scenario:    (row.scenario as string) ?? "",
    context:     (row.context  as string) ?? "",
    qualResult:  row.qual_result as QualitativeRunResult | null,
    qualSummary: (row.qual_summary as string) ?? "",
  };
}

// ── Public API ────────────────────────────────────────────────────────────

/**
 * Save a run.
 * - Always writes to localStorage immediately.
 * - If authenticated, also upserts to Supabase.
 */
export async function saveRun(run: StoredRun): Promise<void> {
  // Local first
  const existing = readLocal().filter(r => r.id !== run.id);
  writeLocal([run, ...existing]);

  // Supabase (best-effort)
  const userId = await getAuthUserId();
  if (!userId) return;
  try {
    await supabase.from("qualitative_runs").upsert({
      id:          run.id,
      user_id:     userId,
      timestamp:   run.timestamp,
      scenario:    run.scenario,
      context:     run.context,
      qual_result: run.qualResult,
      qual_summary: run.qualSummary,
    });
  } catch {
    // Non-fatal
  }
}

/**
 * Get all runs, newest first.
 * - Returns Supabase data when authenticated.
 * - Falls back to localStorage otherwise.
 */
export async function getAllRuns(): Promise<StoredRun[]> {
  const userId = await getAuthUserId();
  if (userId) {
    try {
      const { data, error } = await supabase
        .from("qualitative_runs")
        .select("*")
        .eq("user_id", userId)
        .order("timestamp", { ascending: false });
      if (!error && data) return data.map(rowToStoredRun);
    } catch {
      // Fall through to localStorage
    }
  }
  return readLocal();
}

/**
 * Get one run by id.
 * Checks Supabase first (if authenticated), then localStorage.
 */
export async function getRunById(id: string): Promise<StoredRun | null> {
  const userId = await getAuthUserId();
  if (userId) {
    try {
      const { data } = await supabase
        .from("qualitative_runs")
        .select("*")
        .eq("id", id)
        .eq("user_id", userId)
        .single();
      if (data) return rowToStoredRun(data as Record<string, unknown>);
    } catch {
      // Fall through
    }
  }
  return readLocal().find(r => r.id === id) ?? null;
}

/**
 * Delete one run (both localStorage and Supabase).
 */
export async function deleteRun(id: string): Promise<void> {
  writeLocal(readLocal().filter(r => r.id !== id));
  const userId = await getAuthUserId();
  if (!userId) return;
  try {
    await supabase
      .from("qualitative_runs")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
  } catch {
    // Non-fatal
  }
}

/**
 * Clear all runs (localStorage and Supabase).
 */
export async function clearRuns(): Promise<void> {
  writeLocal([]);
  const userId = await getAuthUserId();
  if (!userId) return;
  try {
    await supabase
      .from("qualitative_runs")
      .delete()
      .eq("user_id", userId);
  } catch {
    // Non-fatal
  }
}

/** Synchronous read from localStorage only — for places that can't be async. */
export function getLatestRunSync(): StoredRun | null {
  const all = readLocal();
  return all.length > 0 ? all[0] : null;
}
