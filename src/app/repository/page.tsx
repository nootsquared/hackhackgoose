"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import { getAllRuns, StoredRun } from "@/lib/runStore";

// ── Thumbnail ────────────────────────────────────────────────────────────────

function ScenarioThumbnail({ run, idx }: { run: StoredRun; idx: number }) {
  const score = run.mctsResult?.nodes[run.mctsResult.best_node_id ?? ""]?.ensemble_result?.mean_score ?? 0.5;
  const hue = Math.round(score * 120); // 0 = red, 120 = green
  const nodes = run.mctsResult?.total_nodes_explored ?? 0;

  // Generate deterministic "scatter" points from run id
  const pts = Array.from({ length: 12 }, (_, i) => {
    const hash = (run.id.charCodeAt(i % run.id.length) * (i + 7) * 31) % 1000;
    return { x: (hash % 280) + 10, y: ((hash * 17) % 160) + 10 };
  });

  return (
    <svg viewBox="0 0 300 180" className="w-full h-full" style={{ background: `hsl(${hue}, 20%, 96%)` }}>
      {/* Grid dots */}
      {Array.from({ length: 8 }, (_, row) =>
        Array.from({ length: 12 }, (_, col) => (
          <circle key={`${row}-${col}`} cx={col * 26 + 13} cy={row * 24 + 12} r={1.5} fill={`hsl(${hue}, 30%, 70%)`} opacity={0.4} />
        ))
      )}
      {/* Connecting lines */}
      {pts.slice(0, 6).map((p, i) => {
        const next = pts[(i + 1) % 6];
        return <line key={i} x1={p.x} y1={p.y} x2={next.x} y2={next.y} stroke={`hsl(${hue}, 50%, 40%)`} strokeWidth={1.5} opacity={0.4} strokeDasharray="4 3" />;
      })}
      {/* Scatter points */}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={i === 0 ? 8 : 4} fill={`hsl(${hue}, 60%, ${i === 0 ? 40 : 55}%)`} opacity={i === 0 ? 0.9 : 0.5} />
      ))}
      {/* Bar chart at bottom */}
      {Array.from({ length: 6 }, (_, i) => {
        const h = ((nodes + i * 7) % 50) + 15;
        return (
          <rect key={i} x={i * 46 + 14} y={180 - h - 10} width={28} height={h} rx={3} fill={`hsl(${hue}, 50%, 50%)`} opacity={0.35 + i * 0.05} />
        );
      })}
    </svg>
  );
}

// ── Status helpers ───────────────────────────────────────────────────────────

