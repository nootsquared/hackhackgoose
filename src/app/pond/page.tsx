"use client";

import { useRef, useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import GooseCallout from "@/components/GooseCallout";
import { saveRun, type QualitativeRunResult } from "@/lib/runStore";

const API_BASE =
  process.env.NEXT_PUBLIC_QUAL_API_BASE ?? "http://127.0.0.1:8000";

// ── Types ──────────────────────────────────────────────────────────────

type RunStatus = "idle" | "running" | "done" | "error";

interface ChatMsg {
  kind: "msg";
  id: number;
  speaker: string;
  text: string;
  variantId?: string;
}

interface SysItem {
  kind: "sys";
  id: number;
  type: "stage" | "monitor" | "failed" | "synthesis" | "error" | "info" | "comparative";
  text: string;
  confidence?: number;
  reached?: boolean;
  variantId?: string;
}

type FeedItem = ChatMsg | SysItem;

interface VariantInfo {
  id: string;
  title: string;
  status: "running" | "done" | "failed" | "pruned";
}

// ── Palette ──────────────────────────────────────────────────────────

const PALETTE = [
  { accent: "#476500", dim: "rgba(71,101,0,0.12)" },
  { accent: "#964042", dim: "rgba(150,64,66,0.12)" },
  { accent: "#00618e", dim: "rgba(0,97,142,0.12)" },
  { accent: "#3d5800", dim: "rgba(61,88,0,0.12)" },
  { accent: "#863537", dim: "rgba(134,53,55,0.12)" },
  { accent: "#00557c", dim: "rgba(0,85,124,0.12)" },
];

const VARIANT_COLORS = [
  { bg: "bg-primary-container/20", border: "border-primary/30", text: "text-primary", dot: "bg-primary" },
  { bg: "bg-tertiary-container/20", border: "border-tertiary/30", text: "text-tertiary", dot: "bg-tertiary" },
  { bg: "bg-secondary-container/20", border: "border-secondary/30", text: "text-secondary", dot: "bg-secondary" },
];

function agentPalette(name: string, roster: string[]) {
  const idx = roster.indexOf(name);
  return PALETTE[Math.max(0, idx) % PALETTE.length];
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

// ── Main Page ────────────────────────────────────────────────────────

export default function PondPage() {
  // Form
  const [scenario, setScenario] = useState("");
  const [goal, setGoal] = useState("");

  // Status
  const [status, setStatus] = useState<RunStatus>("idle");

  // Dialogue feed (all events, tagged with variantId)
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [agentRoster, setAgentRoster] = useState<string[]>([]);
  const feedRef = useRef<HTMLDivElement>(null);

  // Variants
  const [variants, setVariants] = useState<VariantInfo[]>([]);
  const [activeVariant, setActiveVariant] = useState<string | null>(null); // null = "All"

  // Comparative
  const [comparativeSummary, setComparativeSummary] = useState<string>("");

  const scenarioRef = useRef("");
  const goalRef = useRef("");
  const feedIdRef = useRef(0);
  const qualSummaryRef = useRef("");
  const runIdRef = useRef("");

  function nextId() {
    return ++feedIdRef.current;
  }

  function scrollToBottom(ref: React.RefObject<HTMLDivElement | null>) {
    setTimeout(() => {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    }, 40);
  }

  function pushFeed(item: FeedItem) {
    setFeed((prev) => [...prev, item]);
    scrollToBottom(feedRef);
  }

  function addMsg(speaker: string, text: string, variantId?: string) {
    setAgentRoster((prev) =>
      prev.includes(speaker) ? prev : [...prev, speaker]
    );
    pushFeed({ kind: "msg", id: nextId(), speaker, text, variantId });
  }

  function addSys(
    type: SysItem["type"],
    text: string,
    extra?: Partial<Pick<SysItem, "confidence" | "reached" | "variantId">>
  ) {
    pushFeed({ kind: "sys", id: nextId(), type, text, ...extra });
    if (type === "synthesis") qualSummaryRef.current = text;
  }

  function persistRun(qualResult: QualitativeRunResult | null) {
    saveRun({
      id: runIdRef.current || `qual-${Date.now()}`,
      timestamp: Date.now(),
      scenario: scenarioRef.current,
      goal: goalRef.current,
      qualResult,
      qualSummary: qualSummaryRef.current,
    });
  }

  // ── Start ────────────────────────────────────────────────────────

  function startSimulation() {
    if (!scenario.trim()) return;

    scenarioRef.current = scenario;
    goalRef.current = goal;
    qualSummaryRef.current = "";
    runIdRef.current = "";

    setStatus("running");
    setFeed([]);
    setAgentRoster([]);
    setVariants([]);
    setActiveVariant(null);
    setComparativeSummary("");

    launchDialogue();
  }

  // ── Dialogue SSE ─────────────────────────────────────────────────

  async function launchDialogue() {
    try {
      const res = await fetch(`${API_BASE}/qualitative/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: scenario }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { run_id } = await res.json();
      runIdRef.current = run_id;

      const es = new EventSource(
        `${API_BASE}/qualitative/runs/${run_id}/stream`
      );

      es.onmessage = (e) => {
        const ev = JSON.parse(e.data);
        const vid = ev.variant_id ?? undefined;

        if (ev.event === "turn") {
          addMsg(ev.speaker, ev.text, vid);
        } else if (ev.event === "stage") {
          // Track variant lifecycle
          if (ev.stage === "variants_ready") {
            addSys("info", ev.message, { variantId: vid });
          } else if (ev.stage === "variant_start") {
            setVariants((prev) => {
              const exists = prev.find((v) => v.id === vid);
              if (exists) return prev.map((v) => v.id === vid ? { ...v, status: "running" as const } : v);
              // Extract title from message like "[Direct & Bold] Starting variant..."
              const titleMatch = ev.message?.match(/^\[(.+?)\]/);
              const title = titleMatch ? titleMatch[1] : vid ?? "Variant";
              return [...prev, { id: vid!, title, status: "running" as const }];
            });
            addSys("stage", ev.message, { variantId: vid });
          } else if (ev.stage === "variant_complete") {
            setVariants((prev) => prev.map((v) => v.id === vid ? { ...v, status: "done" as const } : v));
            addSys("stage", ev.message, { variantId: vid });
          } else if (ev.stage === "early_prune") {
            setVariants((prev) => prev.map((v) => v.id === vid ? { ...v, status: "pruned" as const } : v));
            addSys("failed", ev.message, { variantId: vid });
          } else if (ev.stage === "comparative_synthesis") {
            addSys("comparative", ev.message);
          } else if (ev.stage === "carry_forward" || ev.stage === "beam_search" || ev.stage === "beam_probe") {
            addSys("info", ev.message, { variantId: vid });
          } else if (ev.stage !== "dialogue_start" && ev.stage !== "monitor") {
            addSys("stage", ev.message, { variantId: vid });
          }
        } else if (ev.event === "monitor") {
          addSys("monitor", ev.reason, {
            confidence: ev.confidence,
            reached: ev.reached,
            variantId: vid,
          });
        } else if (ev.event === "attempt_failed") {
          addSys("failed", ev.what_failed ?? "Attempt failed — retrying...", { variantId: vid });
        } else if (ev.event === "synthesis") {
          addSys("synthesis", ev.message, { variantId: vid });
        } else if (ev.event === "complete") {
          es.close();
          setStatus("done");
          // Fetch full result and persist
          fetchAndPersistResult(run_id);
        }
      };

      es.onerror = () => {
        es.close();
        addSys("error", "Dialogue stream disconnected.");
        setStatus("error");
      };
    } catch (err) {
      addSys(
        "error",
        err instanceof Error ? err.message : "Failed to start dialogue"
      );
      setStatus("error");
    }
  }

  async function fetchAndPersistResult(runId: string) {
    try {
      const res = await fetch(`${API_BASE}/qualitative/runs/${runId}/result`);
      if (!res.ok) {
        persistRun(null);
        return;
      }
      const result: QualitativeRunResult = await res.json();
      persistRun(result);
      if (result.comparative_summary) {
        const ranked = result.comparative_summary.ranked_approaches
          .map((r) => `#${r.rank} ${r.title}: ${r.rationale}`)
          .join("\n");
        setComparativeSummary(ranked);
      }
    } catch {
      persistRun(null);
    }
  }

  // ── Reset ────────────────────────────────────────────────────────

  function reset() {
    setStatus("idle");
    setFeed([]);
    setAgentRoster([]);
    setVariants([]);
    setActiveVariant(null);
    setComparativeSummary("");
  }

  const isIdle = status === "idle";
  const filteredFeed = activeVariant
    ? feed.filter((f) => f.variantId === activeVariant || (!f.variantId && f.kind === "sys"))
    : feed;
  const msgCount = feed.filter((f) => f.kind === "msg").length;
  const variantCount = variants.length;
  const doneVariants = variants.filter((v) => v.status === "done").length;

  // ── Render ───────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-surface">
      <TopNav />
      <div className="flex">
        <Sidebar />
        <main className="ml-64 flex-1 p-8 pt-6">
          {/* ── IDLE ── */}
          {isIdle && (
            <div className="grid grid-cols-12 gap-8 min-h-[calc(100vh-5rem)]">
              <section className="col-span-8 flex flex-col gap-6">
                <div className="bg-surface-container-low rounded-xl p-8 relative overflow-hidden min-h-[500px] shadow-sm hand-drawn-border">
                  <div className="absolute inset-0 opacity-10 pointer-events-none">
                    <div className="absolute top-10 left-10 w-32 h-32 bg-primary rounded-full blur-3xl" />
                    <div className="absolute bottom-20 right-20 w-48 h-48 bg-tertiary rounded-full blur-3xl" />
                  </div>
                  <div className="relative z-10">
                    <h1 className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-primary tracking-tighter mb-2">
                      Strategy Pond Engine
                    </h1>
                    <span className="font-[family-name:var(--font-label)] bg-tertiary-container text-on-tertiary-container px-3 py-1 rounded-full text-xs font-bold shadow-sm">
                      READY TO SIMULATE
                    </span>
                    <div className="mt-8 flex-grow bg-tertiary/10 rounded-[2.5rem] border-4 border-dashed border-tertiary-container/50 flex items-center justify-center min-h-[300px]">
                      <div className="text-center opacity-40">
                        <span className="material-symbols-outlined text-6xl text-tertiary block mb-4">
                          groups
                        </span>
                        <p className="font-[family-name:var(--font-headline)] font-bold text-on-surface-variant">
                          Configure your scenario and launch the agent simulation
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-6">
                  {[
                    { label: "Agent Turns", color: "tertiary" },
                    { label: "Strategy Variants", color: "primary" },
                    { label: "Synthesis", color: "secondary" },
                  ].map(({ label, color }) => (
                    <div
                      key={label}
                      className={`bg-${color}-container/30 p-6 rounded-xl hand-drawn-border text-center`}
                    >
                      <p className={`font-[family-name:var(--font-label)] text-[10px] text-${color} uppercase font-bold mb-2`}>
                        {label}
                      </p>
                      <p className={`text-3xl font-extrabold text-on-${color}-container tracking-tighter font-[family-name:var(--font-headline)]`}>
                        --
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <aside className="col-span-4 flex flex-col gap-6">
                <div className="bg-surface-container-highest rounded-xl p-8 shadow-sm flex flex-col gap-6 hand-drawn-border relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-10">
                    <span className="material-symbols-outlined text-[96px] text-primary">science</span>
                  </div>
                  <header className="relative z-10">
                    <h2 className="text-2xl font-[family-name:var(--font-headline)] font-extrabold text-on-background tracking-tight mb-1">
                      Simulation Parameters
                    </h2>
                    <div className="h-1 w-12 bg-primary rounded-full mb-2" />
                    <p className="text-xs text-on-surface-variant font-[family-name:var(--font-label)]">
                      Define the scenario for multi-agent qualitative analysis.
                    </p>
                  </header>

                  <div className="space-y-6 relative z-10">
                    <div className="flex flex-col gap-2">
                      <label className="flex items-center justify-between px-1">
                        <span className="font-[family-name:var(--font-label)] text-[11px] font-bold text-primary uppercase tracking-widest">
                          Target Outcome / Scenario
                        </span>
                      </label>
                      <textarea
                        className="w-full bg-surface-container-lowest border-none rounded-xl p-4 text-sm text-on-surface shadow-sm focus:ring-2 focus:ring-primary min-h-[100px] resize-none outline-none"
                        placeholder="e.g. A restaurant with 3.2★ wants to become the top-rated spot in 12 weeks. $8k budget, 15 competitors..."
                        value={scenario}
                        onChange={(e) => setScenario(e.target.value)}
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="flex items-center justify-between px-1">
                        <span className="font-[family-name:var(--font-label)] text-[11px] font-bold text-primary uppercase tracking-widest">
                          Strategic Objective
                        </span>
                        <span className="text-[10px] text-on-surface-variant font-[family-name:var(--font-label)]">
                          optional — adds focus
                        </span>
                      </label>
                      <input
                        type="text"
                        className="w-full bg-surface-container-lowest border-none rounded-xl p-4 text-sm text-on-surface shadow-sm focus:ring-2 focus:ring-primary outline-none"
                        placeholder="Reach 4.5★ and #1 rank within 12 weeks"
                        value={goal}
                        onChange={(e) => setGoal(e.target.value)}
                      />
                    </div>
                  </div>

                  <button
                    className="mt-4 bg-secondary text-on-secondary w-full py-5 rounded-xl font-[family-name:var(--font-headline)] font-extrabold text-xl shadow-xl active:scale-95 transition-all -rotate-1 hover:brightness-110 flex flex-col items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                    onClick={startSimulation}
                    disabled={!scenario.trim()}
                  >
                    <span className="text-[10px] uppercase tracking-[0.3em] font-[family-name:var(--font-label)] opacity-80">
                      Launch Agent Simulation
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
                      Ignite Strategy Engine
                    </div>
                  </button>
                </div>

                <GooseCallout author="Gander Tip!">
                  Describe your business scenario to launch multi-agent
                  qualitative analysis. The engine auto-generates 3 strategy
                  variants and runs each through adversarial dialogue.
                </GooseCallout>
              </aside>
            </div>
          )}

          {/* ── RUNNING / DONE ── */}
          {!isIdle && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <h2 className="text-2xl font-[family-name:var(--font-headline)] font-extrabold text-primary tracking-tighter">
                    Strategy Pond Engine
                  </h2>
                  <span className={`font-[family-name:var(--font-label)] px-3 py-1 rounded-full text-xs font-bold shadow-sm ${
                    status === "running" ? "bg-tertiary-container text-on-tertiary-container" :
                    status === "done"    ? "bg-primary-container text-on-primary-container" :
                                            "bg-error-container text-on-error"}`}>
                    {status === "running" ? "⬤ LIVE SIMULATION" :
                     status === "done"    ? "✓ COMPLETE" : "✗ ERROR"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <StatusChip label="Dialogue" status={status} />
                  {variantCount > 0 && (
                    <span className="font-[family-name:var(--font-label)] text-xs text-on-surface-variant">
                      {doneVariants}/{variantCount} variants
                    </span>
                  )}
                  <button
                    className="bg-surface-container-lowest px-4 py-2 rounded-xl font-[family-name:var(--font-headline)] font-bold text-sm shadow-sm hover:bg-surface-container-low transition-colors"
                    onClick={reset}
                  >
                    New Simulation
                  </button>
                </div>
              </div>

              <div className="bg-surface-container-low p-4 rounded-xl border-l-4 border-primary">
                <p className="text-sm text-on-surface-variant line-clamp-2">{scenario}</p>
                {goal.trim() && (
                  <p className="text-xs text-primary font-bold mt-1">Objective: {goal}</p>
                )}
              </div>

              {/* Variant tabs */}
              {variants.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={() => setActiveVariant(null)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold font-[family-name:var(--font-label)] transition-all ${
                      activeVariant === null
                        ? "bg-on-surface text-surface shadow-md"
                        : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                    }`}
                  >
                    All Variants
                  </button>
                  {variants.map((v, idx) => {
                    const vc = VARIANT_COLORS[idx % VARIANT_COLORS.length];
                    const isActive = activeVariant === v.id;
                    return (
                      <button
                        key={v.id}
                        onClick={() => setActiveVariant(v.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold font-[family-name:var(--font-label)] transition-all flex items-center gap-2 ${
                          isActive
                            ? `${vc.bg} ${vc.text} border-2 ${vc.border} shadow-md`
                            : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high border-2 border-transparent"
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${vc.dot} ${v.status === "running" ? "animate-pulse" : ""}`} />
                        {v.title}
                        {v.status === "done" && " ✓"}
                        {v.status === "failed" && " ✗"}
                        {v.status === "pruned" && " ✂"}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Agent Dialogue */}
              <div className="bg-surface-container-lowest rounded-xl shadow-sm flex flex-col hand-drawn-border overflow-hidden">
                <div className="flex items-center gap-3 p-4 border-b border-outline-variant/10">
                  <span className="w-3 h-3 rounded-full bg-tertiary" />
                  <span className="font-[family-name:var(--font-headline)] font-bold text-on-surface">
                    Agent Dialogue
                    {activeVariant && variants.find((v) => v.id === activeVariant) && (
                      <span className="text-on-surface-variant font-normal"> — {variants.find((v) => v.id === activeVariant)!.title}</span>
                    )}
                  </span>
                  <span className="font-[family-name:var(--font-label)] text-xs text-on-surface-variant ml-auto">
                    {agentRoster.length} {agentRoster.length === 1 ? "agent" : "agents"} · {msgCount} {msgCount === 1 ? "turn" : "turns"}
                  </span>
                </div>
                <div ref={feedRef} className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar max-h-[600px]">
                  {filteredFeed.length === 0 && status === "running" && (
                    <TypingIndicator label="Agents initializing..." />
                  )}
                  {filteredFeed.map((item) => {
                    if (item.kind === "msg") {
                      const pal = agentPalette(item.speaker, agentRoster);
                      // Find variant color for left border
                      const vIdx = variants.findIndex((v) => v.id === item.variantId);
                      const vColor = vIdx >= 0 ? VARIANT_COLORS[vIdx % VARIANT_COLORS.length] : null;
                      return (
                        <div key={item.id} className={`flex gap-3 p-3 rounded-xl ${!activeVariant && vColor ? `border-l-4 ${vColor.border}` : ""}`} style={{ backgroundColor: pal.dim }}>
                          <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                            style={{ backgroundColor: pal.accent }}>
                            {initials(item.speaker)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold font-[family-name:var(--font-label)]" style={{ color: pal.accent }}>
                                {item.speaker}
                              </span>
                              {!activeVariant && item.variantId && vIdx >= 0 && (
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${VARIANT_COLORS[vIdx % VARIANT_COLORS.length].bg} ${VARIANT_COLORS[vIdx % VARIANT_COLORS.length].text}`}>
                                  {variants[vIdx]?.title}
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-on-surface leading-relaxed mt-0.5">{item.text}</div>
                          </div>
                        </div>
                      );
                    }
                    const s = item as SysItem;
                    if (s.type === "synthesis") {
                      return (
                        <div key={s.id} className="bg-primary-container/20 border-2 border-primary/10 p-4 rounded-xl">
                          <div className="text-[10px] font-bold text-primary uppercase tracking-widest font-[family-name:var(--font-label)] mb-2">
                            Synthesis {s.variantId && variants.find((v) => v.id === s.variantId) ? `— ${variants.find((v) => v.id === s.variantId)!.title}` : ""}
                          </div>
                          <div className="text-sm text-on-surface leading-relaxed">{s.text}</div>
                        </div>
                      );
                    }
                    if (s.type === "comparative") {
                      return (
                        <div key={s.id} className="bg-secondary-container/20 border-2 border-secondary/10 p-4 rounded-xl">
                          <div className="text-[10px] font-bold text-secondary uppercase tracking-widest font-[family-name:var(--font-label)] mb-2">
                            Comparative Analysis
                          </div>
                          <div className="text-sm text-on-surface leading-relaxed">{s.text}</div>
                        </div>
                      );
                    }
                    const sysColors: Record<string, string> = {
                      stage: "text-tertiary", monitor: "text-primary",
                      failed: "text-secondary", error: "text-error", info: "text-on-surface-variant",
                    };
                    return (
                      <div key={s.id} className={`text-xs px-3 py-2 rounded-lg bg-surface-container ${sysColors[s.type] ?? "text-on-surface-variant"}`}>
                        {s.type === "monitor" && s.confidence !== undefined && (
                          <div className="h-1 bg-surface-container-highest rounded-full mb-1 overflow-hidden">
                            <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${s.confidence * 100}%` }} />
                          </div>
                        )}
                        {s.text}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Comparative summary (after completion) */}
              {comparativeSummary && (
                <div className="bg-secondary-container/20 border-2 border-secondary/20 p-6 rounded-xl">
                  <div className="text-[10px] font-bold text-secondary uppercase tracking-widest font-[family-name:var(--font-label)] mb-3">
                    Variant Ranking
                  </div>
                  <pre className="text-sm text-on-surface leading-relaxed whitespace-pre-wrap font-[family-name:var(--font-body)]">
                    {comparativeSummary}
                  </pre>
                </div>
              )}

              {/* Counters */}
              <div className="grid grid-cols-3 gap-6">
                <div className="bg-tertiary-container/30 p-6 rounded-xl hand-drawn-border rotate-1 text-center">
                  <p className="font-[family-name:var(--font-label)] text-[10px] text-tertiary uppercase font-bold mb-2">Agent Turns</p>
                  <p className="text-3xl font-extrabold text-on-tertiary-container tracking-tighter font-[family-name:var(--font-headline)]">
                    {msgCount || "--"}
                  </p>
                </div>
                <div className="bg-primary-container/30 p-6 rounded-xl hand-drawn-border -rotate-1 text-center">
                  <p className="font-[family-name:var(--font-label)] text-[10px] text-primary uppercase font-bold mb-2">Variants</p>
                  <p className="text-3xl font-extrabold text-on-primary-container tracking-tighter font-[family-name:var(--font-headline)]">
                    {variantCount > 0 ? `${doneVariants}/${variantCount}` : "--"}
                  </p>
                </div>
                <div className="bg-secondary-container/30 p-6 rounded-xl hand-drawn-border rotate-2 text-center border-2 border-secondary/20">
                  <p className="font-[family-name:var(--font-label)] text-[10px] text-secondary uppercase font-bold mb-2">Agents Active</p>
                  <p className="text-3xl font-extrabold text-on-secondary-container tracking-tighter font-[family-name:var(--font-headline)]">
                    {agentRoster.length || "--"}
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function TypingIndicator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-on-surface-variant text-sm p-4">
      <div className="flex gap-1">
        {[0, 0.1, 0.2].map((d) => (
          <span key={d} className="w-2 h-2 rounded-full bg-primary animate-bounce"
            style={{ animationDelay: `${d}s` }} />
        ))}
      </div>
      {label}
    </div>
  );
}

function StatusChip({ label, status }: { label: string; status: RunStatus }) {
  const colors: Record<RunStatus, string> = {
    idle: "bg-surface-container text-on-surface-variant",
    running: "bg-tertiary-container text-on-tertiary-container",
    done: "bg-primary-container text-on-primary-container",
    error: "bg-error-container text-on-error",
  };
  return (
    <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold font-[family-name:var(--font-label)] ${colors[status]}`}>
      <span className={`w-2 h-2 rounded-full ${
        status === "running" ? "bg-tertiary animate-pulse" :
        status === "done"    ? "bg-primary" :
        status === "error"   ? "bg-error" : "bg-outline-variant"}`} />
      {label}{status === "done" ? " ✓" : status === "error" ? " ✗" : ""}
    </div>
  );
}
