"use client";

import { useEffect, useState, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence, useInView } from "framer-motion";
import TopNav from "@/components/TopNav";
import {
  getAllRuns,
  deleteRun,
  clearRuns,
  saveRun,
  type StoredRun,
  type VariantRunResult,
  type ComparativeSummary,
} from "@/lib/runStore";
import { SEED_RUNS } from "@/lib/seedData";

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

function formatDateShort(ts: number) {
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" });
}

function getRunStats(run: StoredRun) {
  const sims = run.qualResult?.simulations ?? [];
  const totalTurns = sims.reduce((s, sim) => s + sim.attempts.reduce((a, att) => a + att.turns.length, 0), 0);
  const completed = sims.filter(s => s.status === "completed").length;
  const failed = sims.filter(s => s.status === "failed").length;
  return { variants: sims.length, totalTurns, completed, failed };
}

function getStatusInfo(run: StoredRun): { label: string; color: string; bg: string } {
  const { variants, completed } = getRunStats(run);
  if (!run.qualResult) return { label: "Partial", color: T.gold, bg: "rgba(140,106,58,0.1)" };
  if (variants === 0) return { label: "Empty", color: T.inkFaint, bg: T.bgDim };
  if (completed === variants) return { label: "Passed", color: T.green, bg: T.greenDim };
  if (completed > 0) return { label: "Mixed", color: T.gold, bg: "rgba(140,106,58,0.1)" };
  return { label: "Failed", color: T.red, bg: T.redDim };
}

// ── Sidebar run item ───────────────────────────────────────────────────────

