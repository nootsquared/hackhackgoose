"use client";

import { useEffect, useState, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence, useInView } from "framer-motion";
import TopNav from "@/components/TopNav";
import {
  getAllRuns,
  getRunById,
  type StoredRun,
  type VariantRunResult,
  type ComparativeSummary,
} from "@/lib/runStore";

// ── Design tokens ──────────────────────────────────────────────────────────
const T = {
  bg:        "#F5F0E8",
  bgDim:     "#EDE8DF",
  bgDeep:    "#E3DDD4",
  ink:       "#0D0B08",
  inkSoft:   "#6B6460",
  inkFaint:  "#B8B3AE",
  gold:      "#8C6A3A",
  goldLight: "#B8894E",
  border:    "rgba(13,11,8,0.08)",
  borderMid: "rgba(13,11,8,0.12)",
  green:     "#3A6B50",
  greenDim:  "rgba(58,107,80,0.08)",
  red:       "#8B2500",
  redDim:    "rgba(139,37,0,0.08)",
  headline:  "var(--font-headline)",
  body:      "var(--font-body)",
  label:     "var(--font-label)",
} as const;

const VARIANT_PALETTE = [
  { main: "#8C6A3A", dim: "rgba(140,106,58,0.1)", border: "rgba(140,106,58,0.2)" },
  { main: "#3A6B50", dim: "rgba(58,107,80,0.1)",  border: "rgba(58,107,80,0.2)" },
  { main: "#2E5A7A", dim: "rgba(46,90,122,0.1)",  border: "rgba(46,90,122,0.2)" },
  { main: "#6B3A5A", dim: "rgba(107,58,90,0.1)",  border: "rgba(107,58,90,0.2)" },
];

// ── Helpers ────────────────────────────────────────────────────────────────

function countTurns(v: VariantRunResult) {
  return v.attempts.reduce((s, a) => s + a.turns.length, 0);
}

function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

// ── KPI card ──────────────────────────────────────────────────────────────

function KpiCard({ label, value, sub, accent, delay = 0 }: {
  label: string; value: string; sub?: string; accent?: string; delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 16 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      style={{
        flex: 1, minWidth: 140,
        background: T.bgDim, border: `1px solid ${T.border}`, borderRadius: "0.875rem",
        padding: "1.25rem 1.5rem",
      }}
    >
      <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.3em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.5rem" }}>
        {label}
      </p>
      <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "2rem", letterSpacing: "-0.045em", color: accent ?? T.ink, lineHeight: 1, marginBottom: sub ? "0.25rem" : 0 }}>
        {value}
      </p>
      {sub && <p style={{ fontFamily: T.label, fontSize: "0.55rem", letterSpacing: "0.1em", color: T.inkFaint }}>{sub}</p>}
    </motion.div>
  );
}

// ── Animated bar chart ─────────────────────────────────────────────────────

