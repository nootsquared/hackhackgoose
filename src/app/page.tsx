"use client";

import { useState, useEffect } from "react";
import {
  MOCK_RUN_RESULT,
  MOCK_STATUS_FEED,
  BRANCH_PLANS,
  SNAPSHOTS,
  EVALS,
} from "@/lib/mockData";

const PRESETS = [
  "Top-rated bakery in Austin in 6 months",
  "Grow a SaaS to $10k MRR in 90 days",
  "Most visited coffee shop in Brooklyn",
];

const ACTION_COLORS: Record<string, string> = {
  marketing_push: "#3B82F6",
  event: "#8B5CF6",
  loyalty_program: "#10B981",
  menu_change: "#F97316",
  staff_training: "#14B8A6",
  partnership: "#EC4899",
  pricing_shift: "#EAB308",
  hours_change: "#6366F1",
};

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="32" height="32" viewBox="0 0 36 36" fill="none">
        <path
          d="M5 29 A17 17 0 0 1 31 29"
          stroke="#378ADD"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="18" cy="11" r="4.5" fill="#EF9F27" />
      </svg>
      <span
        className="text-xl font-semibold tracking-tight"
        style={{ color: "#B5D4F4" }}
      >
        Meridian
      </span>
    </div>
  );
}

// SVG chart helpers
const W = 560,
  H = 240,
  PL = 40,
  PR = 20,
  PT = 12,
  PB = 30;
const ry = (r: number) => PT + (H - PT - PB) - ((r - 1) / 4) * (H - PT - PB);
const tx = (t: number) => PL + ((t - 1) / 23) * (W - PL - PR);

