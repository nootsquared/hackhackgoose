"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import { getAllRuns, deleteRun, clearRuns, StoredRun } from "@/lib/runStore";

// ── Thumbnail ────────────────────────────────────────────────────────────────

function ScenarioThumbnail({ run }: { run: StoredRun }) {
  const variantCount = run.qualResult?.simulations?.length ?? 0;
  const totalTurns = run.qualResult?.simulations?.reduce(
    (sum, sim) => sum + sim.attempts.reduce((s, a) => s + a.turns.length, 0),
    0
  ) ?? 0;
  const hue = variantCount > 0 ? (totalTurns > 10 ? 120 : totalTurns > 5 ? 60 : 30) : 0;

  // Generate deterministic scatter points from run id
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
      {/* Scatter points — one per variant */}
      {pts.slice(0, Math.max(3, variantCount)).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={i === 0 ? 8 : 4} fill={`hsl(${hue}, 60%, ${i === 0 ? 40 : 55}%)`} opacity={i === 0 ? 0.9 : 0.5} />
      ))}
      {/* Turn-count bars at bottom */}
      {run.qualResult?.simulations?.map((sim, i) => {
        const turns = sim.attempts.reduce((s, a) => s + a.turns.length, 0);
        const h = Math.min(80, Math.max(15, turns * 4));
        return (
          <rect key={i} x={i * 80 + 30} y={180 - h - 10} width={50} height={h} rx={3}
            fill={sim.status === "completed" ? `hsl(${hue}, 50%, 50%)` : `hsl(0, 50%, 60%)`} opacity={0.45} />
        );
      })}
    </svg>
  );
}

// ── Status helpers ───────────────────────────────────────────────────────────

