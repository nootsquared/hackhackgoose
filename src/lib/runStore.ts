/**
 * Client-side run store backed by localStorage.
 * Persists completed simulation runs across page loads.
 */

const STORE_KEY = "meridian_runs";
const MAX_STORED = 20;

// ── Types ────────────────────────────────────────────────────────────────────

export interface TrialResult {
  scenario_name: string;
  scenario_description: string;
  score: number;
  passed: boolean;
  final_rating: number;
  final_rank: number;
  final_revenue: number;
}

export interface EnsembleResult {
  mean_score: number;
  std_score: number;
  p_success: number;
  floor_score: number;
  ceiling_score: number;
  robustness_index: number;
  trial_results: TrialResult[];
}

export interface Action {
  week: number;
  type: string;
  params: Record<string, unknown>;
}

export interface BranchPlan {
  branch_id: string;
  parent_branch_id: string | null;
  reasoning: string;
  action_schedule: Action[];
}

export interface MCTSNode {
  node_id: string;
  parent_id: string | null;
  depth: number;
  branch_plan: BranchPlan;
  strategy_summary: string;
  ensemble_result: EnsembleResult | null;
  visits: number;
  total_ev: number;
  children_ids: string[];
  pruned: boolean;
  prune_reason: string | null;
}

export interface MCTSRunResult {
  run_id: string;
  goal: string;
  nodes: Record<string, MCTSNode>;
  best_node_id: string | null;
  recommendation: string | null;
  robust_node_id: string | null;
  upside_node_id: string | null;
  total_nodes_explored: number;
  total_nodes_pruned: number;
}

export interface StoredRun {
  id: string;              // MCTS run_id (or qual run_id if no MCTS)
  timestamp: number;
  scenario: string;        // The "target outcome" / scenario text
  goal: string;            // The strategic objective (may be empty)
  mctsResult: MCTSRunResult | null;
  qualSummary: string;     // Last synthesis message from dialogue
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

/** Clear all runs. */
export function clearRuns(): void {
  writeAll([]);
}
