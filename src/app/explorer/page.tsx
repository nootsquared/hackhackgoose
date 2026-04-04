"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import { getLatestRun, StoredRun, MCTSNode } from "@/lib/runStore";

// ── Layout helpers ───────────────────────────────────────────────────────────

const POSITIONS = [
  "top-[8%] left-[4%]",
  "top-[8%] left-[36%]",
  "top-[8%] right-[4%]",
  "bottom-[22%] left-[12%]",
  "bottom-[22%] left-[44%]",
  "bottom-[22%] right-[4%]",
];

const ROTATIONS = ["rotate-1", "-rotate-1", "rotate-2", "-rotate-2", "rotate-1", "-rotate-1"];
const ICONS = ["schema", "hub", "star", "water_drop", "home", "flight_takeoff"];

// ── Component ────────────────────────────────────────────────────────────────

export default function ExplorerPage() {
  const [run, setRun] = useState<StoredRun | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const r = getLatestRun();
    setRun(r);
    if (r?.mctsResult?.best_node_id) {
      setSelectedId(r.mctsResult.best_node_id);
    }
  }, []);

  const mcts = run?.mctsResult ?? null;

  // Build display node list: best + non-pruned, capped at 6
  const displayNodes: (MCTSNode & { _key: string })[] = [];
  if (mcts) {
    const all = Object.entries(mcts.nodes).map(([k, v]) => ({ ...v, _key: k }));
    // Best node first
    if (mcts.best_node_id && mcts.nodes[mcts.best_node_id]) {
      displayNodes.push({ ...mcts.nodes[mcts.best_node_id], _key: mcts.best_node_id });
    }
    // Add non-pruned, non-best, sorted by total_ev desc
    const rest = all
      .filter((n) => !n.pruned && n._key !== mcts.best_node_id)
      .sort((a, b) => b.total_ev - a.total_ev);
    for (const n of rest) {
      if (displayNodes.length >= 6) break;
      displayNodes.push(n);
    }
    // Fill with pruned if not enough
    if (displayNodes.length < 3) {
      const pruned = all.filter((n) => n.pruned && n._key !== mcts.best_node_id);
      for (const n of pruned) {
        if (displayNodes.length >= 6) break;
        displayNodes.push(n);
      }
    }
  }

  const selected = selectedId ? displayNodes.find((n) => n._key === selectedId) : null;
  const bestEv = mcts ? Math.max(...Object.values(mcts.nodes).map((n) => n.total_ev), 1) : 1;

  const efficacy =
    mcts && mcts.best_node_id && mcts.nodes[mcts.best_node_id]?.ensemble_result
      ? Math.round((mcts.nodes[mcts.best_node_id].ensemble_result!.mean_score * 100) * 10) / 10
      : null;

  return (
    <div className="min-h-screen bg-surface">
      <TopNav />
      <div className="flex">
        <Sidebar />
        <main className="ml-64 flex-1 min-h-screen p-12 overflow-hidden relative">
          {/* Background */}
          <div className="absolute inset-0 picnic-pattern -z-10" />

          {/* Header */}
          <header className="mb-12 max-w-2xl relative">
            <div className="absolute -top-12 -left-8 opacity-20">
              <span className="material-symbols-outlined text-primary" style={{ fontSize: 120, fontVariationSettings: "'FILL' 1" }}>
                schema
              </span>
            </div>
            <h1 className="text-6xl font-[family-name:var(--font-headline)] font-extrabold text-on-surface tracking-tighter leading-none mb-4 -rotate-1">
              Branch <span className="text-primary">Explorer</span>
            </h1>
            <p className="text-lg text-on-surface-variant max-w-lg">
              {mcts
                ? `Displaying ${displayNodes.length} strategy branches from MCTS — ${mcts.total_nodes_explored} total nodes explored.`
                : "Run a simulation to explore strategy branches."}
            </p>
          </header>

          {!mcts ? (
            <div className="bg-surface-container-lowest border-4 border-dashed border-outline-variant p-20 rounded-[3rem] flex flex-col items-center gap-6 text-center">
              <span className="material-symbols-outlined text-6xl text-outline-variant">account_tree</span>
              <div>
                <h3 className="text-2xl font-extrabold font-[family-name:var(--font-headline)] mb-2">No branches yet</h3>
                <p className="text-sm text-on-surface-variant">
                  Complete a simulation on the{" "}
                  <a href="/pond" className="text-primary font-bold underline">
                    Strategy Pond
                  </a>{" "}
                  to generate MCTS branches.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Map Viewport */}
              <div className="relative w-full h-[750px] bg-surface-container rounded-[3rem] p-8 overflow-hidden shadow-inner flex flex-col">
                {/* Legend */}
                <div className="absolute top-8 right-8 z-20 bg-surface-container-lowest p-6 rounded-xl shadow-xl -rotate-2 border border-outline-variant/10 max-w-xs">
                  <h3 className="font-[family-name:var(--font-headline)] font-bold text-primary mb-3">Map Legend</h3>
                  <ul className="space-y-3 font-[family-name:var(--font-label)] text-sm">
                    <li className="flex items-center gap-3">
                      <span className="w-4 h-4 bg-primary-container rounded-full ring-4 ring-primary/10" />
                      <span>Best Node</span>
                    </li>
                    <li className="flex items-center gap-3">
                      <span className="w-4 h-4 bg-surface-container-lowest border-2 border-dashed border-outline-variant rounded-full" />
                      <span>Strategy Branch</span>
                    </li>
                    <li className="flex items-center gap-3">
                      <span className="w-4 h-4 bg-secondary/20 rounded-full border border-secondary/40" />
                      <span>Pruned Branch</span>
                    </li>
                  </ul>
                  {mcts.recommendation && (
                    <div className="mt-4 pt-4 border-t border-outline-variant/20">
                      <p className="text-[10px] font-bold uppercase text-outline mb-1">Recommendation</p>
                      <p className="text-xs text-on-surface-variant leading-tight">{mcts.recommendation.slice(0, 100)}{mcts.recommendation.length > 100 ? "…" : ""}</p>
                    </div>
                  )}
                </div>

                {/* Path decorations */}
                <div className="absolute inset-0 pointer-events-none opacity-20">
                  {[
                    { top: "20%", left: "18%", rot: 30 },
                    { top: "28%", left: "28%", rot: 50 },
                    { top: "55%", left: "35%", rot: -10 },
                    { top: "60%", left: "50%", rot: 15 },
                  ].map((p, i) => (
                    <div key={i} className="absolute text-primary" style={{ top: p.top, left: p.left, transform: `rotate(${p.rot}deg)` }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 32 }}>polyline</span>
                    </div>
                  ))}
                </div>

                {/* Node cards */}
                {displayNodes.map((node, idx) => {
                  const isBest = node._key === mcts.best_node_id;
                  const isPruned = node.pruned;
                  const weight = bestEv > 0 ? Math.round((node.total_ev / bestEv) * 100) : 0;
                  const score = node.ensemble_result ? Math.round(node.ensemble_result.mean_score * 100) : null;
                  const isSelected = node._key === selectedId;

                  return (
                    <div
                      key={node._key}
                      className={`absolute z-10 w-64 group cursor-pointer ${POSITIONS[idx] ?? "top-[50%] left-[50%]"}`}
                      onClick={() => setSelectedId(node._key)}
                    >
                      <div
                        className={`p-5 rounded-xl transition-all ${ROTATIONS[idx]} ${isSelected ? "scale-105 shadow-2xl ring-2 ring-primary" : "hover:scale-102 shadow-lg hover:shadow-xl"} ${
                          isBest
                            ? "bg-primary-container"
                            : isPruned
                            ? "bg-surface-container border-2 border-dashed border-outline-variant/40 opacity-60"
                            : "bg-surface-container-lowest border-2 border-dashed border-outline-variant"
                        }`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex flex-col">
                            <span className={`font-[family-name:var(--font-label)] text-xs font-bold uppercase ${isBest ? "text-on-primary-container" : isPruned ? "text-outline" : "text-primary"}`}>
                              {isBest ? "Best Node" : isPruned ? "Pruned" : `Branch ${idx + 1}`}
                            </span>
                            <span className={`text-[10px] font-bold ${isBest ? "text-on-primary-container/60" : "text-outline"}`}>
                              EV: {node.total_ev.toFixed(2)} · Visits: {node.visits}
                            </span>
                          </div>
                          {score != null ? (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-[family-name:var(--font-label)] ${isBest ? "bg-on-primary-container/20 text-on-primary-container" : "bg-primary/10 text-primary"}`}>
                              {score}%
                            </span>
                          ) : (
                            <span className={`material-symbols-outlined text-base ${isBest ? "text-on-primary-container" : "text-primary"}`}>{ICONS[idx]}</span>
                          )}
                        </div>

                        <h4 className={`font-[family-name:var(--font-headline)] font-extrabold text-base mb-2 leading-tight ${isBest ? "text-on-primary-container" : "text-on-surface"}`}>
                          {node.strategy_summary ? node.strategy_summary.slice(0, 60) + (node.strategy_summary.length > 60 ? "…" : "") : node.branch_plan.branch_id}
                        </h4>

                        <div className="space-y-2">
                          <div>
                            <p className={`text-[10px] font-bold uppercase mb-0.5 ${isBest ? "text-on-primary-container" : "text-primary"}`}>Why</p>
                            <p className={`text-[10px] leading-tight ${isBest ? "text-on-primary-container/80" : "text-on-surface-variant"}`}>
                              {node.branch_plan.reasoning ? node.branch_plan.reasoning.slice(0, 80) + (node.branch_plan.reasoning.length > 80 ? "…" : "") : "—"}
                            </p>
                          </div>
                          {(isPruned || node.prune_reason) && (
                            <div className="pt-2 border-t border-dashed border-outline-variant/30">
                              <p className="text-[10px] font-bold uppercase text-error mb-0.5">Why Not</p>
                              <p className={`text-[10px] leading-tight ${isBest ? "text-on-primary-container/80" : "text-outline"}`}>
                                {node.prune_reason ?? "Pruned by MCTS"}
                              </p>
                            </div>
                          )}
                        </div>

                        {score != null && (
                          <div className="mt-3 flex gap-2 items-center">
                            <div className="h-1 flex-1 bg-surface-container rounded-full overflow-hidden">
                              <div className="h-full bg-primary" style={{ width: `${score}%` }} />
                            </div>
                            <span className="text-[10px] font-bold font-[family-name:var(--font-label)]">{score}%</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Bottom bar */}
                <div className="mt-auto relative z-30">
                  <div className="bg-surface-container-highest/80 backdrop-blur-sm p-6 flex items-center justify-between rounded-2xl">
                    <div className="flex items-center gap-6">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-[family-name:var(--font-label)] text-outline uppercase tracking-widest font-bold">
                          Current Simulation
                        </span>
                        <span className="text-lg font-[family-name:var(--font-headline)] font-extrabold text-on-surface">
                          {run?.scenario ? run.scenario.slice(0, 50) + (run.scenario.length > 50 ? "…" : "") : "Optimized Strategy Sequence"}
                        </span>
                      </div>
                      <div className="h-10 w-px bg-outline-variant/20" />
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-primary">
                          <span className="material-symbols-outlined">trending_up</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] font-[family-name:var(--font-label)] text-outline font-bold">Efficacy</span>
                          <span className="text-md font-[family-name:var(--font-headline)] font-bold text-primary">
                            {efficacy != null ? `${efficacy}%` : "—"}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <button className="px-4 py-2 bg-surface-container rounded-lg font-[family-name:var(--font-label)] text-xs font-bold hover:bg-surface-dim transition-colors">
                        Export Map
                      </button>
                      <a
                        href="/pond"
                        className="px-6 py-2 bg-primary text-on-primary rounded-lg font-[family-name:var(--font-label)] text-xs font-bold shadow-lg shadow-primary/20"
                      >
                        New Simulation
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Selected node detail */}
              {selected && (
                <div className="mt-8 bg-surface-container-lowest border-2 border-on-surface/10 p-8 rounded-[2rem] hand-drawn-border shadow-[4px_4px_0px_#312e29]">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-outline font-[family-name:var(--font-label)] tracking-widest">
                        {selected._key === mcts.best_node_id ? "Best Node — Full Detail" : "Selected Branch"}
                      </span>
                      <h4 className="text-2xl font-extrabold font-[family-name:var(--font-headline)] mt-1">
                        {selected.strategy_summary ?? selected.branch_plan.branch_id}
                      </h4>
                    </div>
                    {selected.ensemble_result && (
                      <div className="flex gap-6 text-right">
                        <div>
                          <p className="text-[9px] uppercase text-outline font-bold font-[family-name:var(--font-label)]">Mean Score</p>
                          <p className="text-2xl font-extrabold text-primary font-[family-name:var(--font-headline)]">
                            {(selected.ensemble_result.mean_score * 100).toFixed(1)}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[9px] uppercase text-outline font-bold font-[family-name:var(--font-label)]">P(Success)</p>
                          <p className="text-2xl font-extrabold text-secondary font-[family-name:var(--font-headline)]">
                            {(selected.ensemble_result.p_success * 100).toFixed(0)}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[9px] uppercase text-outline font-bold font-[family-name:var(--font-label)]">Robustness</p>
                          <p className="text-2xl font-extrabold text-tertiary font-[family-name:var(--font-headline)]">
                            {selected.ensemble_result.robustness_index.toFixed(3)}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {selected.branch_plan.reasoning}
                  </p>
                  {selected.ensemble_result?.trial_results && selected.ensemble_result.trial_results.length > 0 && (
                    <div className="mt-6 grid grid-cols-3 gap-4">
                      {selected.ensemble_result.trial_results.map((t, i) => (
                        <div key={i} className={`p-4 rounded-xl border-2 ${t.passed ? "border-primary/20 bg-primary/5" : "border-secondary/20 bg-secondary/5"}`}>
                          <p className="text-[10px] font-bold uppercase font-[family-name:var(--font-label)] text-on-surface/50 mb-1">{t.scenario_name}</p>
                          <p className={`text-lg font-extrabold font-[family-name:var(--font-headline)] ${t.passed ? "text-primary" : "text-secondary"}`}>
                            {(t.score * 100).toFixed(1)}%
                          </p>
                          <p className="text-[10px] text-on-surface/40">Rating {t.final_rating.toFixed(2)} · Rank #{t.final_rank}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Execute section */}
              <div className="mt-8 flex justify-end">
                <div className="bg-secondary-container p-8 rounded-[2rem] shadow-2xl hover:shadow-primary/20 transition-all rotate-1 cursor-pointer w-full max-w-xl group">
                  <div className="flex justify-between items-start mb-3">
                    <span className="font-[family-name:var(--font-label)] text-xs font-bold text-on-secondary-container uppercase tracking-widest">
                      Master Directives
                    </span>
                    <span className="material-symbols-outlined text-on-secondary-container group-hover:rotate-12 transition-transform" style={{ fontSize: 32 }}>
                      hub
                    </span>
                  </div>
                  <h4 className="font-[family-name:var(--font-headline)] font-extrabold text-3xl text-on-secondary-container mb-2 leading-none">
                    {mcts.goal || "Strategy Dominance"}
                  </h4>
                  <p className="text-sm text-on-secondary-container/80 mb-4">
                    {mcts.recommendation ? mcts.recommendation.slice(0, 150) + (mcts.recommendation.length > 150 ? "…" : "") : "Establishing optimal strategies using high-fidelity branching logic."}
                  </p>
                  <a
                    href="/pond"
                    className="w-full bg-on-secondary-container text-secondary-container py-4 rounded-xl font-[family-name:var(--font-headline)] font-bold flex items-center justify-center gap-3 group-hover:scale-[1.02] transition-transform"
                  >
                    <span>Run New Simulation</span>
                    <span className="material-symbols-outlined">rocket_launch</span>
                  </a>
                </div>
              </div>
            </>
          )}

          {/* FAB */}
          <a href="/pond" className="fixed bottom-12 right-12 bg-primary text-on-primary w-16 h-16 rounded-full shadow-2xl flex items-center justify-center group active:scale-90 transition-all z-50">
            <span className="material-symbols-outlined text-2xl group-hover:rotate-12 transition-transform">add</span>
          </a>

          {/* Goose Callout */}
          <div className="fixed bottom-24 left-80 max-w-xs z-50">
            <div className="bg-surface-container-lowest p-5 rounded-2xl shadow-xl relative border border-outline-variant/20 -rotate-1">
              <p className="text-sm leading-relaxed">
                {mcts
                  ? `${mcts.total_nodes_explored} nodes explored, ${mcts.total_nodes_pruned} pruned. Click any branch to inspect its reasoning.`
                  : "The primary logic path is paved with quality decisions. Run a simulation first."}
              </p>
              <div className="flex items-center gap-2 mt-3">
                <div className="w-8 h-8 rounded-full bg-primary-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-on-primary-container text-sm">person</span>
                </div>
                <span className="text-xs font-[family-name:var(--font-headline)] font-extrabold text-primary uppercase">Chief Gander</span>
              </div>
              <div className="absolute -bottom-2 left-6 w-4 h-4 bg-surface-container-lowest rotate-45 border-r border-b border-outline-variant/20" />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