function getStatus(run: StoredRun): { label: string; colorClass: string } {
  if (!run.qualResult) return { label: "Partial", colorClass: "bg-tertiary text-on-tertiary" };
  const sims = run.qualResult.simulations ?? [];
  const completed = sims.filter((s) => s.status === "completed").length;
  if (completed === sims.length && sims.length > 0) return { label: "All Passed", colorClass: "bg-primary text-on-primary" };
  if (completed > 0) return { label: "Mixed", colorClass: "bg-tertiary text-on-tertiary" };
  return { label: "Failed", colorClass: "bg-secondary text-on-secondary" };
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Component ────────────────────────────────────────────────────────────────

export default function RepositoryPage() {
  const [runs, setRuns] = useState<StoredRun[]>([]);

  useEffect(() => {
    setRuns(getAllRuns());
  }, []);

  // Aggregate stats from qualitative data
  const totalVariants = runs.reduce(
    (sum, r) => sum + (r.qualResult?.simulations?.length ?? 0), 0
  );
  const totalDialogueTurns = runs.reduce(
    (sum, r) =>
      sum +
      (r.qualResult?.simulations?.reduce(
        (vs, sim) => vs + sim.attempts.reduce((as, a) => as + a.turns.length, 0),
        0
      ) ?? 0),
    0
  );
  const completedVariants = runs.reduce(
    (sum, r) => sum + (r.qualResult?.simulations?.filter((s) => s.status === "completed").length ?? 0),
    0
  );

  function handleDelete(id: string) {
    deleteRun(id);
    setRuns(getAllRuns());
  }

  function handleClearAll() {
    clearRuns();
    setRuns([]);
  }

  return (
    <div className="min-h-screen bg-surface">
      <TopNav />
      <div className="flex">
        <Sidebar />
        <main className="ml-64 flex-1 px-8 py-12">
          {/* Back button */}
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:text-primary-dim transition-colors mb-6 font-[family-name:var(--font-label)]"
          >
            <span className="material-symbols-outlined text-lg">arrow_back</span>
            Back to Home
          </Link>

          {/* Hero */}
          <section className="mb-16 relative overflow-hidden rounded-[2.5rem] checkered-pattern p-12 wobbly-1">
            <div className="relative z-10 max-w-2xl">
              <h1 className="text-5xl font-[family-name:var(--font-headline)] font-extrabold text-on-secondary-container mb-4 tracking-tighter">
                Strategy Repository
              </h1>
              <p className="text-lg text-on-secondary-container/80 leading-relaxed">
                Simulation History &amp; Results Library. Every qualitative simulation run is archived here
                with full dialogue, variant breakdowns, and comparative rankings.
              </p>
              <div className="flex gap-4 mt-8 flex-wrap">
                <div className="bg-surface-container-lowest p-6 wobbly-2 shadow-sm inline-block">
                  <p className="font-[family-name:var(--font-label)] text-xs uppercase tracking-widest text-outline">
                    Variants Completed
                  </p>
                  <p className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-primary">
                    {completedVariants > 0 ? `${completedVariants}/${totalVariants}` : "—"}
                  </p>
                </div>
                <div className="bg-surface-container-lowest p-6 wobbly-1 shadow-sm inline-block">
                  <p className="font-[family-name:var(--font-label)] text-xs uppercase tracking-widest text-outline">
                    Total Dialogue Turns
                  </p>
                  <p className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-tertiary">
                    {totalDialogueTurns > 0 ? totalDialogueTurns.toLocaleString() : "—"}
                  </p>
                </div>
                <div className="bg-surface-container-lowest p-6 wobbly-2 shadow-sm inline-block">
                  <p className="font-[family-name:var(--font-label)] text-xs uppercase tracking-widest text-outline">
                    Simulations Run
                  </p>
                  <p className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-secondary">
                    {runs.length > 0 ? runs.length : "—"}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Clear stale data button */}
          {runs.length > 0 && (
            <div className="flex justify-end mb-6">
              <button
                onClick={handleClearAll}
                className="text-xs font-bold text-secondary hover:text-error transition-colors font-[family-name:var(--font-label)] uppercase tracking-widest flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">delete_sweep</span>
                Clear All Past Results
              </button>
            </div>
          )}

          {/* Archive Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12">
            {runs.map((run, idx) => {
              const { label, colorClass } = getStatus(run);
              const sims = run.qualResult?.simulations ?? [];
              const variantCount = sims.length;
              const completed = sims.filter((s) => s.status === "completed").length;
              const turns = sims.reduce(
                (vs, sim) => vs + sim.attempts.reduce((as, a) => as + a.turns.length, 0),
                0
              );
              const topRanked = run.qualResult?.comparative_summary?.ranked_approaches?.[0];

              return (
                <div
                  key={run.id}
                  className={`bg-surface-container-lowest p-4 ${idx % 2 === 0 ? "wobbly-1" : "wobbly-2"} polaroid-shadow flex flex-col group relative`}
                >
                  {/* Delete button */}
                  <button
                    onClick={() => handleDelete(run.id)}
                    className="absolute top-3 right-3 z-10 w-7 h-7 rounded-full bg-surface-container-high flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-error-container"
                    title="Remove from archive"
                  >
                    <span className="material-symbols-outlined text-sm text-on-surface-variant">close</span>
                  </button>

                  <Link href="/analytics" className="flex flex-col flex-1 cursor-pointer no-underline">
                    {/* Thumbnail */}
                    <div className="aspect-square bg-surface-container overflow-hidden rounded-lg mb-6 relative">
                      <ScenarioThumbnail run={run} />
                      <div className={`absolute top-4 right-4 ${colorClass} px-3 py-1 rounded-full font-[family-name:var(--font-label)] text-[10px] uppercase tracking-widest`}>
                        {label}
                      </div>
                      <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur p-2 rounded-lg border border-outline-variant/30 flex items-center gap-2">
                        <div className="w-8 h-8 rounded bg-surface-container flex items-center justify-center overflow-hidden">
                          <span className="material-symbols-outlined text-primary text-sm">groups</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[8px] font-[family-name:var(--font-label)] font-bold uppercase text-outline">Variants</span>
                          <span className="text-[10px] font-[family-name:var(--font-headline)] font-bold">
                            {variantCount > 0 ? `${completed}/${variantCount}` : "—"}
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
                      {run.context && (
                        <p className="text-[10px] font-bold text-primary font-[family-name:var(--font-label)] uppercase tracking-widest mb-1">
                          Context: {run.context.slice(0, 50)}{run.context.length > 50 ? "…" : ""}
                        </p>
                      )}
                      <p className="text-sm text-on-surface-variant mb-4 leading-snug">
                        {run.qualSummary ? run.qualSummary.slice(0, 100) + (run.qualSummary.length > 100 ? "…" : "") : "No summary available."}
                      </p>

                      {/* Top ranked variant */}
                      {topRanked && (
                        <div className="bg-primary/5 border border-primary/10 rounded-lg px-3 py-2 mb-4">
                          <span className="text-[9px] font-bold text-primary uppercase tracking-widest font-[family-name:var(--font-label)]">
                            Top Strategy: #{topRanked.rank}
                          </span>
                          <p className="text-xs font-bold text-on-surface mt-0.5">{topRanked.title}</p>
                        </div>
                      )}

                      <div className="flex justify-between items-center border-t border-dashed border-outline-variant pt-4">
                        <div className="flex items-center gap-1 text-primary">
                          <span className="material-symbols-outlined text-sm">forum</span>
                          <span className="text-xs font-bold font-[family-name:var(--font-label)]">
                            {turns > 0 ? `${turns} Turns` : "No dialogue"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-secondary">
                          <span className="material-symbols-outlined text-sm">compare_arrows</span>
                          <span className="text-xs font-bold font-[family-name:var(--font-label)]">
                            {variantCount > 0 ? `${variantCount} Variants` : "Qual only"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </div>
              );
            })}

            {/* Empty state card */}
            <Link
              href="/pond"
              className="border-4 border-dashed border-outline-variant p-8 wobbly-2 flex flex-col items-center justify-center text-center opacity-40 hover:opacity-80 transition-opacity cursor-pointer no-underline min-h-[300px]"
            >
              <span className="material-symbols-outlined text-6xl mb-4">note_add</span>
              <h3 className="text-lg font-[family-name:var(--font-headline)] font-bold">Archive New Simulation</h3>
              <p className="text-xs font-[family-name:var(--font-label)] mt-2">Run a simulation to populate this archive.</p>
            </Link>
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
                      ? `${runs.length} simulation${runs.length > 1 ? "s" : ""} archived. Click any card to view full analytics and variant breakdowns.`
                      : "Click any strategy card to view the full simulation breakdown. Each archive preserves the complete dialogue and comparative analysis."}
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
