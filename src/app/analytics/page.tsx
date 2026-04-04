"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import {
  getLatestRun,
  StoredRun,
  VariantRunResult,
  ComparativeSummary,
} from "@/lib/runStore";

// ── Helpers ─────────────────────────────────────────────────────────────────

function countTurns(variant: VariantRunResult): number {
  return variant.attempts.reduce((sum, a) => sum + a.turns.length, 0);
}

function countAttempts(variant: VariantRunResult): number {
  return variant.attempts.length;
}

const VARIANT_COLORS = [
  { bar: "bg-primary", barFaded: "bg-primary/30", text: "text-primary", ring: "ring-primary/30", badge: "bg-primary/10 text-primary" },
  { bar: "bg-tertiary", barFaded: "bg-tertiary/30", text: "text-tertiary", ring: "ring-tertiary/30", badge: "bg-tertiary/10 text-tertiary" },
  { bar: "bg-secondary", barFaded: "bg-secondary/30", text: "text-secondary", ring: "ring-secondary/30", badge: "bg-secondary/10 text-secondary" },
];

// ── Component ────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const [run, setRun] = useState<StoredRun | null>(null);

  useEffect(() => {
    setRun(getLatestRun());
  }, []);

  const qualResult = run?.qualResult ?? null;
  const simulations = qualResult?.simulations ?? [];
  const comparative: ComparativeSummary | null = qualResult?.comparative_summary ?? null;

  // Derived stats
  const totalTurns = simulations.reduce((sum, sim) => sum + countTurns(sim), 0);
  const totalAttempts = simulations.reduce((sum, sim) => sum + countAttempts(sim), 0);
  const completedVariants = simulations.filter((s) => s.status === "completed").length;
  const failedVariants = simulations.filter((s) => s.status === "failed").length;

  // Max turns across variants for bar scaling
  const maxTurns = Math.max(1, ...simulations.map(countTurns));

  const hasData = simulations.length > 0;

  // Gauge for completion rate
  const CIRC = 603;
  const completionPct = simulations.length > 0 ? (completedVariants / simulations.length) * 100 : 0;
  const gaugeOffset = CIRC * (1 - completionPct / 100);

  return (
    <div className="min-h-screen bg-surface">
      <TopNav />
      <div className="flex">
        <Sidebar />
        <main className="ml-64 pt-8 pb-16 px-12 min-h-screen space-y-10">
          {/* Back button */}
          <Link
            href="/repository"
            className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:text-primary-dim transition-colors font-[family-name:var(--font-label)]"
          >
            <span className="material-symbols-outlined text-lg">arrow_back</span>
            Back to Repository
          </Link>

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
              Flock Analytics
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
                  <Link href="/pond" className="text-primary font-bold underline">
                    Strategy Pond
                  </Link>{" "}
                  to populate this dashboard.
                </p>
              </div>
            </div>
          )}

          {hasData && (
            <div className="grid grid-cols-12 gap-8">
              {/* ── Variant Dialogue Breakdown ─────────────────────────────── */}
              <div className="col-span-8 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col min-h-[400px]">
                <div className="flex justify-between items-start mb-8">
                  <div>
                    <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                      Variant Dialogue Breakdown
                    </h3>
                    <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Turns per Strategy Variant
                    </p>
                  </div>
                  <span className="px-4 py-1 bg-primary/10 text-primary rounded-full font-bold text-[10px] tracking-widest border border-primary/20 uppercase font-[family-name:var(--font-label)]">
                    {simulations.length} Variants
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

                  {/* Turn count bars */}
                  <div className="absolute inset-0 flex items-end gap-6 px-8 pb-10 pt-6">
                    {simulations.map((sim, i) => {
                      const turns = countTurns(sim);
                      const attempts = countAttempts(sim);
                      const vc = VARIANT_COLORS[i % VARIANT_COLORS.length];
                      const pct = Math.max(8, (turns / maxTurns) * 200);
                      return (
                        <div key={sim.variant_id} className="flex-1 flex flex-col items-center gap-2">
                          <div className="relative w-full flex flex-col justify-end" style={{ height: 220 }}>
                            <div
                              className={`w-full rounded-t-lg transition-all ${sim.status === "completed" ? vc.bar : "bg-secondary/50"}`}
                              style={{ height: `${pct}px` }}
                              title={`${sim.title}: ${turns} turns, ${attempts} attempt(s)`}
                            />
                          </div>
                          <span className={`text-[9px] font-bold ${vc.text} font-[family-name:var(--font-label)] text-center leading-tight`} style={{ maxWidth: 100 }}>
                            {sim.title}
                          </span>
                          <span className="text-[8px] text-on-surface/40 font-[family-name:var(--font-label)]">
                            {turns} turns · {attempts} att.
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Legend */}
                  <div className="absolute bottom-6 right-6 flex gap-6 bg-white/90 p-4 rounded-xl border-2 border-on-surface/10 backdrop-blur-sm shadow-sm">
                    <div className="flex flex-col">
                      <span className="text-[9px] font-extrabold text-on-surface/40 uppercase font-[family-name:var(--font-label)]">
                        Total Turns
                      </span>
                      <span className="text-lg font-extrabold text-primary font-[family-name:var(--font-headline)]">
                        {totalTurns}
                      </span>
                    </div>
                    <div className="w-[2px] h-10 bg-on-surface/5" />
                    <div className="flex flex-col">
                      <span className="text-[9px] font-extrabold text-on-surface/40 uppercase font-[family-name:var(--font-label)]">
                        Attempts
                      </span>
                      <span className="text-lg font-extrabold text-secondary font-[family-name:var(--font-headline)]">
                        {totalAttempts}
                      </span>
                    </div>
                    <div className="w-[2px] h-10 bg-on-surface/5" />
                    <div className="flex flex-col">
                      <span className="text-[9px] font-extrabold text-on-surface/40 uppercase font-[family-name:var(--font-label)]">
                        Passed
                      </span>
                      <span className="text-lg font-extrabold text-tertiary font-[family-name:var(--font-headline)]">
                        {completedVariants}/{simulations.length}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ── Completion Gauge ──────────────────────────────────────── */}
              <div className="col-span-4 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col items-center justify-between">
                <div className="w-full text-left">
                  <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                    Success Rate
                  </h3>
                  <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                    Variant Completion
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
                      {Math.round(completionPct)}
                    </span>
                    <span className="text-[10px] font-extrabold text-on-surface/40 uppercase tracking-[0.2em] mt-1 font-[family-name:var(--font-label)]">
                      % Complete
                    </span>
                  </div>
                </div>

                <div className="w-full grid grid-cols-2 gap-4">
                  <div className="bg-white p-4 rounded-xl border-2 border-on-surface/5 flex flex-col gap-1">
                    <span className="text-[9px] font-extrabold text-on-surface/30 uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Completed
                    </span>
                    <span className="text-xl font-extrabold text-primary font-[family-name:var(--font-headline)]">
                      {completedVariants}
                    </span>
                  </div>
                  <div className="bg-white p-4 rounded-xl border-2 border-on-surface/5 flex flex-col gap-1">
                    <span className="text-[9px] font-extrabold text-on-surface/30 uppercase tracking-widest font-[family-name:var(--font-label)]">
                      Failed
                    </span>
                    <span className="text-xl font-extrabold text-secondary font-[family-name:var(--font-headline)]">
                      {failedVariants}
                    </span>
                  </div>
                </div>
              </div>

              {/* ── Variant Detail Cards ─────────────────────────────────── */}
              <div className="col-span-12 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col gap-8">
                <div>
                  <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                    Strategy Variant Results
                  </h3>
                  <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                    Per-Variant Breakdown — {simulations.length} variants, {totalAttempts} total attempts
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {simulations.map((sim, i) => {
                    const vc = VARIANT_COLORS[i % VARIANT_COLORS.length];
                    const turns = countTurns(sim);
                    const attempts = countAttempts(sim);
                    const passedAttempts = sim.attempts.filter((a) => a.passed).length;

                    return (
                      <div key={sim.variant_id} className={`p-6 rounded-xl border-2 border-on-surface/5 ring-2 ${vc.ring} flex flex-col gap-4`}>
                        <div className="flex items-center justify-between">
                          <h4 className={`text-lg font-extrabold font-[family-name:var(--font-headline)] ${vc.text}`}>
                            {sim.title}
                          </h4>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold font-[family-name:var(--font-label)] ${
                            sim.status === "completed" ? "bg-primary/10 text-primary" : "bg-secondary/10 text-secondary"
                          }`}>
                            {sim.status === "completed" ? "✓ PASSED" : "✗ FAILED"}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                          <div className="text-center">
                            <p className="text-2xl font-extrabold font-[family-name:var(--font-headline)] text-on-surface">{turns}</p>
                            <p className="text-[9px] font-bold uppercase tracking-widest text-on-surface/40 font-[family-name:var(--font-label)]">Turns</p>
                          </div>
                          <div className="text-center">
                            <p className="text-2xl font-extrabold font-[family-name:var(--font-headline)] text-on-surface">{attempts}</p>
                            <p className="text-[9px] font-bold uppercase tracking-widest text-on-surface/40 font-[family-name:var(--font-label)]">Attempts</p>
                          </div>
                          <div className="text-center">
                            <p className="text-2xl font-extrabold font-[family-name:var(--font-headline)] text-on-surface">{passedAttempts}</p>
                            <p className="text-[9px] font-bold uppercase tracking-widest text-on-surface/40 font-[family-name:var(--font-label)]">Passed</p>
                          </div>
                        </div>

                        {/* Attempt progress bars */}
                        <div className="space-y-2">
                          {sim.attempts.map((attempt) => {
                            const turnPct = Math.min(100, (attempt.turns.length / Math.max(1, turns)) * 100);
                            return (
                              <div key={attempt.attempt_id}>
                                <div className="flex justify-between mb-0.5">
                                  <span className="text-[9px] font-bold text-on-surface/50 font-[family-name:var(--font-label)]">
                                    Attempt {attempt.attempt_id + 1}
                                  </span>
                                  <span className={`text-[9px] font-bold ${attempt.passed ? "text-primary" : "text-secondary"} font-[family-name:var(--font-label)]`}>
                                    {attempt.passed ? "PASS" : "FAIL"} · {attempt.turns.length} turns
                                  </span>
                                </div>
                                <div className="h-2 bg-on-surface/5 rounded-full overflow-hidden border border-on-surface/10">
                                  <div className={`h-full rounded-full ${attempt.passed ? vc.bar : "bg-secondary/50"}`} style={{ width: `${turnPct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Final plan snippet */}
                        {sim.final_plan && sim.final_plan.steps.length > 0 && (
                          <div className="bg-on-surface/[0.02] rounded-lg p-3 border border-on-surface/5">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-on-surface/40 font-[family-name:var(--font-label)] mb-2">Final Plan</p>
                            {sim.final_plan.steps.slice(0, 3).map((step) => (
                              <p key={step.step_number} className="text-xs text-on-surface/70 leading-relaxed">
                                <span className="font-bold text-on-surface">{step.step_number}.</span> {step.action}
                              </p>
                            ))}
                            {sim.final_plan.steps.length > 3 && (
                              <p className="text-[10px] text-on-surface/40 mt-1">+{sim.final_plan.steps.length - 3} more steps</p>
                            )}
                          </div>
                        )}

                        {/* Failed carry-forward */}
                        {sim.status === "failed" && sim.attempts.length > 0 && sim.attempts[sim.attempts.length - 1].carry_forward && (
                          <div className="bg-secondary/5 rounded-lg p-3 border border-secondary/10">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-secondary font-[family-name:var(--font-label)] mb-1">Failure Reason</p>
                            <p className="text-xs text-on-surface/70">
                              {sim.attempts[sim.attempts.length - 1].carry_forward!.what_failed}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ── Comparative Ranking ───────────────────────────────────── */}
              {comparative && (
                <div className="col-span-12 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29] flex flex-col gap-6">
                  <div className="flex justify-between items-center">
                    <div>
                      <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)]">
                        Comparative Ranking
                      </h3>
                      <p className="text-xs text-on-surface-variant font-bold uppercase tracking-widest font-[family-name:var(--font-label)]">
                        AI-Generated Strategy Comparison
                      </p>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-3xl font-extrabold text-primary font-[family-name:var(--font-headline)]">
                        {comparative.ranked_approaches.length}
                      </span>
                      <span className="text-[9px] font-extrabold text-on-surface/30 uppercase tracking-widest font-[family-name:var(--font-label)]">
                        Ranked Approaches
                      </span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {comparative.ranked_approaches.map((ra, i) => {
                      const vc = VARIANT_COLORS[i % VARIANT_COLORS.length];
                      return (
                        <div key={ra.variant_id} className="flex items-start gap-6 p-4 rounded-xl bg-on-surface/[0.02] border border-on-surface/5">
                          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${vc.badge}`}>
                            <span className="text-2xl font-extrabold font-[family-name:var(--font-headline)]">#{ra.rank}</span>
                          </div>
                          <div className="flex-1">
                            <h4 className="text-lg font-bold font-[family-name:var(--font-headline)] text-on-surface mb-1">{ra.title}</h4>
                            <p className="text-sm text-on-surface-variant leading-relaxed mb-2">{ra.rationale}</p>
                            <div className="flex items-center gap-2">
                              <span className="material-symbols-outlined text-sm text-primary">lightbulb</span>
                              <span className="text-xs text-on-surface/60 italic">{ra.when_to_use}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {comparative.common_failure_modes.length > 0 && (
                    <div className="p-6 bg-secondary/5 rounded-xl border-2 border-secondary/10">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-secondary font-[family-name:var(--font-label)] mb-3">
                        Common Failure Modes
                      </p>
                      <div className="space-y-2">
                        {comparative.common_failure_modes.map((fm, i) => (
                          <p key={i} className="text-xs text-on-surface/70 flex items-start gap-2">
                            <span className="text-secondary mt-0.5">•</span>
                            {fm}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="p-6 bg-primary/5 rounded-xl border-2 border-primary/10">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-primary font-[family-name:var(--font-label)] mb-2">
                      Recommended Next Experiment
                    </p>
                    <p className="text-sm text-on-surface leading-relaxed italic">
                      &ldquo;{comparative.recommended_next_experiment}&rdquo;
                    </p>
                  </div>
                </div>
              )}

              {/* ── Qualitative Summary ───────────────────────────────────── */}
              {run?.qualSummary && (
                <div className="col-span-12 bg-surface-container-lowest border-2 border-on-surface/10 p-10 hand-drawn-border shadow-[4px_4px_0px_#312e29]">
                  <h3 className="text-2xl font-extrabold text-on-surface font-[family-name:var(--font-headline)] mb-4">
                    Synthesis Summary
                  </h3>
                  <p className="text-sm text-on-surface-variant leading-relaxed whitespace-pre-wrap">
                    {run.qualSummary}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <footer className="pt-10 flex justify-between items-center border-t-2 border-on-surface/5 text-[10px] font-extrabold tracking-widest text-on-surface/30 uppercase font-[family-name:var(--font-label)]">
            <div className="flex gap-10">
              <span className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${hasData ? "bg-primary animate-pulse" : "bg-outline-variant"}`} />
                {hasData ? `Variants: ${simulations.length}` : "No Data"}
              </span>
              <span className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${hasData ? "bg-secondary" : "bg-outline-variant"}`} />
                {hasData ? `Turns: ${totalTurns}` : "Awaiting Run"}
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