function getStatus(run: StoredRun): { label: string; colorClass: string } {
  const score = run.mctsResult?.nodes[run.mctsResult.best_node_id ?? ""]?.ensemble_result?.mean_score ?? null;
  if (score == null) return { label: "Partial", colorClass: "bg-tertiary text-on-tertiary" };
  if (score >= 0.85) return { label: "Masterpiece", colorClass: "bg-primary text-on-primary" };
  if (score >= 0.70) return { label: "Successful", colorClass: "bg-tertiary text-on-tertiary" };
  if (score >= 0.55) return { label: "Steady", colorClass: "bg-secondary text-on-secondary" };
  return { label: "Hazardous", colorClass: "bg-secondary text-on-secondary" };
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

// ── Component ────────────────────────────────────────────────────────────────

export default function RepositoryPage() {
  const [runs, setRuns] = useState<StoredRun[]>([]);

  useEffect(() => {
    setRuns(getAllRuns());
  }, []);

  const totalExplored = runs.reduce((sum, r) => sum + (r.mctsResult?.total_nodes_explored ?? 0), 0);
  const avgScore =
    runs.length > 0
      ? runs.reduce((sum, r) => {
          const s = r.mctsResult?.nodes[r.mctsResult.best_node_id ?? ""]?.ensemble_result?.mean_score ?? 0.5;
          return sum + s;
        }, 0) / runs.length
      : null;

  return (
    <div className="min-h-screen bg-surface">
      <TopNav />
      <div className="flex">
        <Sidebar />
        <main className="ml-64 flex-1 px-8 py-12">
          {/* Hero */}
          <section className="mb-16 relative overflow-hidden rounded-[2.5rem] checkered-pattern p-12 wobbly-1">
            <div className="relative z-10 max-w-2xl">
              <h1 className="text-5xl font-[family-name:var(--font-headline)] font-extrabold text-on-secondary-container mb-4 tracking-tighter">
                Strategy Repository
              </h1>
              <p className="text-lg text-on-secondary-container/80 leading-relaxed">
                Simulation History &amp; Results Library. Every simulation run is archived here with full scoring and strategy breakdowns.
              </p>
              <div className="flex gap-4 mt-8">
                <div className="bg-surface-container-lowest p-6 wobbly-2 shadow-sm inline-block">
                  <p className="font-[family-name:var(--font-label)] text-xs uppercase tracking-widest text-outline">
                    Avg. Vitality Score
                  </p>
                  <p className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-primary">
                    {avgScore != null ? `${(avgScore * 100).toFixed(1)}%` : "—"}
                  </p>
                </div>
                <div className="bg-surface-container-lowest p-6 wobbly-1 shadow-sm inline-block">
                  <p className="font-[family-name:var(--font-label)] text-xs uppercase tracking-widest text-outline">
                    Total Nodes Explored
                  </p>
                  <p className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-tertiary">
                    {totalExplored > 0 ? totalExplored.toLocaleString() : "—"}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Archive Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12">
            {runs.map((run, idx) => {
              const { label, colorClass } = getStatus(run);
              const score = run.mctsResult?.nodes[run.mctsResult.best_node_id ?? ""]?.ensemble_result?.mean_score ?? null;
              const nodes = run.mctsResult?.total_nodes_explored ?? 0;

              return (
                <a
                  key={run.id}
                  href="/analytics"
                  className={`bg-surface-container-lowest p-4 ${idx % 2 === 0 ? "wobbly-1" : "wobbly-2"} polaroid-shadow flex flex-col group cursor-pointer transition-transform hover:-translate-y-2 no-underline`}
                >
                  {/* Thumbnail */}
                  <div className="aspect-square bg-surface-container overflow-hidden rounded-lg mb-6 relative">
                    <ScenarioThumbnail run={run} idx={idx} />
                    <div className={`absolute top-4 right-4 ${colorClass} px-3 py-1 rounded-full font-[family-name:var(--font-label)] text-[10px] uppercase tracking-widest`}>
                      {label}
                    </div>
                    <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur p-2 rounded-lg border border-outline-variant/30 flex items-center gap-2">
                      <div className="w-8 h-8 rounded bg-surface-container flex items-center justify-center overflow-hidden">
                        <span className="material-symbols-outlined text-primary text-sm">account_tree</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[8px] font-[family-name:var(--font-label)] font-bold uppercase text-outline">Nodes Explored</span>
                        <span className="text-[10px] font-[family-name:var(--font-headline)] font-bold">
                          {nodes > 0 ? nodes.toLocaleString() : "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-2 pb-4">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="text-xl font-[family-name:var(--font-headline)] font-extrabold tracking-tight leading-tight max-w-[70%]">
                        {run.scenario.slice(0, 40)}{run.scenario.length > 40 ? "…" : ""}
                      </h3>
                      <span className="text-xs font-[family-name:var(--font-label)] text-outline">{formatDate(run.timestamp)}</span>
                    </div>
                    {run.goal && (
                      <p className="text-[10px] font-bold text-primary font-[family-name:var(--font-label)] uppercase tracking-widest mb-1">
                        Goal: {run.goal.slice(0, 50)}{run.goal.length > 50 ? "…" : ""}
                      </p>
                    )}
                    <p className="text-sm text-on-surface-variant mb-6 leading-snug">
                      {run.qualSummary ? run.qualSummary.slice(0, 100) + (run.qualSummary.length > 100 ? "…" : "") : "No summary available."}
                    </p>
                    <div className="flex justify-between items-center border-t border-dashed border-outline-variant pt-4">
                      <div className="flex items-center gap-1 text-primary">
                        <span className="material-symbols-outlined text-sm">speed</span>
                        <span className="text-xs font-bold font-[family-name:var(--font-label)]">
                          {score != null ? `${(score * 100).toFixed(1)}% Score` : "No score"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-secondary">
                        <span className="material-symbols-outlined text-sm">account_tree</span>
                        <span className="text-xs font-bold font-[family-name:var(--font-label)]">
                          {nodes > 0 ? `${nodes} Nodes` : "Qual only"}
                        </span>
                      </div>
                    </div>
                  </div>
                </a>
              );
            })}

            {/* Empty state card */}
            <a
              href="/pond"
              className="border-4 border-dashed border-outline-variant p-8 wobbly-2 flex flex-col items-center justify-center text-center opacity-40 hover:opacity-80 transition-opacity cursor-pointer no-underline"
            >
              <span className="material-symbols-outlined text-6xl mb-4">note_add</span>
              <h3 className="text-lg font-[family-name:var(--font-headline)] font-bold">Archive New Simulation</h3>
              <p className="text-xs font-[family-name:var(--font-label)] mt-2">Run a simulation to populate this archive.</p>
            </a>
          </div>

          {/* Goose Callout */}
          <div className="fixed bottom-12 right-12 z-50">
            <div className="bg-surface-container-lowest p-6 rounded-2xl shadow-xl wobbly-1 relative max-w-xs border border-outline-variant/15">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-primary-container rounded-full flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-on-primary-container">info</span>
                </div>
                <div>
                  <p className="text-sm font-bold font-[family-name:var(--font-headline)] mb-1">Gander&apos;s Tip</p>
                  <p className="text-xs text-on-surface-variant">
                    {runs.length > 0
                      ? `${runs.length} simulation${runs.length > 1 ? "s" : ""} archived. Click any card to view full analytics.`
                      : "Click any strategy card to view the full simulation breakdown. Each archive preserves the complete MCTS tree and dialogue history."}
                  </p>
                </div>
              </div>
              <div className="absolute bottom-[-10px] right-8 w-6 h-6 bg-surface-container-lowest rotate-45 border-r border-b border-outline-variant/15" />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
