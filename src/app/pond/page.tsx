"use client";

import { useRef, useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import GooseCallout from "@/components/GooseCallout";
import { saveRun, type MCTSRunResult } from "@/lib/runStore";

const API_BASE =
  process.env.NEXT_PUBLIC_QUAL_API_BASE ?? "http://127.0.0.1:8000";

// ── Types ──────────────────────────────────────────────────────────────

type RunStatus = "idle" | "running" | "done" | "error";

interface ChatMsg {
  kind: "msg";
  id: number;
  speaker: string;
  text: string;
}

interface SysItem {
  kind: "sys";
  id: number;
  type: "stage" | "monitor" | "failed" | "synthesis" | "error" | "info";
  text: string;
  confidence?: number;
  reached?: boolean;
}

type FeedItem = ChatMsg | SysItem;

interface MCTSNodeData {
  id: string;
  depth: number;
  summary: string;
  score?: number;
  floor?: number;
  pSuccess?: number;
  pruned?: boolean;
  hasChildren?: boolean;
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

function scoreColor(score: number) {
  if (score >= 0.65) return "#476500";
  if (score >= 0.38) return "#964042";
  return "#b02500";
}

// ── Main Page ────────────────────────────────────────────────────────

export default function PondPage() {
  // Form
  const [scenario, setScenario] = useState("");
  const [goal, setGoal] = useState("");
  const [budget, setBudget] = useState(6);

  // Status
  const [overallStatus, setOverallStatus] = useState<RunStatus>("idle");
  const [qualStatus, setQualStatus] = useState<RunStatus>("idle");
  const [mctsStatus, setMctsStatus] = useState<RunStatus>("idle");

  // Dialogue feed
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [agentRoster, setAgentRoster] = useState<string[]>([]);
  const feedRef = useRef<HTMLDivElement>(null);

  // MCTS
  const [nodes, setNodes] = useState<MCTSNodeData[]>([]);
  const [recommendation, setRecommendation] = useState("");

  // Counters
  const [nodesExplored, setNodesExplored] = useState(0);
  const [convergence, setConvergence] = useState<number | null>(null);
  const [riskAlpha, setRiskAlpha] = useState<number | null>(null);

  const qualDoneRef = useRef(false);
  const mctsDoneRef = useRef(false);
  const goalRef = useRef("");
  const scenarioRef = useRef("");
  const feedIdRef = useRef(0);
  const mctsRunIdRef = useRef<string>("");
  const qualSummaryRef = useRef("");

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

  function addMsg(speaker: string, text: string) {
    setAgentRoster((prev) =>
      prev.includes(speaker) ? prev : [...prev, speaker]
    );
    pushFeed({ kind: "msg", id: nextId(), speaker, text });
  }

  function addSys(
    type: SysItem["type"],
    text: string,
    extra?: Partial<Pick<SysItem, "confidence" | "reached">>
  ) {
    pushFeed({ kind: "sys", id: nextId(), type, text, ...extra });
    if (type === "synthesis") qualSummaryRef.current = text;
  }

  async function persistRun(mctsResult: MCTSRunResult | null) {
    saveRun({
      id: mctsRunIdRef.current || `qual-${Date.now()}`,
      timestamp: Date.now(),
      scenario: scenarioRef.current,
      goal: goalRef.current,
      mctsResult,
      qualSummary: qualSummaryRef.current,
    });
  }

  function markDone(which: "qual" | "mcts") {
    if (which === "qual") qualDoneRef.current = true;
    if (which === "mcts") mctsDoneRef.current = true;
    const goalSet = goalRef.current.trim().length > 0;
    if (qualDoneRef.current && (!goalSet || mctsDoneRef.current)) {
      setOverallStatus("done");
      // If no MCTS run, persist qual-only result now
      if (!goalSet) persistRun(null);
    }
  }

  // ── Start ────────────────────────────────────────────────────────

  function startSimulation() {
    if (!scenario.trim()) return;

    goalRef.current = goal;
    scenarioRef.current = scenario;
    qualDoneRef.current = false;
    mctsDoneRef.current = false;
    qualSummaryRef.current = "";
    mctsRunIdRef.current = "";

    setOverallStatus("running");
    setQualStatus("running");
    setMctsStatus("idle");
    setFeed([]);
    setAgentRoster([]);
    setNodes([]);
    setRecommendation("");
    setNodesExplored(0);
    setConvergence(null);
    setRiskAlpha(null);

    launchDialogue();
    if (goal.trim()) {
      setMctsStatus("running");
      launchMcts();
    }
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

      const es = new EventSource(
        `${API_BASE}/qualitative/runs/${run_id}/stream`
      );

      es.onmessage = (e) => {
        const ev = JSON.parse(e.data);
        if (ev.event === "turn") {
          addMsg(ev.speaker, ev.text);
        } else if (ev.event === "stage") {
          if (ev.stage !== "dialogue_start" && ev.stage !== "monitor") {
            addSys("stage", ev.message);
          }
        } else if (ev.event === "monitor") {
          addSys("monitor", ev.reason, {
            confidence: ev.confidence,
            reached: ev.reached,
          });
        } else if (ev.event === "attempt_failed") {
          addSys("failed", ev.what_failed ?? "Attempt failed — retrying...");
        } else if (ev.event === "synthesis") {
          addSys("synthesis", ev.message);
        } else if (ev.event === "complete") {
          es.close();
          setQualStatus("done");
          markDone("qual");
        }
      };

      es.onerror = () => {
        es.close();
        addSys("error", "Dialogue stream disconnected.");
        setQualStatus("error");
        setOverallStatus("error");
      };
    } catch (err) {
      addSys(
        "error",
        err instanceof Error ? err.message : "Failed to start dialogue"
      );
      setQualStatus("error");
      setOverallStatus("error");
    }
  }

  // ── MCTS SSE ─────────────────────────────────────────────────────

  async function launchMcts() {
    try {
      const res = await fetch(`${API_BASE}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, seed: scenario, budget }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { run_id } = await res.json();
      mctsRunIdRef.current = run_id;

      const es = new EventSource(`${API_BASE}/runs/${run_id}/stream`);

      es.onmessage = (e) => {
        const ev = JSON.parse(e.data);
        if (ev.event === "node_explored") {
          setNodes((prev) => [
            ...prev,
            { id: ev.node_id, depth: ev.depth, summary: ev.strategy_summary },
          ]);
          setNodesExplored((n) => n + 1);
        } else if (ev.event === "ensemble_complete") {
          setNodes((prev) =>
            prev.map((n) =>
              n.id === ev.node_id
                ? {
                    ...n,
                    score: ev.mean_score,
                    floor: ev.floor_score,
                    pSuccess: ev.p_success,
                  }
                : n
            )
          );
          setConvergence(ev.robustness_index ?? null);
          setRiskAlpha(ev.std_score ?? null);
        } else if (ev.event === "node_pruned") {
          setNodes((prev) =>
            prev.map((n) =>
              n.id === ev.node_id ? { ...n, pruned: true } : n
            )
          );
        } else if (ev.event === "mcts_expand") {
          setNodes((prev) =>
            prev.map((n) =>
              n.id === ev.parent_node_id ? { ...n, hasChildren: true } : n
            )
          );
        } else if (ev.event === "mcts_complete") {
          es.close();
          if (ev.recommendation) setRecommendation(ev.recommendation);
          setMctsStatus("done");
          markDone("mcts");
          // Fetch full result and persist
          fetchAndPersistMctsResult(run_id);
        }
      };

      es.onerror = () => {
        es.close();
        setMctsStatus("error");
      };
    } catch {
      setMctsStatus("error");
    }
  }

  async function fetchAndPersistMctsResult(runId: string) {
    try {
      const res = await fetch(`${API_BASE}/runs/${runId}/result`);
      if (!res.ok) return;
      const result: MCTSRunResult = await res.json();
      persistRun(result);
    } catch {
      // Non-critical — persist without full result
      persistRun(null);
    }
  }

  // ── Reset ────────────────────────────────────────────────────────

  function reset() {
    setOverallStatus("idle");
    setQualStatus("idle");
    setMctsStatus("idle");
    setFeed([]);
    setAgentRoster([]);
    setNodes([]);
    setRecommendation("");
    setNodesExplored(0);
    setConvergence(null);
    setRiskAlpha(null);
  }

  const isIdle = overallStatus === "idle";
  const hasGoal = goal.trim().length > 0;
  const msgCount = feed.filter((f) => f.kind === "msg").length;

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
                          pool
                        </span>
                        <p className="font-[family-name:var(--font-headline)] font-bold text-on-surface-variant">
                          Configure your strategy and ignite the engine
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-6">
                  {[
                    { label: "Nodes Analyzed", color: "tertiary" },
                    { label: "Convergence", color: "primary" },
                    { label: "Risk Alpha", color: "secondary" },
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
                      Back-Propagation Parameters
                    </h2>
                    <div className="h-1 w-12 bg-primary rounded-full mb-2" />
                    <p className="text-xs text-on-surface-variant font-[family-name:var(--font-label)]">
                      Define the terminal state to begin strategy pruning.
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
                          optional — enables MCTS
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

                    {hasGoal && (
                      <div className="bg-surface-container-low p-5 rounded-xl border border-outline-variant/10 space-y-4 -rotate-1">
                        <h4 className="font-[family-name:var(--font-label)] text-[10px] uppercase font-bold text-on-surface-variant tracking-widest">
                          Simulation Depth
                        </h4>
                        <div className="flex items-center gap-4">
                          <input
                            type="range"
                            className="flex-1 accent-primary h-1 bg-surface-container-highest rounded-full cursor-pointer"
                            min={2}
                            max={20}
                            value={budget}
                            onChange={(e) => setBudget(Number(e.target.value))}
                          />
                          <span className="font-[family-name:var(--font-label)] text-xs font-bold text-on-surface">
                            {budget} nodes
                          </span>
                        </div>
                        <div className="flex justify-between text-[10px] font-bold font-[family-name:var(--font-label)]">
                          <div className="flex items-center gap-2 text-primary">
                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            Monte Carlo Enabled
                          </div>
                          <div className="flex items-center gap-2 text-secondary">
                            <span className="w-2 h-2 rounded-full bg-secondary" />
                            Ensemble Testing
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    className="mt-4 bg-secondary text-on-secondary w-full py-5 rounded-xl font-[family-name:var(--font-headline)] font-extrabold text-xl shadow-xl active:scale-95 transition-all -rotate-1 hover:brightness-110 flex flex-col items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                    onClick={startSimulation}
                    disabled={!scenario.trim()}
                  >
                    <span className="text-[10px] uppercase tracking-[0.3em] font-[family-name:var(--font-label)] opacity-80">
                      Initiate Back-Propagation
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
                      Ignite Strategy Engine
                    </div>
                  </button>
                </div>

                <GooseCallout author="Gander Tip!">
                  Describe your business scenario, then add a measurable
                  objective to unlock MCTS strategy search with ensemble
                  stress-testing across 6 adversarial scenarios.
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
                    overallStatus === "running" ? "bg-tertiary-container text-on-tertiary-container" :
                    overallStatus === "done"    ? "bg-primary-container text-on-primary-container" :
                                                  "bg-error-container text-on-error"}`}>
                    {overallStatus === "running" ? "⬤ LIVE SIMULATION" :
                     overallStatus === "done"    ? "✓ COMPLETE" : "✗ ERROR"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <StatusChip label="Dialogue" status={qualStatus} />
                  {hasGoal && <StatusChip label="Strategy" status={mctsStatus} />}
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
              </div>

              <div className={`grid gap-6 ${hasGoal ? "grid-cols-12" : "grid-cols-1"}`}>
                {/* Dialogue */}
                <div className={`${hasGoal ? "col-span-7" : ""} bg-surface-container-lowest rounded-xl shadow-sm flex flex-col hand-drawn-border overflow-hidden`}>
                  <div className="flex items-center gap-3 p-4 border-b border-outline-variant/10">
                    <span className="w-3 h-3 rounded-full bg-tertiary" />
                    <span className="font-[family-name:var(--font-headline)] font-bold text-on-surface">Agent Dialogue</span>
                    <span className="font-[family-name:var(--font-label)] text-xs text-on-surface-variant ml-auto">
                      {msgCount} {msgCount === 1 ? "turn" : "turns"}
                    </span>
                  </div>
                  <div ref={feedRef} className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar max-h-[500px]">
                    {feed.length === 0 && qualStatus === "running" && (
                      <TypingIndicator label="Agents initializing..." />
                    )}
                    {feed.map((item) => {
                      if (item.kind === "msg") {
                        const pal = agentPalette(item.speaker, agentRoster);
                        return (
                          <div key={item.id} className="flex gap-3 p-3 rounded-xl" style={{ backgroundColor: pal.dim }}>
                            <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                              style={{ backgroundColor: pal.accent }}>
                              {initials(item.speaker)}
                            </div>
                            <div>
                              <div className="text-xs font-bold font-[family-name:var(--font-label)] mb-1" style={{ color: pal.accent }}>
                                {item.speaker}
                              </div>
                              <div className="text-sm text-on-surface leading-relaxed">{item.text}</div>
                            </div>
                          </div>
                        );
                      }
                      const s = item as SysItem;
                      if (s.type === "synthesis") {
                        return (
                          <div key={s.id} className="bg-primary-container/20 border-2 border-primary/10 p-4 rounded-xl">
                            <div className="text-[10px] font-bold text-primary uppercase tracking-widest font-[family-name:var(--font-label)] mb-2">Synthesis</div>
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

                {/* Strategy */}
                {hasGoal && (
                  <div className="col-span-5 flex flex-col gap-4">
                    <div className="bg-surface-container-lowest rounded-xl shadow-sm flex flex-col hand-drawn-border overflow-hidden flex-1">
                      <div className="flex items-center gap-3 p-4 border-b border-outline-variant/10">
                        <span className="w-3 h-3 rounded-full bg-primary" />
                        <span className="font-[family-name:var(--font-headline)] font-bold text-on-surface">Strategy Search</span>
                        <span className="font-[family-name:var(--font-label)] text-xs text-on-surface-variant ml-auto">
                          {nodes.length} {nodes.length === 1 ? "node" : "nodes"}
                        </span>
                      </div>
                      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar max-h-[380px]">
                        {nodes.length === 0 && mctsStatus === "running" && (
                          <TypingIndicator label="Building strategy tree..." />
                        )}
                        {nodes.map((node) => <NodeCard key={node.id} node={node} />)}
                      </div>
                    </div>
                    {recommendation && (
                      <div className="bg-primary-container/30 p-6 rounded-xl border-2 border-primary/20">
                        <div className="text-[10px] font-bold text-primary uppercase tracking-widest font-[family-name:var(--font-label)] mb-2">Recommendation</div>
                        <div className="text-sm text-on-surface leading-relaxed">{recommendation}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Counters */}
              <div className="grid grid-cols-3 gap-6">
                <div className="bg-tertiary-container/30 p-6 rounded-xl hand-drawn-border rotate-1 text-center">
                  <p className="font-[family-name:var(--font-label)] text-[10px] text-tertiary uppercase font-bold mb-2">Nodes Analyzed</p>
                  <p className="text-3xl font-extrabold text-on-tertiary-container tracking-tighter font-[family-name:var(--font-headline)]">
                    {nodesExplored || "--"}
                  </p>
                </div>
                <div className="bg-primary-container/30 p-6 rounded-xl hand-drawn-border -rotate-1 text-center">
                  <p className="font-[family-name:var(--font-label)] text-[10px] text-primary uppercase font-bold mb-2">Convergence</p>
                  <p className="text-3xl font-extrabold text-on-primary-container tracking-tighter font-[family-name:var(--font-headline)]">
                    {convergence !== null ? convergence.toFixed(3) : "--"}
                  </p>
                </div>
                <div className="bg-secondary-container/30 p-6 rounded-xl hand-drawn-border rotate-2 text-center border-2 border-secondary/20">
                  <p className="font-[family-name:var(--font-label)] text-[10px] text-secondary uppercase font-bold mb-2">Risk Alpha</p>
                  <p className="text-3xl font-extrabold text-on-secondary-container tracking-tighter font-[family-name:var(--font-headline)]">
                    {riskAlpha !== null ? riskAlpha.toFixed(3) : "--"}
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

function NodeCard({ node }: { node: MCTSNodeData }) {
  const hasScore = node.score !== undefined;
  return (
    <div className={`p-4 rounded-xl border-2 transition-all ${
      node.pruned ? "border-outline-variant/20 opacity-50 bg-surface-container" :
      hasScore && node.score! >= 0.55 ? "border-primary/30 bg-primary-container/10" :
      "border-outline-variant/10 bg-surface-container-lowest"}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="bg-tertiary-container text-on-tertiary-container px-2 py-0.5 rounded text-[10px] font-bold font-[family-name:var(--font-label)]">
          D{node.depth}
        </span>
        <span className="text-[10px] text-on-surface-variant font-mono">{node.id.slice(0, 8)}</span>
        {node.pruned && (
          <span className="bg-secondary/20 text-secondary px-2 py-0.5 rounded text-[10px] font-bold font-[family-name:var(--font-label)] ml-auto">PRUNED</span>
        )}
        {node.hasChildren && !node.pruned && (
          <span className="bg-primary/10 text-primary px-2 py-0.5 rounded text-[10px] font-bold font-[family-name:var(--font-label)] ml-auto">EXPANDED</span>
        )}
      </div>
      <p className="text-sm text-on-surface mb-3 leading-relaxed">
        {node.summary.slice(0, 120)}{node.summary.length > 120 ? "..." : ""}
      </p>
      {hasScore ? (
        <div className="space-y-2">
          <ScoreBar label="EV" value={node.score!} />
          {node.floor !== undefined && <ScoreBar label="Floor" value={node.floor} />}
          {node.pSuccess !== undefined && <ScoreBar label="P(✓)" value={node.pSuccess} />}
        </div>
      ) : !node.pruned ? (
        <TypingIndicator label="Evaluating..." />
      ) : null}
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] font-bold text-on-surface-variant font-[family-name:var(--font-label)] w-10">{label}</span>
      <div className="flex-1 h-2 bg-surface-container-highest rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${value * 100}%`, backgroundColor: scoreColor(value) }} />
      </div>
      <span className="text-[10px] font-bold font-[family-name:var(--font-label)] w-10 text-right" style={{ color: scoreColor(value) }}>
        {(value * 100).toFixed(0)}%
      </span>
    </div>
  );
}