export default function Home() {
  const [state, setState] = useState<"idle" | "running" | "complete">("idle");
  const [goal, setGoal] = useState("");
  const [shown, setShown] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (state !== "running") return;
    setShown(0);
    const id = setInterval(() => {
      setShown((prev) => {
        if (prev + 1 >= MOCK_STATUS_FEED.length) {
          clearInterval(id);
          setTimeout(() => setState("complete"), 800);
          return MOCK_STATUS_FEED.length;
        }
        return prev + 1;
      });
    }, 600);
    return () => clearInterval(id);
  }, [state]);

  const bg = { background: "#042C53" };

  // ── IDLE ──────────────────────────────────────────────────────────────────
  if (state === "idle")
    return (
      <div className="min-h-screen flex flex-col" style={bg}>
        <div className="p-8">
          <Logo />
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6 -mt-10">
          <p
            className="text-xs font-mono tracking-[0.2em] uppercase"
            style={{ color: "#B5D4F4", opacity: 0.45 }}
          >
            Simulation Engine
          </p>
          <h1
            className="text-4xl font-semibold text-center max-w-lg leading-snug"
            style={{ color: "#E6F1FB" }}
          >
            What outcome do you want to achieve?
          </h1>
          <textarea
            rows={3}
            className="w-full max-w-2xl rounded-2xl px-5 py-4 text-lg resize-none focus:outline-none"
            placeholder="Describe your desired outcome..."
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            style={{
              background: "rgba(55,138,221,0.07)",
              border: "1.5px solid rgba(181,212,244,0.22)",
              color: "#E6F1FB",
            }}
          />
          <div className="flex flex-wrap gap-2 justify-center max-w-2xl">
            {PRESETS.map((p) => (
              <button
                key={p}
                onClick={() => setGoal(p)}
                className="px-4 py-2 rounded-full text-sm transition-all"
                style={{
                  background:
                    goal === p
                      ? "rgba(55,138,221,0.22)"
                      : "rgba(55,138,221,0.07)",
                  border: `1px solid ${goal === p ? "#378ADD" : "rgba(181,212,244,0.18)"}`,
                  color: goal === p ? "#E6F1FB" : "#B5D4F4",
                }}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            onClick={() => setState("running")}
            className="px-10 py-3 rounded-full font-semibold text-base"
            style={{ background: "#EF9F27", color: "#042C53" }}
          >
            Run Simulation →
          </button>
        </div>
      </div>
    );

  // ── RUNNING ───────────────────────────────────────────────────────────────
  if (state === "running")
    return (
      <div className="min-h-screen flex flex-col" style={bg}>
        <div className="p-8">
          <Logo />
        </div>
        <div className="flex-1 flex items-center justify-center px-6 pb-16">
          <div
            className="w-full max-w-2xl rounded-2xl px-8 py-7 font-mono text-sm"
            style={{
              background: "rgba(0,0,0,0.38)",
              border: "1px solid rgba(181,212,244,0.12)",
            }}
          >
            {MOCK_STATUS_FEED.slice(0, shown).map((line, i) => (
              <div
                key={i}
                className="leading-7"
                style={{
                  color: line.startsWith("  ✓")
                    ? "#10B981"
                    : line.startsWith("  ✗")
                      ? "#F87171"
                      : line.startsWith("  ")
                        ? "rgba(181,212,244,0.55)"
                        : "#B5D4F4",
                }}
              >
                {line}
              </div>
            ))}
            {shown < MOCK_STATUS_FEED.length && (
              <span className="animate-pulse" style={{ color: "#EF9F27" }}>
                ▋
              </span>
            )}
          </div>
        </div>
      </div>
    );

  // ── COMPLETE ──────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen" style={bg}>
      <div
        className="flex items-center gap-3 px-8 py-5"
        style={{ borderBottom: "1px solid rgba(181,212,244,0.1)" }}
      >
        <Logo />
        <span
          className="ml-auto text-xs font-mono px-3 py-1 rounded-full"
          style={{
            background: "rgba(16,185,129,0.13)",
            color: "#10B981",
            border: "1px solid rgba(16,185,129,0.28)",
          }}
        >
          ✓ complete · run_7f3a2b
        </span>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-10 flex flex-col gap-10">
        {/* 1 — Winning Strategy */}
        <section>
          <div
            className="rounded-xl overflow-hidden"
            style={{ border: "1px solid rgba(181,212,244,0.13)" }}
          >
            <div
              className="px-6 py-4 flex items-baseline gap-3"
              style={{
                background: "rgba(239,159,39,0.1)",
                borderBottom: "2px solid #EF9F27",
              }}
            >
              <span
                className="text-xs font-mono uppercase tracking-widest"
                style={{ color: "#EF9F27", opacity: 0.7 }}
              >
                Winning Strategy
              </span>
              <span className="font-semibold" style={{ color: "#E6F1FB" }}>
                Branch D · 0.94 · 4.81★ · Rank #1
              </span>
            </div>
            {BRANCH_PLANS.D.action_schedule.map((a, i) => {
              const color = ACTION_COLORS[a.type] ?? "#9CA3AF";
              return (
                <div
                  key={i}
                  className="flex items-start gap-4 px-6 py-3"
                  style={{
                    background:
                      i % 2 === 0 ? "rgba(55,138,221,0.04)" : "transparent",
                    borderBottom: "1px solid rgba(181,212,244,0.05)",
                  }}
                >
                  <span
                    className="text-xs font-mono w-12 shrink-0 pt-0.5"
                    style={{ color: "#B5D4F4", opacity: 0.45 }}
                  >
                    Wk {String(a.week).padStart(2, "0")}
                  </span>
                  <span
                    className="text-xs font-medium px-2.5 py-0.5 rounded-full shrink-0"
                    style={{
                      background: `${color}1a`,
                      color,
                      border: `1px solid ${color}40`,
                    }}
                  >
                    {a.type.replace(/_/g, " ")}
                  </span>
                  <span
                    className="text-xs"
                    style={{ color: "#B5D4F4", opacity: 0.5 }}
                  >
                    {Object.entries(a.params)
                      .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
                      .join(" · ")}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2 — Branch Tree */}
        <section>
          <h2
            className="text-xs font-mono uppercase tracking-widest mb-4"
            style={{ color: "#B5D4F4", opacity: 0.45 }}
          >
            Branch Tree
          </h2>
          <div className="relative flex flex-col">
            <div
              className="absolute left-5 top-6 bottom-6 w-px"
              style={{ background: "rgba(181,212,244,0.12)" }}
            />
            {["A", "B", "C", "D"].map((id) => {
              const ev = EVALS[id];
              const plan = BRANCH_PLANS[id];
              const open = expanded === id;
              return (
                <div key={id} className="relative pl-14 mb-3">
                  <div
                    className="absolute left-3 top-4 w-5 h-5 rounded-full flex items-center justify-center"
                    style={{
                      background: ev.passed
                        ? "rgba(16,185,129,0.18)"
                        : "rgba(248,113,113,0.18)",
                      border: `2px solid ${ev.passed ? "#10B981" : "#F87171"}`,
                    }}
                  >
                    <div
                      className="w-2 h-2 rounded-full"
                      style={{ background: ev.passed ? "#10B981" : "#F87171" }}
                    />
                  </div>
                  <button
                    onClick={() => setExpanded(open ? null : id)}
                    className="w-full text-left rounded-xl px-5 py-3"
                    style={{
                      background: open
                        ? "rgba(55,138,221,0.12)"
                        : "rgba(55,138,221,0.05)",
                      border: `1px solid ${open ? "rgba(181,212,244,0.22)" : "rgba(181,212,244,0.1)"}`,
                    }}
                  >
                    <div className="flex items-center gap-4">
                      <span
                        className="font-semibold"
                        style={{ color: "#E6F1FB" }}
                      >
                        Branch {id}
                      </span>
                      <span
                        className="text-sm font-mono"
                        style={{ color: ev.passed ? "#10B981" : "#F87171" }}
                      >
                        {ev.passed ? "✓ passed" : "✗ failed"}
                      </span>
                      <span
                        className="text-sm font-mono ml-auto"
                        style={{ color: "#B5D4F4", opacity: 0.55 }}
                      >
                        score {ev.score.toFixed(2)}
                      </span>
                      <span
                        style={{
                          color: "#B5D4F4",
                          opacity: 0.35,
                          fontSize: 11,
                        }}
                      >
                        {open ? "▲" : "▼"}
                      </span>
                    </div>
                    {!open && (
                      <p
                        className="text-xs mt-1 truncate"
                        style={{ color: "#B5D4F4", opacity: 0.4 }}
                      >
                        {plan.reasoning}
                      </p>
                    )}
                  </button>
                  {open && (
                    <div
                      className="mt-2 rounded-xl px-5 py-4 text-sm space-y-3"
                      style={{
                        background: "rgba(0,0,0,0.28)",
                        border: "1px solid rgba(181,212,244,0.08)",
                      }}
                    >
                      <div>
                        <p
                          className="text-xs font-mono uppercase tracking-widest mb-1"
                          style={{ color: "#EF9F27", opacity: 0.75 }}
                        >
                          Hypothesis
                        </p>
                        <p style={{ color: "#B5D4F4" }}>{plan.reasoning}</p>
                      </div>
                      <div>
                        <p
                          className="text-xs font-mono uppercase tracking-widest mb-1"
                          style={{ color: "#F87171", opacity: 0.8 }}
                        >
                          Bottleneck
                        </p>
                        <p style={{ color: "#B5D4F4", opacity: 0.85 }}>
                          {ev.bottleneck}
                        </p>
                      </div>
                      <div>
                        <p
                          className="text-xs font-mono uppercase tracking-widest mb-2"
                          style={{ color: "#10B981", opacity: 0.8 }}
                        >
                          What worked
                        </p>
                        {ev.what_worked.map((w, i) => (
                          <p
                            key={i}
                            className="text-xs flex gap-2"
                            style={{ color: "#B5D4F4", opacity: 0.7 }}
                          >
                            <span style={{ color: "#10B981" }}>→</span>
                            {w}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 3 — Rating Chart */}
        <section>
          <h2
            className="text-xs font-mono uppercase tracking-widest mb-4"
            style={{ color: "#B5D4F4", opacity: 0.45 }}
          >
            Rating Over Time
          </h2>
          <div
            className="rounded-xl p-4"
            style={{
              background: "rgba(0,0,0,0.25)",
              border: "1px solid rgba(181,212,244,0.1)",
            }}
          >
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full"
              style={{ fontFamily: "monospace" }}
            >
              {[1, 2, 3, 4, 5].map((r) => (
                <g key={r}>
                  <line
                    x1={PL}
                    y1={ry(r)}
                    x2={W - PR}
                    y2={ry(r)}
                    stroke="rgba(181,212,244,0.07)"
                    strokeWidth="1"
                  />
                  <text
                    x={PL - 6}
                    y={ry(r) + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="rgba(181,212,244,0.4)"
                  >
                    {r}.0
                  </text>
                </g>
              ))}
              {[1, 6, 12, 18, 24].map((t) => (
                <text
                  key={t}
                  x={tx(t)}
                  y={H - PB + 14}
                  textAnchor="middle"
                  fontSize="10"
                  fill="rgba(181,212,244,0.4)"
                >
                  w{t}
                </text>
              ))}
              <line
                x1={PL}
                y1={ry(4.7)}
                x2={W - PR}
                y2={ry(4.7)}
                stroke="rgba(181,212,244,0.2)"
                strokeWidth="1"
                strokeDasharray="4 3"
              />
              {["A", "B", "C", "D"].map((id) => (
                <polyline
                  key={id}
                  fill="none"
                  stroke={id === "D" ? "#EF9F27" : "#378ADD"}
                  strokeOpacity={id === "D" ? 1 : 0.35}
                  strokeWidth={id === "D" ? 2.5 : 1.5}
                  points={SNAPSHOTS[id]
                    .map((s) => `${tx(s.tick)},${ry(s.our_rating)}`)
                    .join(" ")}
                />
              ))}
              {["A", "B", "C", "D"].map((id) => {
                const last = SNAPSHOTS[id][23];
                return (
                  <text
                    key={id}
                    x={tx(last.tick) + 4}
                    y={ry(last.our_rating) + 4}
                    fontSize="10"
                    fontWeight={id === "D" ? "bold" : "normal"}
                    fill={id === "D" ? "#EF9F27" : "rgba(55,138,221,0.55)"}
                  >
                    {id}
                  </text>
                );
              })}
            </svg>
            <div className="flex gap-5 justify-end mt-1 pr-1">
              {["A", "B", "C", "D"].map((id) => (
                <div
                  key={id}
                  className="flex items-center gap-1.5 text-xs"
                  style={{
                    color: id === "D" ? "#EF9F27" : "rgba(55,138,221,0.6)",
                  }}
                >
                  <div
                    className="w-5 rounded"
                    style={{
                      height: id === "D" ? "2px" : "1.5px",
                      background: id === "D" ? "#EF9F27" : "#378ADD",
                      opacity: id === "D" ? 1 : 0.5,
                    }}
                  />
                  Branch {id} · {EVALS[id].score.toFixed(2)}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