function SidebarRunItem({
  run,
  isSelected,
  onSelect,
  onDelete,
}: {
  run: StoredRun;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const stats = getRunStats(run);
  const status = getStatusInfo(run);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setConfirmDelete(false); }}
      onClick={onSelect}
      style={{
        position: "relative",
        padding: "0.875rem 1rem",
        borderRadius: "0.75rem",
        cursor: "pointer",
        background: isSelected
          ? T.bgDeep
          : hovered ? T.bgDim : "transparent",
        border: `1px solid ${isSelected ? T.borderMid : "transparent"}`,
        transition: "background 0.15s, border-color 0.15s",
        marginBottom: "0.25rem",
      }}
    >
      {/* Left accent bar when selected */}
      {isSelected && (
        <div style={{
          position: "absolute", left: 0, top: "20%", bottom: "20%",
          width: 2, borderRadius: 99, background: T.gold,
        }} />
      )}

      {/* Delete button */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            style={{ position: "absolute", top: "0.5rem", right: "0.5rem", zIndex: 10, display: "flex", gap: "0.25rem" }}
          >
            {confirmDelete ? (
              <>
                <button
                  onClick={e => { e.stopPropagation(); onDelete(run.id); }}
                  style={{
                    background: T.redDim, border: `1px solid ${T.red}55`, borderRadius: "0.3rem",
                    color: T.red, fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.12em",
                    padding: "0.2rem 0.4rem", cursor: "pointer", textTransform: "uppercase",
                  }}
                >
                  Delete
                </button>
                <button
                  onClick={e => { e.stopPropagation(); setConfirmDelete(false); }}
                  style={{
                    background: "transparent", border: `1px solid ${T.border}`, borderRadius: "0.3rem",
                    color: T.inkFaint, fontFamily: T.label, fontSize: "0.48rem", letterSpacing: "0.1em",
                    padding: "0.2rem 0.4rem", cursor: "pointer", textTransform: "uppercase",
                  }}
                >
                  ✕
                </button>
              </>
            ) : (
              <button
                onClick={e => { e.stopPropagation(); setConfirmDelete(true); }}
                style={{
                  background: "transparent", border: `1px solid ${T.border}`, borderRadius: "0.3rem",
                  color: T.inkFaint, fontFamily: T.label, fontSize: "0.65rem",
                  padding: "0.15rem 0.35rem", cursor: "pointer", lineHeight: 1,
                  transition: "color 0.12s, border-color 0.12s",
                }}
                onMouseEnter={e => { e.currentTarget.style.color = T.red; e.currentTarget.style.borderColor = T.red + "55"; }}
                onMouseLeave={e => { e.currentTarget.style.color = T.inkFaint; e.currentTarget.style.borderColor = T.border; }}
                title="Delete run"
              >
                ×
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div style={{ paddingRight: hovered ? "2.5rem" : 0, transition: "padding-right 0.12s" }}>
        {/* Timestamp + status */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.3rem" }}>
          <span style={{ fontFamily: T.label, fontSize: "0.46rem", letterSpacing: "0.2em", color: T.inkFaint, textTransform: "uppercase" }}>
            {formatDateShort(run.timestamp)} · {formatTime(run.timestamp)}
          </span>
          <span style={{
            background: status.bg, border: `1px solid ${status.color}44`, borderRadius: "999px",
            padding: "0.1rem 0.4rem", fontFamily: T.label, fontSize: "0.44rem",
            letterSpacing: "0.18em", color: status.color, textTransform: "uppercase", fontWeight: 700, flexShrink: 0,
          }}>
            {status.label}
          </span>
        </div>

        {/* Scenario */}
        <p style={{
          fontFamily: T.headline, fontWeight: 700, fontSize: "0.8rem",
          color: isSelected ? T.ink : T.inkSoft,
          letterSpacing: "-0.02em", lineHeight: 1.3,
          overflow: "hidden", textOverflow: "ellipsis",
          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
          marginBottom: "0.4rem",
        }}>
          {run.scenario || "Untitled Run"}
        </p>

        {/* Mini stats */}
        <div style={{ display: "flex", gap: "0.75rem" }}>
          {[
            { label: stats.variants > 0 ? `${stats.completed}/${stats.variants}` : "—", sub: "variants" },
            { label: stats.totalTurns > 0 ? stats.totalTurns.toString() : "—", sub: "turns" },
          ].map(({ label, sub }) => (
            <div key={sub}>
              <span style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "0.72rem", color: T.ink, letterSpacing: "-0.03em" }}>
                {label}
              </span>
              <span style={{ fontFamily: T.label, fontSize: "0.44rem", letterSpacing: "0.16em", color: T.inkFaint, textTransform: "uppercase", marginLeft: "0.25rem" }}>
                {sub}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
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
        flex: 1, minWidth: 120,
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

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem" }}>
        {[{ label: "Turns", value: turns }, { label: "Attempts", value: sim.attempts.length }, { label: "Passed", value: passed }].map(({ label, value }) => (
          <div key={label} style={{ background: T.bgDim, borderRadius: "0.5rem", padding: "0.65rem", textAlign: "center" }}>
            <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.25rem", color: T.ink, letterSpacing: "-0.04em", lineHeight: 1 }}>{value}</p>
            <p style={{ fontFamily: T.label, fontSize: "0.46rem", letterSpacing: "0.2em", color: T.inkFaint, textTransform: "uppercase", marginTop: "0.2rem" }}>{label}</p>
          </div>
        ))}
      </div>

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

// ── Detail panel (right side) ─────────────────────────────────────────────

function DetailPanel({ run }: { run: StoredRun | null }) {
  const simulations = run?.qualResult?.simulations ?? [];
  const comparative: ComparativeSummary | null = run?.qualResult?.comparative_summary ?? null;
  const totalTurns = simulations.reduce((s, sim) => s + countTurns(sim), 0);
  const totalAttempts = simulations.reduce((s, sim) => s + sim.attempts.length, 0);
  const completed = simulations.filter(s => s.status === "completed").length;
  const maxTurns = Math.max(1, ...simulations.map(countTurns));
  const completionPct = simulations.length > 0 ? (completed / simulations.length) * 100 : 0;
  const hasData = simulations.length > 0;

  if (!run) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", minHeight: 400, gap: "1.5rem", textAlign: "center" }}>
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
            Run a simulation to start building your archive.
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
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={run.id}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Header */}
        <div style={{ marginBottom: "2rem" }}>
          <p style={{ fontFamily: T.label, fontSize: "0.52rem", letterSpacing: "0.44em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.5rem" }}>
            {`Run ${run.id} · ${formatDate(run.timestamp)}`}
          </p>
          <h2 style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "clamp(1.4rem, 3vw, 2.25rem)", letterSpacing: "-0.04em", color: T.ink, lineHeight: 1.1, marginBottom: "0.75rem" }}>
            {run.scenario.length > 100 ? run.scenario.slice(0, 100) + "…" : run.scenario}
          </h2>
          {run.scenario.length > 100 && (
            <p style={{ fontFamily: T.body, fontSize: "0.82rem", color: T.inkSoft, lineHeight: 1.75 }}>
              {run.scenario}
            </p>
          )}
        </div>

        {!hasData && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "1.25rem", background: "rgba(140,106,58,0.08)", border: "1px solid rgba(140,106,58,0.18)", borderRadius: "0.75rem" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth="1.8" strokeLinecap="round">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <p style={{ fontFamily: T.body, fontSize: "0.8rem", color: T.inkSoft }}>
              This run has no variant data — it may have been interrupted.
            </p>
          </div>
        )}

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

            {/* Bar chart + donut */}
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

            {/* Variant cards */}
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

            {/* Ranked strategies */}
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

            {/* Common failures + next experiment */}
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

            {/* Synthesis summary */}
            {run.qualSummary && (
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

            {/* Footer */}
            <div style={{ paddingTop: "2rem", borderTop: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
              <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap" }}>
                {[
                  { text: `${simulations.length} variants` },
                  { text: `${totalTurns} turns` },
                  { text: new Date(run.timestamp).toLocaleString() },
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
      </motion.div>
    </AnimatePresence>
  );
}

// ── Main content ──────────────────────────────────────────────────────────

function AnalyticsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedId = searchParams.get("id");

  const [allRuns, setAllRuns] = useState<StoredRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<StoredRun | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);

  const loadRuns = useCallback(async () => {
    const runs = await getAllRuns();
    setAllRuns(runs);
    const targetId = requestedId ?? runs[0]?.id ?? null;
    const target = runs.find(r => r.id === targetId) ?? runs[0] ?? null;
    setSelectedRun(target);
  }, [requestedId]);

  useEffect(() => { loadRuns(); }, [loadRuns]);

  function handleSelect(run: StoredRun) {
    setSelectedRun(run);
    router.replace(`/analytics?id=${run.id}`, { scroll: false });
    detailRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(id: string) {
    await deleteRun(id);
    const runs = await getAllRuns();
    setAllRuns(runs);
    if (selectedRun?.id === id) {
      const next = runs[0] ?? null;
      setSelectedRun(next);
      if (next) router.replace(`/analytics?id=${next.id}`, { scroll: false });
      else router.replace("/analytics", { scroll: false });
    }
  }

  async function handleClearAll() {
    await clearRuns();
    setAllRuns([]);
    setSelectedRun(null);
    setConfirmClear(false);
    router.replace("/analytics", { scroll: false });
  }

  async function handleLoadDemo() {
    setSeedingDemo(true);
    for (const run of SEED_RUNS) {
      await saveRun(run);
    }
    await loadRuns();
    setSeedingDemo(false);
  }

  // Aggregate sidebar stats
  const totalRuns = allRuns.length;
  const totalVariants = allRuns.reduce((s, r) => s + (r.qualResult?.simulations?.length ?? 0), 0);
  const completedVariants = allRuns.reduce((s, r) => s + (r.qualResult?.simulations?.filter(s => s.status === "completed").length ?? 0), 0);
  const passRate = totalVariants > 0 ? Math.round((completedVariants / totalVariants) * 100) : null;

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.ink }}>
      <TopNav />

      <div style={{
        display: "grid",
        gridTemplateColumns: "320px 1fr",
        height: "100vh",
        paddingTop: "4rem",
      }}>
        {/* ── Left sidebar ─────────────────────────────────────── */}
        <div style={{
          borderRight: `1px solid ${T.border}`,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}>
          {/* Sidebar header */}
          <div style={{
            padding: "1.5rem 1.25rem 1rem",
            borderBottom: `1px solid ${T.border}`,
            flexShrink: 0,
          }}>
            <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.38em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.4rem" }}>
              Simulation Archive
            </p>
            <h1 style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.04em", color: T.ink, lineHeight: 1, marginBottom: "1rem" }}>
              Analytics
            </h1>

            {/* Aggregate stats */}
            {totalRuns > 0 && (
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
                {[
                  { value: totalRuns.toString(), label: "runs" },
                  { value: totalVariants.toString(), label: "variants" },
                  { value: passRate !== null ? `${passRate}%` : "—", label: "pass rate", accent: passRate !== null ? (passRate > 60 ? T.green : passRate > 30 ? T.gold : T.red) : undefined },
                ].map(({ value, label, accent }) => (
                  <div key={label} style={{ background: T.bgDim, border: `1px solid ${T.border}`, borderRadius: "0.5rem", padding: "0.4rem 0.65rem" }}>
                    <span style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "0.9rem", color: accent ?? T.ink, letterSpacing: "-0.03em" }}>
                      {value}
                    </span>
                    <span style={{ fontFamily: T.label, fontSize: "0.44rem", letterSpacing: "0.16em", color: T.inkFaint, textTransform: "uppercase", marginLeft: "0.3rem" }}>
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* New simulation link */}
            <Link
              href="/simulate"
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem",
                width: "100%", padding: "0.55rem", borderRadius: "0.6rem",
                background: T.ink, color: T.bg,
                fontFamily: T.headline, fontWeight: 700, fontSize: "0.75rem", letterSpacing: "-0.01em",
                textDecoration: "none", transition: "background 0.15s",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "#2A2724")}
              onMouseLeave={e => (e.currentTarget.style.background = T.ink)}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              New Simulation
            </Link>
          </div>

          {/* Run list */}
          <div style={{ flex: 1, overflowY: "auto", padding: "0.75rem 0.875rem" }}>
            {allRuns.length === 0 ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: "1rem", textAlign: "center", padding: "2rem 0" }}>
                <div style={{ width: 40, height: 40, borderRadius: "50%", border: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={T.inkFaint} strokeWidth="1.5" strokeLinecap="round">
                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
                  </svg>
                </div>
                <p style={{ fontFamily: T.body, fontSize: "0.76rem", color: T.inkFaint, lineHeight: 1.6 }}>
                  No simulations yet.<br />Run one to start.
                </p>
                <button
                  onClick={handleLoadDemo}
                  disabled={seedingDemo}
                  style={{
                    background: "transparent",
                    border: `1px solid ${T.borderMid}`,
                    borderRadius: "0.55rem",
                    color: seedingDemo ? T.inkFaint : T.inkSoft,
                    fontFamily: T.label,
                    fontSize: "0.5rem",
                    letterSpacing: "0.2em",
                    padding: "0.5rem 0.9rem",
                    cursor: seedingDemo ? "default" : "pointer",
                    textTransform: "uppercase",
                    transition: "color 0.15s, border-color 0.15s",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                  onMouseEnter={e => { if (!seedingDemo) { e.currentTarget.style.color = T.gold; e.currentTarget.style.borderColor = T.gold + "66"; } }}
                  onMouseLeave={e => { e.currentTarget.style.color = T.inkSoft; e.currentTarget.style.borderColor = T.borderMid; }}
                >
                  {seedingDemo ? (
                    <>
                      <div style={{ width: 8, height: 8, borderRadius: "50%", border: `1.5px solid ${T.inkFaint}`, borderTopColor: T.gold, animation: "spin 0.7s linear infinite" }} />
                      Loading runs…
                    </>
                  ) : (
                    <>
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
                      </svg>
                      Load recent runs
                    </>
                  )}
                </button>
              </div>
            ) : (
              <AnimatePresence>
                {allRuns.map((run, i) => (
                  <motion.div
                    key={run.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.3, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <SidebarRunItem
                      run={run}
                      isSelected={selectedRun?.id === run.id}
                      onSelect={() => handleSelect(run)}
                      onDelete={handleDelete}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>

          {/* Sidebar footer */}
          {allRuns.length > 0 && (
            <div style={{ padding: "0.875rem 1.25rem", borderTop: `1px solid ${T.border}`, flexShrink: 0 }}>
              {confirmClear ? (
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button
                    onClick={handleClearAll}
                    style={{
                      flex: 1, background: T.redDim, border: `1px solid ${T.red}44`, borderRadius: "0.45rem",
                      color: T.red, fontFamily: T.label, fontSize: "0.54rem", letterSpacing: "0.14em",
                      padding: "0.4rem", cursor: "pointer", textTransform: "uppercase",
                    }}
                  >
                    Delete All
                  </button>
                  <button
                    onClick={() => setConfirmClear(false)}
                    style={{
                      flex: 1, background: "transparent", border: `1px solid ${T.border}`, borderRadius: "0.45rem",
                      color: T.inkSoft, fontFamily: T.label, fontSize: "0.54rem", letterSpacing: "0.14em",
                      padding: "0.4rem", cursor: "pointer", textTransform: "uppercase",
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmClear(true)}
                  style={{
                    width: "100%", background: "transparent", border: `1px solid ${T.border}`, borderRadius: "0.45rem",
                    color: T.inkFaint, fontFamily: T.label, fontSize: "0.54rem", letterSpacing: "0.18em",
                    padding: "0.45rem", cursor: "pointer", textTransform: "uppercase",
                    transition: "color 0.15s, border-color 0.15s",
                  }}
                  onMouseEnter={e => { e.currentTarget.style.color = T.red; e.currentTarget.style.borderColor = T.red + "55"; }}
                  onMouseLeave={e => { e.currentTarget.style.color = T.inkFaint; e.currentTarget.style.borderColor = T.border; }}
                >
                  Clear All
                </button>
              )}
            </div>
          )}
        </div>

        {/* ── Right detail panel ────────────────────────────── */}
        <div
          ref={detailRef}
          style={{ overflowY: "auto", padding: "2.5rem 3rem 4rem" }}
        >
          <DetailPanel run={selectedRun} />
        </div>
      </div>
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
