"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import { getLatestRun, StoredRun, MCTSNode } from "@/lib/runStore";

// ── Helpers ─────────────────────────────────────────────────────────────────

function classifyNodes(nodes: Record<string, MCTSNode>) {
  const all = Object.values(nodes);
  const tiers = [
    all.filter((n) => n.depth === 0),
    all.filter((n) => n.depth === 1 || n.depth === 2),
    all.filter((n) => n.depth >= 3),
  ];
  return tiers.map((tier) => ({
    total: tier.length,
    retained: tier.filter((n) => !n.pruned).length,
  }));
}

const TIER_LABELS = ["Tier I: Roots", "Tier II: Branches", "Tier III: Blooms"];

// ── Component ────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const [run, setRun] = useState<StoredRun | null>(null);

  useEffect(() => {
    setRun(getLatestRun());
  }, []);

  const mcts = run?.mctsResult ?? null;
  const bestNode = mcts && mcts.best_node_id ? mcts.nodes[mcts.best_node_id] : null;
  const ensemble = bestNode?.ensemble_result ?? null;

  // Derived stats
  const vitality = ensemble ? Math.round(ensemble.mean_score * 100 * 10) / 10 : null;
  const stdScore = ensemble ? Math.round(ensemble.std_score * 1000) / 1000 : null;
  const robustness = ensemble ? Math.round(ensemble.robustness_index * 1000) / 1000 : null;
  const pSuccess = ensemble ? Math.round(ensemble.p_success * 100) : null;
  const totalExplored = mcts?.total_nodes_explored ?? 0;
  const totalPruned = mcts?.total_nodes_pruned ?? 0;

  // Gauge: circumference ≈ 603 for r=96
  const CIRC = 603;
  const gaugeOffset = vitality != null ? CIRC * (1 - vitality / 100) : CIRC;

  // Tier counts
  const tiers = mcts ? classifyNodes(mcts.nodes) : null;

  // Trial results for scatter (from best node or any node that has results)
  const trialResults = ensemble?.trial_results ?? [];

  // Scatter point coords from trial results
  const scatterPoints = trialResults.map((t, i) => ({
    x: Math.round((t.final_rating / 5) * 85 + 5),
    y: Math.round((t.score) * 80 + 5),
    passed: t.passed,
    name: t.scenario_name,
  }));

  const hasData = !!mcts;

  return (
    <div className="min-h-screen bg-surface">
      <TopNav />
      <div className="flex">
        <Sidebar />
        <main className="ml-64 pt-8 pb-16 px-12 min-h-screen space-y-10">
          {/* Header */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-4">
              <span
                className={`text-primary font-bold text-[10px] tracking-[0.4em] uppercase px-3 py-1 rounded-full font-[family-name:var(--font-label)] ${
                  hasData ? "bg-primary/10" : "bg-on-surface/5 text-on-surface/40"
                }`}
              >
                {hasData ? "Status: Data Loaded" : "Status: Awaiting Simulation"}
              </span>
              <div className="h-[2px] flex-1 bg-gradient-to-r from-primary/20 to-transparent" />
            </div>
            <h2 className="text-5xl font-extrabold text-on-surface tracking-tight font-[family-name:var(--font-headline)]">
              Intelligence Growth Feed
            </h2>
            {run && (
              <p className="text-sm text-on-surface-variant font-[family-name:var(--font-label)]">
                Last run:{" "}
                <span className="font-bold text-on-surface">
                  {run.scenario.slice(0, 80)}
                  {run.scenario.length > 80 ? "…" : ""}
                </span>
              </p>
            )}
          </section>

          {!hasData && (
            <div className="bg-surface-container-lowest border-2 border-dashed border-outline-variant p-16 rounded-3xl flex flex-col items-center gap-6 text-center">
              <span className="material-symbols-outlined text-5xl text-outline-variant">analytics</span>
              <div>
                <h3 className="text-xl font-extrabold font-[family-name:var(--font-headline)] mb-2">No simulation data yet</h3>
                <p className="text-sm text-on-surface-variant">
                  Run a simulation from the{" "}
                  <a href="/pond" className="text-primary font-bold underline">
                    Strategy Pond
                  </a>{" "}
                  to populate this dashboard.
                </p>
              </div>
            </div>
          )}

          {hasData && (
            <div className="grid grid-cols-12 gap-8">
              {/* Convergence Map */}
              <div className="col-span-8 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col min-h-[400px]">
                <div className="flex justify-between items-start mb-8">
                  <div>
                    <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                      Convergence Map
                    </h3>
                    <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Strategy Distribution Efficiency
                    </p>
                  </div>
                  <span className="px-4 py-1 bg-primary/10 text-primary rounded-full font-bold text-[10px] tracking-widest border border-primary/20 uppercase font-[family-name:var(--font-label)]">
                    {totalExplored} Nodes
                  </span>
                </div>

                <div className="flex-1 relative rounded-xl bg-white border-2 border-on-surface/5 overflow-hidden min-h-[250px]">
                  <div
                    className="absolute inset-0 opacity-10"
                    style={{
                      backgroundImage: "radial-gradient(#312e29 1px, transparent 1px)",
                      backgroundSize: "20px 20px",
                    }}
                  />

                  {/* Trial result bars */}
                  {trialResults.length > 0 ? (
                    <div className="absolute inset-0 flex items-end gap-3 px-8 pb-10 pt-6">
                      {trialResults.map((t, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center gap-2">
                          <div className="relative w-full flex flex-col justify-end" style={{ height: 160 }}>
                            <div
                              className={`w-full rounded-t-lg transition-all ${t.passed ? "bg-primary/70" : "bg-secondary/50"}`}
                              style={{ height: `${Math.max(8, t.score * 160)}px` }}
                              title={`${t.scenario_name}: ${(t.score * 100).toFixed(1)}%`}
                            />
                          </div>
                          <span className="text-[8px] font-bold text-on-surface/40 font-[family-name:var(--font-label)] text-center leading-tight" style={{ maxWidth: 60 }}>
                            {t.scenario_name.split(" ").slice(0, 2).join(" ")}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <svg className="w-full h-full opacity-20" viewBox="0 0 800 300">
                        <path d="M 50,250 Q 150,100 250,180 T 450,80 T 650,120 T 750,60" fill="none" stroke="#476500" strokeWidth="3" strokeDasharray="8 4" />
                      </svg>
                    </div>
                  )}

                  {/* Legend */}
                  <div className="absolute bottom-6 right-6 flex gap-6 bg-white/90 p-4 rounded-xl border-2 border-on-surface/10 backdrop-blur-sm shadow-sm">
                    <div className="flex flex-col">
                      <span className="text-[9px] font-extrabold text-on-surface/40 uppercase font-[family-name:var(--font-label)]">
                        Risk Alpha
                      </span>
                      <span className="text-lg font-extrabold text-primary font-[family-name:var(--font-headline)]">
                        {stdScore != null ? stdScore.toFixed(3) : "—"}
                      </span>
                    </div>
                    <div className="w-[2px] h-10 bg-on-surface/5" />
                    <div className="flex flex-col">
                      <span className="text-[9px] font-extrabold text-on-surface/40 uppercase font-[family-name:var(--font-label)]">
                        Resonance
                      </span>
                      <span className="text-lg font-extrabold text-secondary font-[family-name:var(--font-headline)]">
                        {pSuccess != null ? `${pSuccess}%` : "—"}
                      </span>
                    </div>
                    <div className="w-[2px] h-10 bg-on-surface/5" />
                    <div className="flex flex-col">
                      <span className="text-[9px] font-extrabold text-on-surface/40 uppercase font-[family-name:var(--font-label)]">
                        Robustness
                      </span>
                      <span className="text-lg font-extrabold text-tertiary font-[family-name:var(--font-headline)]">
                        {robustness != null ? robustness.toFixed(3) : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Growth Confidence Gauge */}
              <div className="col-span-4 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col items-center justify-between">
                <div className="w-full text-left">
                  <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                    Growth Confidence
                  </h3>
                  <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                    Aggregate Vitality Vector
                  </p>
                </div>

                {/* Circular gauge */}
                <div className="relative w-56 h-56 flex items-center justify-center my-6">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle className="text-on-surface/5" cx="112" cy="112" r="96" fill="transparent" stroke="currentColor" strokeDasharray="8 6" strokeWidth="4" />
                    <circle
                      className="text-primary"
                      cx="112"
                      cy="112"
                      r="96"
                      fill="transparent"
                      stroke="currentColor"
                      strokeDasharray={CIRC}
                      strokeDashoffset={gaugeOffset}
                      strokeLinecap="round"
                      strokeWidth="12"
                      style={{ transition: "stroke-dashoffset 0.8s ease" }}
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-6xl font-extrabold text-on-surface tracking-tighter font-[family-name:var(--font-headline)]">
                      {vitality != null ? vitality : "—"}
                    </span>
                    <span className="text-[10px] font-extrabold text-on-surface/40 uppercase tracking-[0.2em] mt-1 font-[family-name:var(--font-label)]">
                      Vitality Score
                    </span>
                  </div>
                </div>

                <div className="w-full grid grid-cols-2 gap-4">
                  <div className="bg-white p-4 rounded-xl border-2 border-on-surface/5 flex flex-col gap-1">
                    <span className="text-[9px] font-extrabold text-on-surface/30 uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Floor
                    </span>
                    <span className="text-xl font-extrabold text-primary font-[family-name:var(--font-headline)]">
                      {ensemble ? (ensemble.floor_score * 100).toFixed(1) : "—"}
                    </span>
                  </div>
                  <div className="bg-white p-4 rounded-xl border-2 border-on-surface/5 flex flex-col gap-1">
                    <span className="text-[9px] font-extrabold text-on-surface/30 uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Ceiling
                    </span>
                    <span className="text-xl font-extrabold text-secondary font-[family-name:var(--font-headline)]">
                      {ensemble ? (ensemble.ceiling_score * 100).toFixed(1) : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Pruning Metrics */}
              <div className="col-span-5 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col gap-8">
                <div>
                  <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                    Pruning Metrics
                  </h3>
                  <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                    Node Retention vs. Shedding — {totalExplored} explored, {totalPruned} pruned
                  </p>
                </div>

                <div className="flex-1 space-y-8">
                  {tiers
                    ? tiers.map(({ total, retained }, i) => {
                        const retainedPct = total > 0 ? Math.round((retained / total) * 100) : 0;
                        return (
                          <div key={i} className="space-y-3">
                            <div className="flex justify-between items-end">
                              <span className="text-[10px] font-extrabold text-on-surface/60 uppercase tracking-widest font-[family-name:var(--font-label)]">
                                {TIER_LABELS[i]}
                              </span>
                              <span className="text-xs font-bold text-on-surface">
                                {retained}/{total} Nodes
                              </span>
                            </div>
                            <div className="h-4 bg-on-surface/5 rounded-full overflow-hidden relative border-2 border-on-surface/10">
                              <div className="absolute left-0 top-0 h-full bg-primary" style={{ width: `${retainedPct}%` }} />
                              <div className="absolute top-0 h-full bg-secondary/30" style={{ left: `${retainedPct}%`, width: `${100 - retainedPct}%` }} />
                            </div>
                          </div>
                        );
                      })
                    : TIER_LABELS.map((tier) => (
                        <div key={tier} className="space-y-3">
                          <div className="flex justify-between items-end">
                            <span className="text-[10px] font-extrabold text-on-surface/60 uppercase tracking-widest font-[family-name:var(--font-label)]">
                              {tier}
                            </span>
                            <span className="text-xs font-bold text-on-surface">—</span>
                          </div>
                          <div className="h-4 bg-on-surface/5 rounded-full border-2 border-on-surface/10" />
                        </div>
                      ))}
                </div>

                <div className="p-6 bg-primary/5 rounded-xl border-2 border-primary/10">
                  <p className="font-medium text-xs text-on-surface-variant/80 leading-relaxed italic">
                    &ldquo;Pruning fragile strategies allows focus to reach the core robust paths.&rdquo;
                  </p>
                  <span className="block mt-3 text-[10px] font-extrabold text-on-surface-variant/40 uppercase tracking-widest font-[family-name:var(--font-label)]">
                    &mdash; Strategy Log
                  </span>
                </div>
              </div>

              {/* Seed Convergence Matrix */}
              <div className="col-span-7 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col">
                <div className="flex justify-between items-center mb-8">
                  <div>
                    <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                      Scenario Results Matrix
                    </h3>
                    <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Score by Adversarial Scenario
                    </p>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-3xl font-extrabold text-primary font-[family-name:var(--font-headline)]">
                      &alpha; = {stdScore != null ? stdScore.toFixed(3) : "—"}
                    </span>
                    <span className="text-[9px] font-extrabold text-on-surface/30 uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Volatility Index
                    </span>
                  </div>
                </div>

                {trialResults.length > 0 ? (
                  <div className="flex-1 space-y-4 overflow-y-auto custom-scrollbar">
                    {trialResults.map((t, i) => (
                      <div key={i} className="flex items-center gap-4">
                        <div className="flex-1">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[11px] font-bold text-on-surface font-[family-name:var(--font-label)]">
                              {t.scenario_name}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-[family-name:var(--font-label)] ${t.passed ? "bg-primary/10 text-primary" : "bg-secondary/10 text-secondary"}`}>
                              {t.passed ? "PASS" : "FAIL"} — {(t.score * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-3 bg-on-surface/5 rounded-full overflow-hidden border border-on-surface/10">
                            <div
                              className={`h-full rounded-full ${t.passed ? "bg-primary" : "bg-secondary/60"}`}
                              style={{ width: `${Math.min(100, t.score * 100)}%` }}
                            />
                          </div>
                          <div className="flex justify-between mt-1">
                            <span className="text-[9px] text-on-surface/30 font-[family-name:var(--font-label)]">
                              Rating: {t.final_rating.toFixed(2)} · Rank: #{t.final_rank}
                            </span>
                            <span className="text-[9px] text-on-surface/30 font-[family-name:var(--font-label)]">
                              Revenue: ${t.final_revenue.toFixed(0)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 border-l-2 border-b-2 border-on-surface/20 relative mt-4 mx-6 mb-6 min-h-[200px]">
                    <span className="absolute -left-14 top-1/2 -rotate-90 text-[9px] font-extrabold text-on-surface/30 uppercase tracking-[0.4em] whitespace-nowrap font-[family-name:var(--font-label)]">
                      Risk Alpha
                    </span>
                    <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-[9px] font-extrabold text-on-surface/30 uppercase tracking-[0.4em] whitespace-nowrap font-[family-name:var(--font-label)]">
                      Convergence Coefficient
                    </span>
                    {scatterPoints.map((point, i) => (
                      <div
                        key={i}
                        className="absolute rounded-full border-2"
                        style={{
                          left: `${point.x}%`,
                          bottom: `${point.y}%`,
                          width: 14,
                          height: 14,
                          borderColor: point.passed ? "var(--color-primary)" : "var(--color-secondary)",
                          backgroundColor: point.passed
                            ? "color-mix(in srgb, var(--color-primary) 20%, transparent)"
                            : "color-mix(in srgb, var(--color-secondary) 20%, transparent)",
                        }}
                        title={point.name}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer */}
          <footer className="pt-10 flex justify-between items-center border-t-2 border-on-surface/5 text-[10px] font-extrabold tracking-widest text-on-surface/30 uppercase font-[family-name:var(--font-label)]">
            <div className="flex gap-10">
              <span className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${hasData ? "bg-primary animate-pulse" : "bg-outline-variant"}`} />
                {hasData ? `Nodes: ${totalExplored}` : "No Data"}
              </span>
              <span className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${hasData ? "bg-secondary" : "bg-outline-variant"}`} />
                {hasData ? `Pruned: ${totalPruned}` : "Awaiting Run"}
              </span>
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-tertiary" />
                {run ? new Date(run.timestamp).toLocaleString() : "—"}
              </span>
            </div>
            <div className="font-[family-name:var(--font-headline)] text-xs normal-case tracking-normal opacity-60">
              The Meridian Observatory
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