function VariantBarChart({ simulations, maxTurns }: { simulations: VariantRunResult[]; maxTurns: number }) {
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => { if (inView) setTimeout(() => setReady(true), 100); }, [inView]);

  return (
    <div ref={ref} style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: "1.25rem", minHeight: 180 }}>
      {simulations.map((sim, i) => {
        const turns = countTurns(sim);
        const pct = Math.max(0.04, turns / maxTurns);
        const vc = VARIANT_PALETTE[i % VARIANT_PALETTE.length];
        return (
          <div key={sim.variant_id} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "0.6rem" }}>
            <motion.p
              initial={{ opacity: 0 }}
              animate={ready ? { opacity: 1 } : {}}
              transition={{ duration: 0.4, delay: 0.3 + i * 0.08 }}
              style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1rem", color: sim.status === "completed" ? vc.main : T.inkFaint, letterSpacing: "-0.03em" }}
            >
              {turns}
            </motion.p>

            <div style={{ width: "100%", background: T.bgDeep, borderRadius: "3px 3px 0 0", overflow: "hidden", height: 160, display: "flex", alignItems: "flex-end" }}>
              <motion.div
                initial={{ height: 0 }}
                animate={ready ? { height: `${Math.round(pct * 100)}%` } : { height: 0 }}
                transition={{ duration: 0.9, delay: 0.1 + i * 0.1, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  width: "100%",
                  background: sim.status === "completed" ? vc.main : T.inkFaint,
                  borderRadius: "3px 3px 0 0",
                  minHeight: 4, opacity: sim.status === "completed" ? 0.8 : 0.25,
                }}
              />
            </div>

            <p style={{ fontFamily: T.label, fontSize: "0.58rem", letterSpacing: "0.05em", color: sim.status === "completed" ? vc.main : T.inkFaint, textAlign: "center", lineHeight: 1.3, maxWidth: 100 }}>
              {sim.title}
            </p>
            <div style={{
              background: sim.status === "completed" ? vc.dim : T.redDim,
              border: `1px solid ${sim.status === "completed" ? vc.border : "rgba(139,37,0,0.2)"}`,
              borderRadius: "999px", padding: "0.14rem 0.5rem",
              fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.18em",
              color: sim.status === "completed" ? vc.main : T.red, textTransform: "uppercase",
            }}>
              {sim.status === "completed" ? "Passed" : "Failed"}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Donut ring ─────────────────────────────────────────────────────────────

function CompletionRing({ pct, completed, total }: { pct: number; completed: number; total: number }) {
  const r = 72;
  const circ = 2 * Math.PI * r;
  const [animated, setAnimated] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inView = useInView(wrapRef, { once: true });
  useEffect(() => { if (inView) setTimeout(() => setAnimated(pct), 200); }, [inView, pct]);

  const dash = circ * (animated / 100);
  const accent = pct >= 75 ? T.green : pct >= 40 ? T.gold : T.red;

  return (
    <div ref={wrapRef} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1.25rem" }}>
      <div style={{ position: "relative", width: 180, height: 180 }}>
        <svg width="180" height="180" viewBox="0 0 180 180" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="90" cy="90" r={r} fill="none" stroke={T.bgDeep} strokeWidth="8" strokeDasharray="4 3" />
          <circle
            cx="90" cy="90" r={r} fill="none" stroke={accent} strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circ}`}
            style={{ transition: "stroke-dasharray 1s cubic-bezier(0.16, 1, 0.3, 1)" }}
          />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "2.25rem", color: accent, letterSpacing: "-0.06em", lineHeight: 1 }}>
            {Math.round(pct)}
          </span>
          <span style={{ fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.3em", color: T.inkFaint, textTransform: "uppercase" }}>
            % pass
          </span>
        </div>
      </div>
      <div style={{ display: "flex", gap: "1.5rem" }}>
        <div style={{ textAlign: "center" }}>
          <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.4rem", color: T.green, letterSpacing: "-0.04em" }}>{completed}</p>
          <p style={{ fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.22em", color: T.inkFaint, textTransform: "uppercase" }}>Passed</p>
        </div>
        <div style={{ width: 1, background: T.border }} />
        <div style={{ textAlign: "center" }}>
          <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.4rem", color: T.red, letterSpacing: "-0.04em" }}>{total - completed}</p>
          <p style={{ fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.22em", color: T.inkFaint, textTransform: "uppercase" }}>Failed</p>
        </div>
      </div>
    </div>
  );
}

// ── Variant detail card ───────────────────────────────────────────────────

function VariantCard({ sim, index }: { sim: VariantRunResult; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.15 });
  const vc = VARIANT_PALETTE[index % VARIANT_PALETTE.length];
  const turns = countTurns(sim);
  const passed = sim.attempts.filter(a => a.passed).length;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, delay: index * 0.07, ease: [0.16, 1, 0.3, 1] }}
      style={{
        background: T.bg, border: `1px solid ${T.border}`,
        borderTop: `2px solid ${sim.status === "completed" ? vc.main : T.red}`,
        borderRadius: "0.875rem", padding: "1.5rem",
        display: "flex", flexDirection: "column", gap: "1rem",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "0.5rem" }}>
        <h4 style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "0.95rem", color: sim.status === "completed" ? vc.main : T.inkSoft, letterSpacing: "-0.02em", lineHeight: 1.2, flex: 1 }}>
          {sim.title}
        </h4>
        <div style={{
          background: sim.status === "completed" ? vc.dim : T.redDim,
          border: `1px solid ${sim.status === "completed" ? vc.border : "rgba(139,37,0,0.2)"}`,
          borderRadius: "999px", padding: "0.18rem 0.6rem",
          fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.22em",
          color: sim.status === "completed" ? vc.main : T.red,
          textTransform: "uppercase", flexShrink: 0,
        }}>
          {sim.status === "completed" ? "✓ Passed" : "✗ Failed"}
        </div>
      </div>

      {/* Stats grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem" }}>
        {[{ label: "Turns", value: turns }, { label: "Attempts", value: sim.attempts.length }, { label: "Passed", value: passed }].map(({ label, value }) => (
          <div key={label} style={{ background: T.bgDim, borderRadius: "0.5rem", padding: "0.65rem", textAlign: "center" }}>
            <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.25rem", color: T.ink, letterSpacing: "-0.04em", lineHeight: 1 }}>{value}</p>
            <p style={{ fontFamily: T.label, fontSize: "0.46rem", letterSpacing: "0.2em", color: T.inkFaint, textTransform: "uppercase", marginTop: "0.2rem" }}>{label}</p>
          </div>
        ))}
      </div>

      {/* Attempt bars */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        {sim.attempts.map(att => {
          const turnPct = turns > 0 ? (att.turns.length / turns) * 100 : 0;
          return (
            <div key={att.attempt_id}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.28rem" }}>
                <span style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.12em", color: T.inkFaint }}>Attempt {att.attempt_id + 1}</span>
                <span style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.12em", color: att.passed ? vc.main : T.red }}>
                  {att.passed ? "PASS" : "FAIL"} · {att.turns.length} turns
                </span>
              </div>
              <div style={{ height: 3, background: T.bgDeep, borderRadius: 99, overflow: "hidden" }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${turnPct}%` }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                  style={{ height: "100%", background: att.passed ? vc.main : T.red, borderRadius: 99, opacity: 0.7 }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Final plan snippet */}
      {sim.final_plan && sim.final_plan.steps.length > 0 && (
        <div style={{ background: T.bgDim, borderRadius: "0.6rem", padding: "0.75rem 1rem", borderLeft: `2px solid ${vc.main}` }}>
          <p style={{ fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.28em", color: vc.main, textTransform: "uppercase", marginBottom: "0.5rem" }}>
            Final Plan
          </p>
          {sim.final_plan.steps.slice(0, 3).map(step => (
            <p key={step.step_number} style={{ fontFamily: T.body, fontSize: "0.72rem", color: T.inkSoft, lineHeight: 1.65, marginBottom: "0.2rem" }}>
              <span style={{ fontWeight: 700, color: T.ink }}>{step.step_number}.</span> {step.action}
            </p>
          ))}
          {sim.final_plan.steps.length > 3 && (
            <p style={{ fontFamily: T.label, fontSize: "0.48rem", color: T.inkFaint, marginTop: "0.35rem" }}>
              +{sim.final_plan.steps.length - 3} more steps
            </p>
          )}
        </div>
      )}

      {/* Failure carry-forward */}
      {sim.status === "failed" && sim.attempts.length > 0 && sim.attempts[sim.attempts.length - 1].carry_forward && (
        <div style={{ background: T.redDim, borderRadius: "0.6rem", padding: "0.75rem 1rem", borderLeft: `2px solid ${T.red}` }}>
          <p style={{ fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.28em", color: T.red, textTransform: "uppercase", marginBottom: "0.4rem" }}>
            Failure Reason
          </p>
          <p style={{ fontFamily: T.body, fontSize: "0.72rem", color: T.inkSoft, lineHeight: 1.65 }}>
            {sim.attempts[sim.attempts.length - 1].carry_forward!.what_failed}
          </p>
        </div>
      )}
    </motion.div>
  );
}

// ── Ranked approach row ────────────────────────────────────────────────────

function RankedRow({ ra, index }: {
  ra: { variant_id: string; title: string; rank: number; rationale: string; when_to_use: string };
  index: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.1 });
  const vc = VARIANT_PALETTE[index % VARIANT_PALETTE.length];
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: -16 }}
      animate={inView ? { opacity: 1, x: 0 } : {}}
      transition={{ duration: 0.5, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
      style={{
        display: "flex", alignItems: "flex-start", gap: "1.25rem",
        padding: "1.25rem", background: T.bg,
        border: `1px solid ${T.border}`, borderRadius: "0.875rem",
      }}
    >
      <div style={{
        width: 48, height: 48, borderRadius: "0.6rem",
        background: vc.dim, border: `1px solid ${vc.border}`,
        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}>
        <span style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.1rem", color: vc.main, letterSpacing: "-0.05em" }}>
          #{ra.rank}
        </span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h4 style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "0.95rem", color: T.ink, letterSpacing: "-0.025em", marginBottom: "0.35rem" }}>
          {ra.title}
        </h4>
        <p style={{ fontFamily: T.body, fontSize: "0.78rem", color: T.inkSoft, lineHeight: 1.7, marginBottom: "0.6rem" }}>
          {ra.rationale}
        </p>
        {ra.when_to_use && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <div style={{ width: 4, height: 4, borderRadius: "50%", background: vc.main, flexShrink: 0 }} />
            <p style={{ fontFamily: T.body, fontSize: "0.72rem", color: T.inkFaint, fontStyle: "italic" }}>
              {ra.when_to_use}
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ── Run selector ──────────────────────────────────────────────────────────

function RunSelector({ runs, currentId, onChange }: { runs: StoredRun[]; currentId: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = runs.find(r => r.id === currentId);

  return (
    <div style={{ position: "relative", zIndex: 20 }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          display: "flex", alignItems: "center", gap: "0.5rem",
          background: T.bgDim, border: `1px solid ${T.border}`,
          borderRadius: "0.6rem", padding: "0.5rem 0.875rem", cursor: "pointer",
          fontFamily: T.headline, fontWeight: 700, fontSize: "0.78rem", color: T.inkSoft,
          transition: "border-color 0.15s, color 0.15s",
        }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = T.borderMid; e.currentTarget.style.color = T.ink; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.color = T.inkSoft; }}
      >
        <span style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {current ? current.scenario.slice(0, 32) + (current.scenario.length > 32 ? "…" : "") : "Select run"}
        </span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
          <polyline points="2,4 6,8 10,4"/>
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}
            style={{
              position: "absolute", top: "calc(100% + 0.5rem)", left: 0,
              background: T.bg, border: `1px solid ${T.border}`,
              borderRadius: "0.75rem", overflow: "hidden",
              minWidth: 280, maxWidth: 360,
              boxShadow: "0 16px 48px rgba(13,11,8,0.12)",
            }}
          >
            {runs.map(r => (
              <button
                key={r.id}
                onClick={() => { onChange(r.id); setOpen(false); }}
                style={{
                  display: "block", width: "100%", textAlign: "left",
                  padding: "0.75rem 1rem", cursor: "pointer",
                  background: r.id === currentId ? T.bgDim : "transparent",
                  borderBottom: `1px solid ${T.border}`,
                  transition: "background 0.1s",
                  fontFamily: T.body, fontSize: "0.78rem",
                  color: r.id === currentId ? T.ink : T.inkSoft,
                  border: "none",
                }}
                onMouseEnter={e => { if (r.id !== currentId) e.currentTarget.style.background = T.bgDim; }}
                onMouseLeave={e => { if (r.id !== currentId) e.currentTarget.style.background = "transparent"; }}
              >
                <span style={{ display: "block", fontFamily: T.headline, fontWeight: 700, fontSize: "0.78rem", color: r.id === currentId ? T.gold : T.ink, marginBottom: "0.15rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {r.scenario.slice(0, 44)}{r.scenario.length > 44 ? "…" : ""}
                </span>
                <span style={{ fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.18em", color: T.inkFaint }}>
                  {new Date(r.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {r.id}
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main content ──────────────────────────────────────────────────────────

function AnalyticsContent() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id");

  const [allRuns, setAllRuns] = useState<StoredRun[]>([]);
  const [run, setRun] = useState<StoredRun | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    const load = async () => {
      const runs = await getAllRuns();
      setAllRuns(runs);
      let target: StoredRun | null = null;
      if (requestedId) {
        target = await getRunById(requestedId) ?? runs[0] ?? null;
      } else {
        target = runs[0] ?? null;
      }
      setRun(target);
      setSelectedId(target?.id ?? "");
    };
    load();
  }, [requestedId]);

  function handleRunChange(id: string) {
    setSelectedId(id);
    setRun(allRuns.find(r => r.id === id) ?? null);
  }

  const simulations = run?.qualResult?.simulations ?? [];
  const comparative: ComparativeSummary | null = run?.qualResult?.comparative_summary ?? null;
  const totalTurns = simulations.reduce((s, sim) => s + countTurns(sim), 0);
  const totalAttempts = simulations.reduce((s, sim) => s + sim.attempts.length, 0);
  const completed = simulations.filter(s => s.status === "completed").length;
  const maxTurns = Math.max(1, ...simulations.map(countTurns));
  const completionPct = simulations.length > 0 ? (completed / simulations.length) * 100 : 0;
  const hasData = simulations.length > 0;

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.ink, overflowX: "hidden" }}>
      <TopNav />

      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "6.5rem 2.5rem 6rem" }}>

        {/* ── Nav row ───────────────────────────────────────────── */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "2.5rem", flexWrap: "wrap", gap: "1rem" }}>
          <Link
            href="/repository"
            style={{
              display: "inline-flex", alignItems: "center", gap: "0.4rem",
              fontFamily: T.label, fontSize: "0.58rem", letterSpacing: "0.22em",
              color: T.inkFaint, textDecoration: "none", textTransform: "uppercase",
              transition: "color 0.15s",
            }}
            onMouseEnter={e => (e.currentTarget.style.color = T.inkSoft)}
            onMouseLeave={e => (e.currentTarget.style.color = T.inkFaint)}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <polyline points="8,2 4,6 8,10"/>
            </svg>
            Repository
          </Link>

          {allRuns.length > 1 && selectedId && (
            <RunSelector runs={allRuns} currentId={selectedId} onChange={handleRunChange} />
          )}
        </div>

        {/* ── Header ────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          style={{ marginBottom: "2.5rem", textAlign: "center" }}
        >
          <p style={{ fontFamily: T.label, fontSize: "0.52rem", letterSpacing: "0.44em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.6rem" }}>
            {run ? `Run ${run.id} · ${formatDate(run.timestamp)}` : "Strategy Analytics"}
          </p>
          <h1 style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "clamp(2.2rem, 5vw, 4rem)", letterSpacing: "-0.046em", color: T.ink, lineHeight: 1.0, marginBottom: "0.5rem" }}>
            Analytics
          </h1>
          {run && (
            <p style={{ fontFamily: T.body, fontSize: "0.88rem", color: T.inkSoft, lineHeight: 1.75, maxWidth: 600, marginLeft: "auto", marginRight: "auto" }}>
              {run.scenario.length > 150 ? run.scenario.slice(0, 150) + "…" : run.scenario}
            </p>
          )}
        </motion.div>

        {/* ── No data ───────────────────────────────────────────── */}
        {!hasData && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 360, gap: "1.5rem", textAlign: "center" }}
          >
            <div style={{ width: 60, height: 60, borderRadius: "50%", border: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={T.inkFaint} strokeWidth="1.5" strokeLinecap="round">
                <path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>
              </svg>
            </div>
            <div>
              <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.1rem", color: T.ink, marginBottom: "0.5rem" }}>
                No simulation data yet
              </p>
              <p style={{ fontFamily: T.body, fontSize: "0.82rem", color: T.inkSoft, marginBottom: "1.5rem" }}>
                Run a simulation from the Simulate tab to populate this dashboard.
              </p>
              <Link
                href="/simulate"
                style={{
                  background: T.ink, color: T.bg, padding: "0.75rem 2rem",
                  borderRadius: "0.5rem", fontFamily: T.headline, fontWeight: 800,
                  fontSize: "0.85rem", letterSpacing: "-0.02em", textDecoration: "none",
                  display: "inline-block", transition: "background 0.15s, transform 0.15s",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = "#2A2724"; e.currentTarget.style.transform = "translateY(-1px)"; }}
                onMouseLeave={e => { e.currentTarget.style.background = T.ink; e.currentTarget.style.transform = "translateY(0)"; }}
              >
                Start Simulation →
              </Link>
            </div>
          </motion.div>
        )}

        {/* ── Dashboard ─────────────────────────────────────────── */}
        {hasData && (
          <>
            {/* KPI row */}
            <div style={{ display: "flex", gap: "0.875rem", flexWrap: "wrap", marginBottom: "2rem" }}>
              <KpiCard label="Total Turns" value={totalTurns.toLocaleString()} delay={0} />
              <KpiCard label="Variants" value={`${completed}/${simulations.length}`} sub={`${Math.round(completionPct)}% passed`} accent={T.gold} delay={0.05} />
              <KpiCard label="Attempts" value={totalAttempts.toString()} accent={T.inkSoft} delay={0.1} />
              <KpiCard
                label="Pass Rate"
                value={`${Math.round(completionPct)}%`}
                accent={completionPct >= 75 ? T.green : completionPct >= 40 ? T.gold : T.red}
                delay={0.15}
              />
            </div>

            {/* ── Bar chart + donut ──────────────────────────────── */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              style={{
                display: "grid", gridTemplateColumns: "1fr auto", gap: "1.5rem",
                background: T.bgDim, border: `1px solid ${T.border}`,
                borderRadius: "1rem", padding: "2rem", marginBottom: "1.5rem",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <div>
                  <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.3em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.3rem" }}>
                    Variant Dialogue Breakdown
                  </p>
                  <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.1rem", color: T.ink, letterSpacing: "-0.03em" }}>
                    Turns per strategy variant
                  </p>
                </div>
                <VariantBarChart simulations={simulations} maxTurns={maxTurns} />
              </div>

              <div style={{ borderLeft: `1px solid ${T.border}`, paddingLeft: "2rem", flexShrink: 0 }}>
                <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.3em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "1rem", textAlign: "center" }}>
                  Success Rate
                </p>
                <CompletionRing pct={completionPct} completed={completed} total={simulations.length} />
              </div>
            </motion.div>

            {/* ── Variant cards ──────────────────────────────────── */}
            <div style={{ marginBottom: "1.5rem" }}>
              <div style={{ marginBottom: "1rem", display: "flex", alignItems: "center", gap: "1rem" }}>
                <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.05rem", color: T.ink, letterSpacing: "-0.03em" }}>
                  Strategy Variants
                </p>
                <div style={{ height: 1, flex: 1, background: T.border }} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "1rem" }}>
                {simulations.map((sim, i) => (
                  <VariantCard key={sim.variant_id} sim={sim} index={i} />
                ))}
              </div>
            </div>

            {/* ── Ranked strategies ──────────────────────────────── */}
            {comparative && comparative.ranked_approaches.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
                style={{ marginBottom: "1.5rem" }}
              >
                <div style={{ marginBottom: "1rem", display: "flex", alignItems: "center", gap: "1rem" }}>
                  <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.05rem", color: T.ink, letterSpacing: "-0.03em" }}>
                    Ranked Strategies
                  </p>
                  <div style={{ height: 1, flex: 1, background: T.border }} />
                  <span style={{
                    background: "rgba(140,106,58,0.1)", border: "1px solid rgba(140,106,58,0.2)",
                    borderRadius: "999px", padding: "0.18rem 0.6rem",
                    fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.22em", color: T.gold, textTransform: "uppercase",
                  }}>
                    {comparative.ranked_approaches.length} approaches
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {comparative.ranked_approaches.map((ra, i) => (
                    <RankedRow key={ra.variant_id} ra={ra} index={i} />
                  ))}
                </div>
              </motion.div>
            )}

            {/* ── Common failures + next experiment ─────────────── */}
            {comparative && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
                {comparative.common_failure_modes.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    style={{ background: T.redDim, border: "1px solid rgba(139,37,0,0.15)", borderRadius: "0.875rem", padding: "1.5rem" }}
                  >
                    <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.3em", color: T.red, textTransform: "uppercase", marginBottom: "0.875rem" }}>
                      Common Failure Modes
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                      {comparative.common_failure_modes.map((fm, i) => (
                        <div key={i} style={{ display: "flex", gap: "0.6rem", alignItems: "flex-start" }}>
                          <div style={{ width: 4, height: 4, borderRadius: "50%", background: T.red, flexShrink: 0, marginTop: "0.45rem" }} />
                          <p style={{ fontFamily: T.body, fontSize: "0.78rem", color: T.inkSoft, lineHeight: 1.65 }}>{fm}</p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {comparative.recommended_next_experiment && (
                  <motion.div
                    initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.4 }}
                    style={{ background: "rgba(140,106,58,0.08)", border: "1px solid rgba(140,106,58,0.15)", borderRadius: "0.875rem", padding: "1.5rem", display: "flex", flexDirection: "column", justifyContent: "space-between" }}
                  >
                    <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.3em", color: T.gold, textTransform: "uppercase", marginBottom: "0.875rem" }}>
                      Recommended Next Experiment
                    </p>
                    <p style={{ fontFamily: T.body, fontSize: "0.85rem", color: T.inkSoft, lineHeight: 1.8, fontStyle: "italic", flex: 1 }}>
                      &ldquo;{comparative.recommended_next_experiment}&rdquo;
                    </p>
                    <div style={{ marginTop: "1.25rem" }}>
                      <Link
                        href="/simulate"
                        style={{
                          display: "inline-flex", alignItems: "center", gap: "0.4rem",
                          background: T.ink, color: T.bg, padding: "0.55rem 1.1rem",
                          borderRadius: "0.45rem", fontFamily: T.headline, fontWeight: 800,
                          fontSize: "0.75rem", letterSpacing: "-0.02em", textDecoration: "none",
                          transition: "background 0.15s",
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = "#2A2724")}
                        onMouseLeave={e => (e.currentTarget.style.background = T.ink)}
                      >
                        Run Next →
                      </Link>
                    </div>
                  </motion.div>
                )}
              </div>
            )}

            {/* ── Synthesis summary ──────────────────────────────── */}
            {run?.qualSummary && (
              <motion.div
                initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.45 }}
                style={{ background: T.bgDim, border: `1px solid ${T.border}`, borderRadius: "0.875rem", padding: "2rem", marginBottom: "1.5rem" }}
              >
                <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.3em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.875rem" }}>
                  Synthesis Summary
                </p>
                <p style={{ fontFamily: T.body, fontSize: "0.85rem", color: T.inkSoft, lineHeight: 1.8, whiteSpace: "pre-wrap" }}>
                  {run.qualSummary}
                </p>
              </motion.div>
            )}

            {/* ── Footer ────────────────────────────────────────── */}
            <div style={{ paddingTop: "2rem", borderTop: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
              <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap" }}>
                {[
                  { text: `${simulations.length} variants` },
                  { text: `${totalTurns} turns` },
                  { text: run ? new Date(run.timestamp).toLocaleString() : "—" },
                ].map(({ text }) => (
                  <span key={text} style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.22em", color: T.inkFaint, textTransform: "uppercase" }}>
                    {text}
                  </span>
                ))}
              </div>
              <span style={{ fontFamily: T.headline, fontSize: "0.75rem", color: T.inkFaint, letterSpacing: "-0.01em" }}>
                Meridian Observatory
              </span>
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <footer style={{ borderTop: `1px solid ${T.border}`, textAlign: "center", padding: "1.5rem", fontFamily: T.label, fontSize: "0.52rem", letterSpacing: "0.32em", color: T.inkFaint, textTransform: "uppercase", background: T.bgDim }}>
        Meridian &nbsp;·&nbsp; Strategy Simulation Engine &nbsp;·&nbsp; 2026
      </footer>
    </div>
  );
}

// ── Page wrapper ──────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: "100vh", background: T.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 24, height: 24, borderRadius: "50%", border: `2px solid ${T.border}`, borderTop: `2px solid ${T.gold}`, animation: "spin 0.8s linear infinite" }} />
        </div>
      }
    >
      <AnalyticsContent />
    </Suspense>
  );
}
