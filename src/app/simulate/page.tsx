"use client";

import type { User } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import styles from "./styles.module.css";

const API_BASE =
  process.env.NEXT_PUBLIC_QUAL_API_BASE ?? "http://127.0.0.1:8000";

// ── Types ──────────────────────────────────────────────────────────────────

type RunStatus = "idle" | "running" | "done" | "error";

interface ChatMsg {
  kind: "msg";
  id: number;
  speaker: string;
  text: string;
  ts: number;
}

interface SysItem {
  kind: "sys";
  id: number;
  type: "stage" | "monitor" | "failed" | "synthesis" | "error" | "info";
  text: string;
  confidence?: number;
  reached?: boolean;
  ts: number;
}

type FeedItem = ChatMsg | SysItem;

interface ChatSessionRow {
  id: string;
  scenario: string;
  goal: string | null;
  created_at: string;
  updated_at: string;
}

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

// ── Agent colour palette ───────────────────────────────────────────────────

const PALETTE = [
  { accent: "#60a5fa", dim: "rgba(96,165,250,0.12)" },
  { accent: "#a78bfa", dim: "rgba(167,139,250,0.12)" },
  { accent: "#34d399", dim: "rgba(52,211,153,0.12)" },
  { accent: "#fbbf24", dim: "rgba(251,191,36,0.12)" },
  { accent: "#f472b6", dim: "rgba(244,114,182,0.12)" },
  { accent: "#22d3ee", dim: "rgba(34,211,238,0.12)" },
  { accent: "#86efac", dim: "rgba(134,239,172,0.12)" },
  { accent: "#fb923c", dim: "rgba(251,146,60,0.12)" },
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

function scoreColorClass(score: number) {
  if (score >= 0.65) return styles.scoreBarEmerald;
  if (score >= 0.38) return styles.scoreBarAmber;
  return styles.scoreBarRose;
}

function scoreTextColor(score: number) {
  if (score >= 0.65) return "#34d399";
  if (score >= 0.38) return "#fbbf24";
  return "#f87171";
}

// ── Sub-components ─────────────────────────────────────────────────────────

function StatusChip({ label, status }: { label: string; status: RunStatus }) {
  const cls = {
    idle: styles.chipIdle,
    running: styles.chipRunning,
    done: styles.chipDone,
    error: styles.chipError,
  }[status];

  return (
    <div className={`${styles.chip} ${cls}`}>
      <span
        className={`${styles.chipDot} ${status === "running" ? styles.chipDotPulse : ""}`}
      />
      {label}
      {status === "done" ? " · ✓" : status === "error" ? " · ✗" : ""}
    </div>
  );
}

function ScoreRow({
  label,
  value,
  colorClass,
  textColor,
}: {
  label: string;
  value: number;
  colorClass: string;
  textColor: string;
}) {
  return (
    <div className={styles.scoreRow}>
      <span className={styles.scoreLabel}>{label}</span>
      <div className={styles.scoreBar}>
        <div
          className={`${styles.scoreBarFill} ${colorClass}`}
          style={{ width: `${value * 100}%` }}
        />
      </div>
      <span className={styles.scoreValue} style={{ color: textColor }}>
        {(value * 100).toFixed(0)}%
      </span>
    </div>
  );
}

function NodeCard({ node }: { node: MCTSNodeData }) {
  const hasScore = node.score !== undefined;
  const cardCls = [
    styles.nodeCard,
    node.pruned ? styles.nodeCardPruned : "",
    !node.pruned && hasScore && node.score! >= 0.55 ? styles.nodeCardGood : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cardCls}>
      <div className={styles.nodeHeader}>
        <span className={styles.nodeDepthBadge}>D{node.depth}</span>
        <span className={styles.nodeId}>{node.id.slice(0, 8)}</span>
        {node.pruned && (
          <span className={styles.nodePrunedBadge}>PRUNED</span>
        )}
        {node.hasChildren && !node.pruned && (
          <span className={styles.nodeExpandedBadge}>EXPANDED</span>
        )}
      </div>

      <div className={styles.nodeSummary}>
        {node.summary.slice(0, 110)}
        {node.summary.length > 110 ? "…" : ""}
      </div>

      {hasScore ? (
        <div className={styles.nodeScores}>
          <ScoreRow
            label="EV"
            value={node.score!}
            colorClass={scoreColorClass(node.score!)}
            textColor={scoreTextColor(node.score!)}
          />
          {node.floor !== undefined && (
            <ScoreRow
              label="Floor"
              value={node.floor}
              colorClass={scoreColorClass(node.floor)}
              textColor={scoreTextColor(node.floor)}
            />
          )}
          {node.pSuccess !== undefined && (
            <ScoreRow
              label="P(✓)"
              value={node.pSuccess}
              colorClass={styles.scoreBarViolet}
              textColor="#a78bfa"
            />
          )}
        </div>
      ) : !node.pruned ? (
        <div className={styles.waitingMsg} style={{ padding: "4px 0" }}>
          <div className={styles.typingDots}>
            <span />
            <span />
            <span />
          </div>
          <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
            Evaluating…
          </span>
        </div>
      ) : null}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

export default function SimulatePage() {
  // Form state
  const [scenario, setScenario] = useState("");
  const [goal, setGoal] = useState("");
  const [budget, setBudget] = useState(6);

  // Run status
  const [overallStatus, setOverallStatus] = useState<RunStatus>("idle");
  const [qualStatus, setQualStatus] = useState<RunStatus>("idle");
  const [mctsStatus, setMctsStatus] = useState<RunStatus>("idle");

  // Dialogue feed — interleaved messages + system events, chronological
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [agentRoster, setAgentRoster] = useState<string[]>([]);
  const feedRef = useRef<HTMLDivElement>(null);
  /** Snapshot of feed for persisting after qualitative run completes (avoids stale React state in SSE handler). */
  const feedSnapshotRef = useRef<FeedItem[]>([]);

  const supabase = useMemo(() => {
    try {
      return createBrowserSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authBanner, setAuthBanner] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      setAuthUser(session?.user ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "auth") {
      setAuthError("Could not complete sign-in.");
      window.history.replaceState({}, "", "/simulate");
    }
  }, []);

  // MCTS state
  const [nodes, setNodes] = useState<MCTSNodeData[]>([]);
  const [recommendation, setRecommendation] = useState("");
  const nodesRef = useRef<HTMLDivElement>(null);
  const mctsNodesSnapshotRef = useRef<MCTSNodeData[]>([]);

  const [historySessions, setHistorySessions] = useState<ChatSessionRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyErr, setHistoryErr] = useState<string | null>(null);

  // Refs for closure-safe done-checks
  const qualDoneRef = useRef(false);
  const mctsDoneRef = useRef(false);
  const goalRef = useRef("");
  const feedIdRef = useRef(0);

  function nextId() {
    return ++feedIdRef.current;
  }

  function scrollToBottom(ref: React.RefObject<HTMLDivElement | null>) {
    setTimeout(() => {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    }, 40);
  }

  function setMctsNodes(updater: (prev: MCTSNodeData[]) => MCTSNodeData[]) {
    setNodes((prev) => {
      const next = updater(prev);
      mctsNodesSnapshotRef.current = next;
      return next;
    });
  }

  async function loadHistorySessions() {
    if (!supabase || !authUser) return;
    setHistoryLoading(true);
    setHistoryErr(null);
    const { data, error } = await supabase
      .from("chat_sessions")
      .select("id, scenario, goal, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(25);
    setHistoryLoading(false);
    if (error) {
      setHistoryErr(error.message);
      setHistorySessions([]);
      return;
    }
    setHistorySessions((data as ChatSessionRow[]) ?? []);
  }

  async function exportChatSessionJson(sessionId: string) {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("chat_messages")
      .select("seq, payload")
      .eq("session_id", sessionId)
      .order("seq", { ascending: true });
    if (error) {
      console.error("chat_messages export:", error.message);
      return;
    }
    const blob = new Blob([JSON.stringify(data ?? [], null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-session-${sessionId.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function pushFeed(item: FeedItem) {
    feedSnapshotRef.current = [...feedSnapshotRef.current, item];
    setFeed((prev) => [...prev, item]);
    scrollToBottom(feedRef);
  }

  function addMsg(speaker: string, text: string) {
    setAgentRoster((prev) =>
      prev.includes(speaker) ? prev : [...prev, speaker]
    );
    pushFeed({ kind: "msg", id: nextId(), speaker, text, ts: Date.now() });
  }

  function addSys(
    type: SysItem["type"],
    text: string,
    extra?: Partial<Pick<SysItem, "confidence" | "reached">>
  ) {
    pushFeed({
      kind: "sys",
      id: nextId(),
      type,
      text,
      ts: Date.now(),
      ...extra,
    });
  }

  function markDone(which: "qual" | "mcts") {
    if (which === "qual") qualDoneRef.current = true;
    if (which === "mcts") mctsDoneRef.current = true;
    const goalSet = goalRef.current.trim().length > 0;
    if (qualDoneRef.current && (!goalSet || mctsDoneRef.current)) {
      setOverallStatus("done");
    }
  }

  // ── Start both runs ───────────────────────────────────────────────────

  function startSimulation() {
    if (!scenario.trim()) return;

    goalRef.current = goal;
    qualDoneRef.current = false;
    mctsDoneRef.current = false;

    setOverallStatus("running");
    setQualStatus("running");
    setMctsStatus("idle");
    setFeed([]);
    feedSnapshotRef.current = [];
    setAgentRoster([]);
    setNodes([]);
    mctsNodesSnapshotRef.current = [];
    setRecommendation("");

    launchDialogue();
    if (goal.trim()) {
      setMctsStatus("running");
      launchMcts();
    }
  }

  // ── Dialogue (qualitative) ────────────────────────────────────────────

  async function launchDialogue() {
    const sb = supabase;
    let chatSessionId: string | null = null;
    let userId: string | null = null;

    if (sb) {
      const { data: { user } } = await sb.auth.getUser();
      userId = user?.id ?? null;
    }

    try {
      const res = await fetch(`${API_BASE}/qualitative/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: scenario }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { run_id } = await res.json();

      if (sb && userId) {
        const { data: sessionRow, error: sessionErr } = await sb
          .from("chat_sessions")
          .insert({
            user_id: userId,
            scenario: scenario.trim(),
            goal: goal.trim() || null,
            qual_run_id: run_id,
          })
          .select("id")
          .single();
        if (sessionErr) {
          console.error("chat_sessions insert:", sessionErr.message);
        } else if (sessionRow) {
          chatSessionId = sessionRow.id;
        }
      }

      const es = new EventSource(
        `${API_BASE}/qualitative/runs/${run_id}/stream`
      );

      es.onmessage = async (e) => {
        const ev = JSON.parse(e.data);

        if (ev.event === "turn") {
          addMsg(ev.speaker, ev.text);
        } else if (ev.event === "stage") {
          // Skip the generic dialogue_start and monitor check stage events
          if (ev.stage !== "dialogue_start" && ev.stage !== "monitor") {
            addSys("stage", ev.message);
          }
        } else if (ev.event === "monitor") {
          addSys("monitor", ev.reason, {
            confidence: ev.confidence,
            reached: ev.reached,
          });
        } else if (ev.event === "attempt_failed") {
          addSys("failed", ev.what_failed ?? "Attempt failed — retrying…");
        } else if (ev.event === "synthesis") {
          addSys("synthesis", ev.message);
        } else if (ev.event === "complete") {
          es.close();
          setQualStatus("done");
          markDone("qual");

          if (sb && chatSessionId && feedSnapshotRef.current.length > 0) {
            const rows = feedSnapshotRef.current.map((item, seq) => ({
              session_id: chatSessionId,
              seq,
              payload: item as unknown as Record<string, unknown>,
            }));
            const { error: msgErr } = await sb
              .from("chat_messages")
              .insert(rows);
            if (msgErr) {
              console.error("chat_messages insert:", msgErr.message);
            }
          }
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

  // ── MCTS (strategy search) ────────────────────────────────────────────

  async function launchMcts() {
    try {
      const res = await fetch(`${API_BASE}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, seed: scenario, budget }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { run_id } = await res.json();

      const es = new EventSource(`${API_BASE}/runs/${run_id}/stream`);

      es.onmessage = async (e) => {
        const ev = JSON.parse(e.data);

        if (ev.event === "node_explored") {
          setMctsNodes((prev) => [
            ...prev,
            { id: ev.node_id, depth: ev.depth, summary: ev.strategy_summary },
          ]);
          scrollToBottom(nodesRef);
        } else if (ev.event === "ensemble_complete") {
          setMctsNodes((prev) =>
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
        } else if (ev.event === "node_pruned") {
          setMctsNodes((prev) =>
            prev.map((n) =>
              n.id === ev.node_id ? { ...n, pruned: true } : n
            )
          );
        } else if (ev.event === "mcts_expand") {
          setMctsNodes((prev) =>
            prev.map((n) =>
              n.id === ev.parent_node_id ? { ...n, hasChildren: true } : n
            )
          );
        } else if (ev.event === "mcts_complete") {
          es.close();
          if (ev.recommendation) setRecommendation(ev.recommendation);
          setMctsStatus("done");
          markDone("mcts");
          const sb = supabase;
          if (sb && goalRef.current.trim()) {
            const {
              data: { user },
            } = await sb.auth.getUser();
            if (user) {
              const { error: saveErr } = await sb.from("saved_runs").insert({
                user_id: user.id,
                goal: goalRef.current.trim(),
                seed: scenario.trim(),
                result_json: {
                  mcts_run_id: run_id,
                  budget,
                  recommendation: ev.recommendation ?? null,
                  nodes: mctsNodesSnapshotRef.current,
                },
              });
              if (saveErr) console.error("saved_runs insert:", saveErr.message);
            }
          }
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

  // ── Reset ─────────────────────────────────────────────────────────────

  function reset() {
    setOverallStatus("idle");
    setQualStatus("idle");
    setMctsStatus("idle");
    setFeed([]);
    feedSnapshotRef.current = [];
    setAgentRoster([]);
    setNodes([]);
    mctsNodesSnapshotRef.current = [];
    setRecommendation("");
  }

  async function signInWithGoogle() {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthBanner(null);
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${origin}/auth/callback?next=/simulate`,
      },
    });
    setAuthBusy(false);
    if (error) setAuthError(error.message);
  }

  async function sendMagicLink() {
    if (!supabase || !authEmail.trim()) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthBanner(null);
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const { error } = await supabase.auth.signInWithOtp({
      email: authEmail.trim(),
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=/simulate`,
      },
    });
    setAuthBusy(false);
    if (error) {
      setAuthError(error.message);
      return;
    }
    setAuthBanner("Check your email for the sign-in link.");
  }

  async function signOut() {
    if (!supabase) return;
    setAuthBanner(null);
    setAuthError(null);
    await supabase.auth.signOut();
  }

  // ── Derived ───────────────────────────────────────────────────────────

  const isIdle = overallStatus === "idle";
  const hasGoal = goal.trim().length > 0;
  const msgCount = feed.filter((f) => f.kind === "msg").length;

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className={styles.app}>
      {/* ── Header ── */}
      <header className={styles.header}>
        <div className={styles.brand}>
          <div className={styles.brandMark}>S</div>
          <span className={styles.brandName}>Strategos</span>
          <span className={styles.brandSep} />
          <span className={styles.brandSub}>Simulation Engine</span>
        </div>

        <div className={styles.headerRight}>
          <div className={styles.authBar}>
            {!supabase ? (
              <span className={styles.authHint}>Supabase env not configured</span>
            ) : authUser ? (
              <>
                <span
                  className={styles.authUserEmail}
                  title={`${authUser.email} — dialogue is saved when a run completes`}
                >
                  {authUser.email}
                </span>
                <button
                  type="button"
                  className={styles.authOutBtn}
                  onClick={() => void signOut()}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.authGoogleBtn}
                  disabled={authBusy}
                  onClick={() => void signInWithGoogle()}
                  title="Sign in with Google"
                >
                  Google
                </button>
                <span className={styles.authSep} aria-hidden>
                  ·
                </span>
                <input
                  className={styles.authEmailInput}
                  type="email"
                  autoComplete="email"
                  placeholder="Email for chat logs"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                />
                <button
                  type="button"
                  className={styles.authLinkBtn}
                  disabled={authBusy || !authEmail.trim()}
                  onClick={() => void sendMagicLink()}
                >
                  {authBusy ? "…" : "Magic link"}
                </button>
              </>
            )}
            {authError ? (
              <span className={styles.authError}>{authError}</span>
            ) : null}
            {authBanner ? (
              <span className={styles.authOk}>{authBanner}</span>
            ) : null}
          </div>

          {authUser && supabase ? (
            <details
              className={styles.historyDetails}
              onToggle={(e) => {
                if (e.currentTarget.open) void loadHistorySessions();
              }}
            >
              <summary className={styles.historySummary}>Dialogues</summary>
              <div
                className={styles.historyPopover}
                role="region"
                aria-label="Saved dialogue sessions"
              >
                {historyLoading ? (
                  <p className={styles.historyMuted}>Loading…</p>
                ) : historyErr ? (
                  <p className={styles.historyErrText}>{historyErr}</p>
                ) : historySessions.length === 0 ? (
                  <p className={styles.historyMuted}>No saved sessions yet.</p>
                ) : (
                  <ul className={styles.historyList}>
                    {historySessions.map((row) => (
                      <li key={row.id} className={styles.historyRow}>
                        <div className={styles.historyRowMain}>
                          <span
                            className={styles.historyPreview}
                            title={row.scenario}
                          >
                            {row.scenario.length > 48
                              ? `${row.scenario.slice(0, 48)}…`
                              : row.scenario}
                          </span>
                          <span className={styles.historyMeta}>
                            {new Date(row.updated_at).toLocaleString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          className={styles.historyExportBtn}
                          onClick={() => void exportChatSessionJson(row.id)}
                        >
                          Export
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          ) : null}

          {!isIdle && (
            <>
              <div className={styles.statusChips}>
                <StatusChip label="Dialogue" status={qualStatus} />
                {hasGoal && (
                  <StatusChip label="Strategy" status={mctsStatus} />
                )}
              </div>
              <button className={styles.resetBtn} onClick={reset}>
                ← New
              </button>
            </>
          )}
        </div>
      </header>

      {/* ── Idle hero ── */}
      {isIdle && (
        <main className={styles.hero}>
          <div className={styles.heroContent}>
            <div className={styles.heroTitle}>
              <h1>
                What scenario would you
                <br />
                like to simulate?
              </h1>
              <p>
                Describe any business, negotiation, or strategic situation. The
                engine runs a live multi-agent dialogue and optional strategy
                tree search — simultaneously.
              </p>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  Scenario Description
                </label>
                <textarea
                  className={styles.fieldTextarea}
                  rows={4}
                  placeholder="e.g. A restaurant with a 3.2-star rating wants to become the top-rated spot in their city within 12 weeks. They have an $8k budget, 15 competitors, and strong foot traffic but mediocre online reviews…"
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value)}
                />
              </div>

              <div className={styles.formRow}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>
                    Strategic Objective
                    <span className={styles.fieldOptional}>
                      optional · enables strategy search
                    </span>
                  </label>
                  <input
                    className={styles.fieldInput}
                    type="text"
                    placeholder="Reach 4.5★ and #1 rank within 12 weeks"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                  />
                </div>

                {hasGoal && (
                  <div className={styles.budgetField}>
                    <label className={styles.fieldLabel}>Budget</label>
                    <div className={styles.budgetRow}>
                      <input
                        type="range"
                        className={styles.budgetSlider}
                        min={2}
                        max={20}
                        value={budget}
                        onChange={(e) => setBudget(Number(e.target.value))}
                      />
                      <span className={styles.budgetVal}>{budget}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              className={styles.runBtn}
              onClick={startSimulation}
              disabled={!scenario.trim()}
            >
              <span className={styles.runBtnIcon}>▶</span>
              Run Simulation
            </button>
          </div>
        </main>
      )}

      {/* ── Running / done output ── */}
      {!isIdle && (
        <div className={styles.outputWrapper}>
          <div className={styles.contextBar}>
            <span className={styles.contextText}>{scenario}</span>
          </div>

          <div
            className={`${styles.outputGrid} ${hasGoal ? styles.outputGridSplit : styles.outputGridFull}`}
          >
            {/* ── Dialogue panel ── */}
            <div
              className={`${styles.panel} ${hasGoal ? styles.dialoguePanelBorder : ""}`}
            >
              <div className={styles.panelHeader}>
                <span
                  className={`${styles.panelIcon} ${styles.panelIconBlue}`}
                >
                  ◉
                </span>
                <span className={styles.panelTitle}>Agent Dialogue</span>
                <span className={styles.panelCount}>
                  {msgCount} {msgCount === 1 ? "turn" : "turns"}
                </span>
              </div>

              <div className={styles.chatArea} ref={feedRef}>
                {feed.length === 0 && qualStatus === "running" && (
                  <div className={styles.waitingMsg}>
                    <div className={styles.typingDots}>
                      <span />
                      <span />
                      <span />
                    </div>
                    <span>Agents initializing…</span>
                  </div>
                )}

                {feed.map((item) => {
                  if (item.kind === "msg") {
                    const pal = agentPalette(item.speaker, agentRoster);
                    return (
                      <div
                        key={item.id}
                        className={styles.chatMessage}
                        style={
                          {
                            "--accent": pal.accent,
                            "--dim": pal.dim,
                          } as React.CSSProperties
                        }
                      >
                        <div className={styles.agentBadge}>
                          {initials(item.speaker)}
                        </div>
                        <div className={styles.messageBody}>
                          <div className={styles.messageSpeaker}>
                            {item.speaker}
                          </div>
                          <div className={styles.messageText}>{item.text}</div>
                        </div>
                      </div>
                    );
                  }

                  const s = item as SysItem;

                  if (s.type === "synthesis") {
                    return (
                      <div key={s.id} className={styles.synthesisCard}>
                        <div className={styles.synthesisLabel}>Synthesis</div>
                        <div className={styles.synthesisText}>{s.text}</div>
                      </div>
                    );
                  }

                  const sysCls = {
                    stage: styles.sysStage,
                    monitor: styles.sysMonitor,
                    failed: styles.sysFailed,
                    synthesis: styles.sysComplete,
                    error: styles.sysError,
                    info: styles.sysInfo,
                  }[s.type];

                  return (
                    <div
                      key={s.id}
                      className={`${styles.sysEvent} ${sysCls}`}
                    >
                      {s.type === "monitor" && s.confidence !== undefined && (
                        <div className={styles.monitorBar}>
                          <div
                            className={styles.monitorFill}
                            style={{ width: `${s.confidence * 100}%` }}
                          />
                        </div>
                      )}
                      {s.text}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── Strategy panel ── */}
            {hasGoal && (
              <div className={styles.panel}>
                <div className={styles.panelHeader}>
                  <span
                    className={`${styles.panelIcon} ${styles.panelIconViolet}`}
                  >
                    ⬡
                  </span>
                  <span className={styles.panelTitle}>Strategy Search</span>
                  <span className={styles.panelCount}>
                    {nodes.length} {nodes.length === 1 ? "node" : "nodes"}
                  </span>
                </div>

                <div className={styles.nodesArea} ref={nodesRef}>
                  {nodes.length === 0 && mctsStatus === "running" && (
                    <div className={styles.waitingMsg}>
                      <div className={styles.typingDots}>
                        <span />
                        <span />
                        <span />
                      </div>
                      <span>Building strategy tree…</span>
                    </div>
                  )}
                  {nodes.map((node) => (
                    <NodeCard key={node.id} node={node} />
                  ))}
                </div>

                {recommendation && (
                  <div className={styles.recommendation}>
                    <div className={styles.recLabel}>Recommendation</div>
                    <div className={styles.recText}>{recommendation}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
