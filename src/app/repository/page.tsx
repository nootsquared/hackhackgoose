"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useInView } from "framer-motion";
import TopNav from "@/components/TopNav";
import { getAllRuns, deleteRun, clearRuns, type StoredRun } from "@/lib/runStore";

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

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDate(ts: number) {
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
  if (completed === variants) return { label: "All Passed", color: T.green, bg: T.greenDim };
  if (completed > 0) return { label: "Mixed", color: T.gold, bg: "rgba(140,106,58,0.1)" };
  return { label: "Failed", color: T.red, bg: T.redDim };
}

// ── Mini bar chart ────────────────────────────────────────────────────────

function MiniBarChart({ run }: { run: StoredRun }) {
  const sims = run.qualResult?.simulations ?? [];
  if (sims.length === 0) {
    return (
      <div style={{ height: 52, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontFamily: T.label, fontSize: "0.58rem", letterSpacing: "0.22em", color: T.inkFaint, textTransform: "uppercase" }}>
          No variant data
        </span>
      </div>
    );
  }
  const maxTurns = Math.max(1, ...sims.map(s => s.attempts.reduce((a, att) => a + att.turns.length, 0)));
  const ACCENT = [T.gold, T.green, T.red, T.inkSoft, T.goldLight];

  return (
    <div style={{ height: 52, display: "flex", alignItems: "flex-end", gap: "0.3rem", padding: "0 0.2rem" }}>
      {sims.map((sim, i) => {
        const turns = sim.attempts.reduce((a, att) => a + att.turns.length, 0);
        const pct = Math.max(0.06, turns / maxTurns);
        return (
          <div
            key={sim.variant_id}
            title={`${sim.title}: ${turns} turns`}
            style={{
              flex: 1,
              height: `${Math.round(pct * 100)}%`,
              minHeight: 4,
              background: sim.status === "completed" ? ACCENT[i % ACCENT.length] : T.inkFaint,
              borderRadius: "2px 2px 0 0",
              opacity: sim.status === "completed" ? 0.75 : 0.3,
            }}
          />
        );
      })}
    </div>
  );
}

// ── Run card ──────────────────────────────────────────────────────────────

