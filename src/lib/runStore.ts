/**
 * Client-side run store backed by localStorage.
 * Persists completed qualitative simulation runs across page loads.
 */

const STORE_KEY = "meridian_runs";
const MAX_STORED = 20;

// ── Types ────────────────────────────────────────────────────────────────────

export interface FinalPlanStep {
  step_number: number;
  action: string;
  rationale: string;
}

export interface FinalPlanOutput {
  steps: FinalPlanStep[];
  risks: string[];
  open_questions: string[];
  grounding_citations: string[];
}

export interface DialogueTurn {
  turn_id: number;
  attempt_id: number;
  speaker: string;
  text: string;
  timestamp: number;
}

export interface CarryForward {
  what_failed: string;
  constraints_violated: string[];
  suggested_pivots: string[];
}

export interface SimAttemptTrace {
  attempt_id: number;
  turns: DialogueTurn[];
  carry_forward: CarryForward | null;
  passed: boolean;
}

export interface VariantRunResult {
  variant_id: string;
  title: string;
  status: "completed" | "failed";
  attempts: SimAttemptTrace[];
  final_plan: FinalPlanOutput | null;
}

export interface RankedApproach {
  variant_id: string;
  title: string;
  rank: number;
  rationale: string;
  when_to_use: string;
}

export interface ComparativeSummary {
  ranked_approaches: RankedApproach[];
  common_failure_modes: string[];
  recommended_next_experiment: string;
}

export interface QualitativeRunResult {
  run_id: string;
  status: "running" | "completed" | "failed";
  simulations: VariantRunResult[];
  comparative_summary: ComparativeSummary | null;
  attempts: SimAttemptTrace[];
  final_plan: FinalPlanOutput | null;
}

export interface StoredRun {
  id: string;
  timestamp: number;
  scenario: string;
  context: string;
  qualResult: QualitativeRunResult | null;
  qualSummary: string;
}

// ── Read / write ─────────────────────────────────────────────────────────────

function readAll(): StoredRun[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as StoredRun[]) : [];
  } catch {
    return [];
  }
}

function writeAll(runs: StoredRun[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(runs.slice(0, MAX_STORED)));
  } catch {
    // Storage quota — silently ignore
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/** Prepend a new run (or update if id already exists). */
export function saveRun(run: StoredRun): void {
  const existing = readAll().filter((r) => r.id !== run.id);
  writeAll([run, ...existing]);
}

/** Get all stored runs, newest first. */
export function getAllRuns(): StoredRun[] {
  return readAll();
}

/** Get the most-recently completed run. */
export function getLatestRun(): StoredRun | null {
  const all = readAll();
  return all.length > 0 ? all[0] : null;
}

/** Get one run by id. */
export function getRunById(id: string): StoredRun | null {
  return readAll().find((r) => r.id === id) ?? null;
}

/** Delete one run. */
export function deleteRun(id: string): void {
  writeAll(readAll().filter((r) => r.id !== id));
}

/** Clear all runs (including stale legacy data). */
export function clearRuns(): void {
  writeAll([]);
}