function RunCard({ run, onDelete, index }: { run: StoredRun; onDelete: (id: string) => void; index: number }) {
  const [hovered, setHovered] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.15 });
  const stats = getRunStats(run);
  const status = getStatusInfo(run);
  const topRanked = run.qualResult?.comparative_summary?.ranked_approaches?.[0];

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 24 }}
      animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
      transition={{ duration: 0.6, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setConfirmDelete(false); }}
      style={{
        position: "relative",
        background: hovered ? T.bgDim : T.bg,
        border: `1px solid ${hovered ? T.borderMid : T.border}`,
        borderRadius: "1rem",
        overflow: "hidden",
        transition: "background 0.2s, border-color 0.2s, transform 0.22s, box-shadow 0.22s",
        transform: hovered ? "translateY(-3px)" : "translateY(0)",
        boxShadow: hovered
          ? "0 12px 36px rgba(13,11,8,0.12), 0 2px 8px rgba(13,11,8,0.06)"
          : "0 1px 4px rgba(13,11,8,0.06)",
        cursor: "pointer",
      }}
    >
      {/* Top accent line on hover */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: 2,
        background: hovered ? `linear-gradient(90deg, transparent, ${T.gold}, transparent)` : "transparent",
        transition: "background 0.3s",
      }} />

      {/* Delete control */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.14 }}
            style={{ position: "absolute", top: "0.75rem", right: "0.75rem", zIndex: 10, display: "flex", gap: "0.3rem" }}
          >
            {confirmDelete ? (
              <>
                <button
                  onClick={e => { e.preventDefault(); e.stopPropagation(); onDelete(run.id); }}
                  style={{
                    background: T.redDim, border: `1px solid ${T.red}55`, borderRadius: "0.4rem",
                    color: T.red, fontFamily: T.label, fontSize: "0.58rem", letterSpacing: "0.12em",
                    padding: "0.25rem 0.55rem", cursor: "pointer", textTransform: "uppercase",
                  }}
                >
                  Confirm
                </button>
                <button
                  onClick={e => { e.preventDefault(); e.stopPropagation(); setConfirmDelete(false); }}
                  style={{
                    background: T.bgDim, border: `1px solid ${T.border}`, borderRadius: "0.4rem",
                    color: T.inkSoft, fontFamily: T.label, fontSize: "0.58rem", letterSpacing: "0.12em",
                    padding: "0.25rem 0.55rem", cursor: "pointer", textTransform: "uppercase",
                  }}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={e => { e.preventDefault(); e.stopPropagation(); setConfirmDelete(true); }}
                style={{
                  background: T.bgDim, border: `1px solid ${T.border}`, borderRadius: "0.4rem",
                  color: T.inkFaint, fontFamily: T.label, fontSize: "0.68rem",
                  padding: "0.2rem 0.45rem", cursor: "pointer", lineHeight: 1,
                  transition: "color 0.15s, border-color 0.15s",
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

      <Link href={`/analytics?id=${run.id}`} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
        <div style={{ padding: "1.25rem 1.25rem 0" }}>
          {/* Top row */}
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "0.6rem", gap: "0.5rem" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontFamily: T.label, fontSize: "0.52rem", letterSpacing: "0.3em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.3rem" }}>
                {formatDate(run.timestamp)} · {formatTime(run.timestamp)}
              </p>
              <h3 style={{
                fontFamily: T.headline, fontWeight: 800, fontSize: "0.95rem",
                color: T.ink, letterSpacing: "-0.025em", lineHeight: 1.25,
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>
                {run.scenario.length > 0 ? run.scenario.slice(0, 52) + (run.scenario.length > 52 ? "…" : "") : "Untitled Run"}
              </h3>
            </div>
            <div style={{
              flexShrink: 0,
              background: status.bg,
              border: `1px solid ${status.color}44`,
              borderRadius: "999px",
              padding: "0.18rem 0.6rem",
              fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.22em",
              color: status.color, textTransform: "uppercase", fontWeight: 700,
            }}>
              {status.label}
            </div>
          </div>

          {/* Scenario snippet */}
          {run.scenario && (
            <p style={{
              fontFamily: T.body, fontSize: "0.75rem", color: T.inkSoft, lineHeight: 1.65,
              marginBottom: "0.875rem",
              display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
            }}>
              {run.scenario}
            </p>
          )}

          {/* Top strategy */}
          {topRanked && (
            <div style={{
              background: "rgba(140,106,58,0.07)", border: `1px solid rgba(140,106,58,0.18)`,
              borderRadius: "0.5rem", padding: "0.45rem 0.7rem", marginBottom: "0.875rem",
              display: "flex", alignItems: "center", gap: "0.5rem",
            }}>
              <span style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "0.65rem", color: T.gold }}>
                #{topRanked.rank}
              </span>
              <span style={{ fontFamily: T.body, fontSize: "0.7rem", color: T.inkSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {topRanked.title}
              </span>
            </div>
          )}
        </div>

        {/* Mini chart */}
        <div style={{ padding: "0 1.25rem", borderBottom: `1px solid ${T.border}` }}>
          <MiniBarChart run={run} />
        </div>

        {/* Footer stats */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr" }}>
          {[
            { label: "Variants", value: stats.variants > 0 ? `${stats.completed}/${stats.variants}` : "—" },
            { label: "Turns", value: stats.totalTurns > 0 ? stats.totalTurns.toLocaleString() : "—" },
            { label: "Run ID", value: run.id },
          ].map(({ label, value }, i) => (
            <div key={label} style={{
              padding: "0.65rem 0.85rem", textAlign: "center",
              borderRight: i < 2 ? `1px solid ${T.border}` : "none",
            }}>
              <p style={{ fontFamily: T.label, fontSize: "0.46rem", letterSpacing: "0.2em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.18rem" }}>
                {label}
              </p>
              <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "0.8rem", color: T.ink, letterSpacing: "-0.02em" }}>
                {value}
              </p>
            </div>
          ))}
        </div>
      </Link>
    </motion.div>
  );
}

// ── Stat pill ─────────────────────────────────────────────────────────────

function StatPill({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div style={{
      display: "flex", flexDirection: "column", gap: "0.2rem",
      padding: "1rem 1.75rem",
      background: T.bgDim, border: `1px solid ${T.border}`, borderRadius: "0.75rem",
    }}>
      <p style={{ fontFamily: T.label, fontSize: "0.5rem", letterSpacing: "0.28em", color: T.inkFaint, textTransform: "uppercase" }}>
        {label}
      </p>
      <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.55rem", letterSpacing: "-0.04em", color: accent ?? T.ink, lineHeight: 1 }}>
        {value}
      </p>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────

export default function RepositoryPage() {
  const [runs, setRuns] = useState<StoredRun[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const headerInView = useInView(headerRef, { once: true });

  useEffect(() => {
    getAllRuns().then(runs => setRuns(runs));
  }, []);

  const totalRuns = runs.length;
  const totalVariants = runs.reduce((s, r) => s + (r.qualResult?.simulations?.length ?? 0), 0);
  const totalTurns = runs.reduce((s, r) => s + (r.qualResult?.simulations?.reduce((vs, sim) => vs + sim.attempts.reduce((as, a) => as + a.turns.length, 0), 0) ?? 0), 0);
  const completedVariants = runs.reduce((s, r) => s + (r.qualResult?.simulations?.filter(s => s.status === "completed").length ?? 0), 0);
  const passRate = totalVariants > 0 ? Math.round((completedVariants / totalVariants) * 100) : 0;

  async function handleDelete(id: string) {
    await deleteRun(id);
    getAllRuns().then(runs => setRuns(runs));
  }
  async function handleClearAll() {
    await clearRuns();
    setRuns([]);
    setConfirmClear(false);
  }

  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.ink, overflowX: "hidden" }}>
      <TopNav />

      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "6.5rem 2.5rem 6rem" }}>

        {/* ── Header ──────────────────────────────────────────────── */}
        <div ref={headerRef}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={headerInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            style={{ textAlign: "center" }}
          >
            <p style={{ fontFamily: T.label, fontSize: "0.55rem", letterSpacing: "0.44em", color: T.inkFaint, textTransform: "uppercase", marginBottom: "0.75rem" }}>
              Simulation Archive
            </p>
            <h1 style={{
              fontFamily: T.headline, fontWeight: 800,
              fontSize: "clamp(2.2rem, 5vw, 4rem)",
              letterSpacing: "-0.046em", color: T.ink, lineHeight: 1.0, marginBottom: "0.5rem",
            }}>
              Repository
            </h1>
            <p style={{ fontFamily: T.body, fontSize: "0.9rem", color: T.inkSoft, lineHeight: 1.7, maxWidth: 500, marginLeft: "auto", marginRight: "auto" }}>
              Every completed simulation is archived here — full dialogue, variant breakdowns, and ranked strategies.
            </p>
          </motion.div>

          {/* Stats row */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={headerInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "2rem", marginBottom: "2.5rem", justifyContent: "center" }}
          >
            <StatPill label="Simulations" value={totalRuns > 0 ? totalRuns.toString() : "—"} />
            <StatPill label="Variants Run" value={totalVariants > 0 ? totalVariants.toString() : "—"} accent={T.gold} />
            <StatPill label="Dialogue Turns" value={totalTurns > 0 ? totalTurns.toLocaleString() : "—"} accent={T.inkSoft} />
            <StatPill
              label="Pass Rate"
              value={totalVariants > 0 ? `${passRate}%` : "—"}
              accent={passRate > 60 ? T.green : passRate > 30 ? T.gold : totalVariants > 0 ? T.red : T.ink}
            />
          </motion.div>

          {/* Divider + controls */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            marginBottom: "1.5rem", paddingBottom: "1rem", borderBottom: `1px solid ${T.border}`,
          }}>
            <p style={{ fontFamily: T.label, fontSize: "0.52rem", letterSpacing: "0.3em", color: T.inkFaint, textTransform: "uppercase" }}>
              {runs.length} {runs.length === 1 ? "run" : "runs"} archived
            </p>
            {runs.length > 0 && (
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                {confirmClear ? (
                  <>
                    <button
                      onClick={handleClearAll}
                      style={{ background: T.redDim, border: `1px solid ${T.red}44`, borderRadius: "0.4rem", color: T.red, fontFamily: T.label, fontSize: "0.56rem", letterSpacing: "0.16em", padding: "0.3rem 0.7rem", cursor: "pointer", textTransform: "uppercase" }}
                    >
                      Delete All
                    </button>
                    <button
                      onClick={() => setConfirmClear(false)}
                      style={{ background: "transparent", border: `1px solid ${T.border}`, borderRadius: "0.4rem", color: T.inkSoft, fontFamily: T.label, fontSize: "0.56rem", letterSpacing: "0.16em", padding: "0.3rem 0.7rem", cursor: "pointer", textTransform: "uppercase" }}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setConfirmClear(true)}
                    style={{ background: "transparent", border: `1px solid ${T.border}`, borderRadius: "0.4rem", color: T.inkFaint, fontFamily: T.label, fontSize: "0.56rem", letterSpacing: "0.16em", padding: "0.3rem 0.7rem", cursor: "pointer", textTransform: "uppercase", transition: "color 0.15s, border-color 0.15s" }}
                    onMouseEnter={e => { e.currentTarget.style.color = T.red; e.currentTarget.style.borderColor = T.red + "55"; }}
                    onMouseLeave={e => { e.currentTarget.style.color = T.inkFaint; e.currentTarget.style.borderColor = T.border; }}
                  >
                    Clear All
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Grid ────────────────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          {runs.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 320, gap: "1.5rem", textAlign: "center" }}
            >
              <div style={{ width: 60, height: 60, borderRadius: "50%", border: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={T.inkFaint} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
                </svg>
              </div>
              <div>
                <p style={{ fontFamily: T.headline, fontWeight: 800, fontSize: "1.1rem", color: T.ink, marginBottom: "0.5rem" }}>
                  No simulations yet
                </p>
                <p style={{ fontFamily: T.body, fontSize: "0.82rem", color: T.inkSoft, marginBottom: "1.5rem" }}>
                  Run a simulation to populate the archive.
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
          ) : (
            <motion.div
              key="grid"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "1.25rem" }}
            >
              {runs.map((run, i) => (
                <RunCard key={run.id} run={run} onDelete={handleDelete} index={i} />
              ))}

              {/* New simulation CTA */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: runs.length * 0.05, ease: [0.16, 1, 0.3, 1] }}
              >
                <Link href="/simulate" style={{ textDecoration: "none", display: "block", height: "100%" }}>
                  <div
                    style={{
                      height: "100%", minHeight: 200,
                      border: `1px dashed ${T.border}`, borderRadius: "1rem",
                      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                      gap: "0.75rem", cursor: "pointer",
                      transition: "border-color 0.2s, background 0.2s",
                    }}
                    onMouseEnter={e => {
                      const d = e.currentTarget as HTMLDivElement;
                      d.style.borderColor = T.gold + "66"; d.style.background = "rgba(140,106,58,0.04)";
                    }}
                    onMouseLeave={e => {
                      const d = e.currentTarget as HTMLDivElement;
                      d.style.borderColor = T.border; d.style.background = "transparent";
                    }}
                  >
                    <div style={{ width: 36, height: 36, borderRadius: "50%", border: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={T.inkFaint} strokeWidth="1.8" strokeLinecap="round">
                        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                    </div>
                    <div style={{ textAlign: "center" }}>
                      <p style={{ fontFamily: T.headline, fontWeight: 700, fontSize: "0.85rem", color: T.inkSoft, marginBottom: "0.2rem" }}>
                        New Simulation
                      </p>
                      <p style={{ fontFamily: T.label, fontSize: "0.52rem", letterSpacing: "0.2em", color: T.inkFaint, textTransform: "uppercase" }}>
                        Run to archive
                      </p>
                    </div>
                  </div>
                </Link>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer */}
        <div style={{ marginTop: "4rem", paddingTop: "1.5rem", borderTop: `1px solid ${T.border}`, textAlign: "center", fontFamily: T.label, fontSize: "0.52rem", letterSpacing: "0.32em", color: T.inkFaint, textTransform: "uppercase" }}>
          Meridian &nbsp;·&nbsp; Strategy Simulation Engine &nbsp;·&nbsp; 2026
        </div>
      </div>
    </div>
  );
}
