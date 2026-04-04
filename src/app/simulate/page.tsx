"use client";

import { useRef, useState } from "react";

const API_BASE =
  process.env.NEXT_PUBLIC_QUAL_API_BASE ?? "http://127.0.0.1:8000";

type RunStatus = "idle" | "running" | "done" | "error";
type Mode = "mcts" | "qualitative";

interface LogEntry {
  type: "info" | "node" | "score" | "prune" | "complete" | "error" | "turn" | "stage" | "monitor";
  text: string;
  ts: number;
}

export default function SimulatePage() {
  const [mode, setMode] = useState<Mode>("mcts");

  // MCTS
  const [mctsGoal, setMctsGoal] = useState("");
  const [mctsSeed, setMctsSeed] = useState("");
  const [mctsBudget, setMctsBudget] = useState(6);
  const [mctsStatus, setMctsStatus] = useState<RunStatus>("idle");
  const [mctsLog, setMctsLog] = useState<LogEntry[]>([]);
  const mctsLogRef = useRef<HTMLDivElement>(null);

  // Qualitative
  const [qualSeed, setQualSeed] = useState("");
  const [qualStatus, setQualStatus] = useState<RunStatus>("idle");
  const [qualLog, setQualLog] = useState<LogEntry[]>([]);
  const qualLogRef = useRef<HTMLDivElement>(null);

  function appendLog(
    setter: React.Dispatch<React.SetStateAction<LogEntry[]>>,
    ref: React.RefObject<HTMLDivElement | null>,
    entry: LogEntry
  ) {
    setter((prev) => [...prev, entry]);
    setTimeout(() => {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    }, 30);
  }

  // ---------------------------------------------------------------------------
  // MCTS run
  // ---------------------------------------------------------------------------

  async function startMctsRun() {
    if (!mctsGoal.trim() || !mctsSeed.trim()) return;
    setMctsStatus("running");
    setMctsLog([]);

    const add = (entry: LogEntry) => appendLog(setMctsLog, mctsLogRef, entry);

    let runId: string;
    try {
      add({ type: "info", text: `Connecting to ${API_BASE}…`, ts: Date.now() });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${API_BASE}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: mctsGoal, seed: mctsSeed, budget: mctsBudget }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      const data = await res.json();
      runId = data.run_id;
      add({ type: "info", text: `Run started — ID: ${runId}`, ts: Date.now() });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      add({ type: "error", text: `Failed to start: ${msg}`, ts: Date.now() });
      add({ type: "error", text: `Is the backend running? Check: ${API_BASE}/health`, ts: Date.now() });
      setMctsStatus("error");
      return;
    }

    add({ type: "info", text: `Opening stream…`, ts: Date.now() });
    const evtSource = new EventSource(`${API_BASE}/runs/${runId}/stream`);

    evtSource.onopen = () => {
      add({ type: "info", text: `Stream connected.`, ts: Date.now() });
    };

    evtSource.onmessage = (e) => {
      const ev = JSON.parse(e.data);

      if (ev.event === "mcts_start") {
        add({ type: "info", text: `Search started — budget: ${ev.budget} nodes`, ts: ev.timestamp });
      } else if (ev.event === "node_explored") {
        add({ type: "node", text: `[Node] ${ev.node_id.slice(0, 8)} · depth ${ev.depth} — ${ev.strategy_summary.slice(0, 80)}…`, ts: ev.timestamp });
      } else if (ev.event === "ensemble_complete") {
        add({ type: "score", text: `[Score] ${ev.node_id.slice(0, 8)} · EV=${ev.mean_score.toFixed(3)} floor=${ev.floor_score.toFixed(3)} p=${(ev.p_success * 100).toFixed(0)}% robust=${ev.robustness_index.toFixed(3)}`, ts: ev.timestamp });
      } else if (ev.event === "node_pruned") {
        add({ type: "prune", text: `[Pruned] ${ev.node_id.slice(0, 8)} — ${ev.reason}`, ts: ev.timestamp });
      } else if (ev.event === "mcts_expand") {
        add({ type: "info", text: `[Expand] ${ev.parent_node_id.slice(0, 8)} → ${ev.num_children} children`, ts: ev.timestamp });
      } else if (ev.event === "mcts_complete") {
        evtSource.close();
        add({ type: "complete", text: `[Done] explored=${ev.total_nodes_explored} pruned=${ev.total_nodes_pruned} best=${ev.best_node_id?.slice(0, 8) ?? "none"}`, ts: ev.timestamp });
        if (ev.recommendation) {
          add({ type: "complete", text: `[Recommendation] ${ev.recommendation}`, ts: ev.timestamp });
        }
        setMctsStatus("done");
      }
    };

    evtSource.onerror = () => {
      evtSource.close();
      add({ type: "error", text: `Stream error — connection lost.`, ts: Date.now() });
      setMctsStatus("error");
    };
  }

  // ---------------------------------------------------------------------------
  // Qualitative run
  // ---------------------------------------------------------------------------

  async function startQualRun() {
    if (!qualSeed.trim()) return;
    setQualStatus("running");
    setQualLog([]);

    const add = (entry: LogEntry) => appendLog(setQualLog, qualLogRef, entry);

    let runId: string;
    try {
      add({ type: "info", text: `Connecting to ${API_BASE}…`, ts: Date.now() });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${API_BASE}/qualitative/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: qualSeed }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      const data = await res.json();
      runId = data.run_id;
      add({ type: "info", text: `Run started — ID: ${runId}`, ts: Date.now() });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      add({ type: "error", text: `Failed to start: ${msg}`, ts: Date.now() });
      add({ type: "error", text: `Is the backend running? Check: ${API_BASE}/health`, ts: Date.now() });
      setQualStatus("error");
      return;
    }

    add({ type: "info", text: `Opening stream…`, ts: Date.now() });
    const evtSource = new EventSource(`${API_BASE}/qualitative/runs/${runId}/stream`);

    evtSource.onopen = () => {
      add({ type: "info", text: `Stream connected. Waiting for events…`, ts: Date.now() });
    };

    evtSource.onmessage = (e) => {
      const ev = JSON.parse(e.data);

      if (ev.event === "turn") {
        add({ type: "turn", text: `[${ev.speaker}] ${ev.text}`, ts: ev.timestamp });
      } else if (ev.event === "stage") {
        add({ type: "stage", text: `[Stage: ${ev.stage}] ${ev.message}`, ts: ev.timestamp });
      } else if (ev.event === "monitor") {
        add({ type: "monitor", text: `[Monitor] reached=${ev.reached} confidence=${(ev.confidence * 100).toFixed(0)}% — ${ev.reason}`, ts: ev.timestamp });
      } else if (ev.event === "attempt_failed") {
        add({ type: "error", text: `[Attempt ${ev.attempt_id} failed] ${ev.what_failed}`, ts: ev.timestamp });
      } else if (ev.event === "synthesis") {
        add({ type: "complete", text: `[Synthesis] ${ev.message}`, ts: ev.timestamp });
      } else if (ev.event === "complete") {
        evtSource.close();
        add({ type: "complete", text: `[Done] run_id=${ev.run_id}`, ts: ev.timestamp });
        setQualStatus("done");
      }
    };

    evtSource.onerror = (e) => {
      evtSource.close();
      add({ type: "error", text: `Stream error — connection lost (${JSON.stringify(e)})`, ts: Date.now() });
      setQualStatus("error");
    };
  }

  const logColor: Record<LogEntry["type"], string> = {
    info: "#94a3b8",
    node: "#60a5fa",
    score: "#34d399",
    prune: "#f87171",
    complete: "#a78bfa",
    error: "#f87171",
    turn: "#e2e8f0",
    stage: "#fbbf24",
    monitor: "#34d399",
  };

  return (
    <div style={{ backgroundColor: "#0b0f1a", minHeight: "100vh", color: "#e2e8f0", fontFamily: "monospace" }}>
      {/* Header */}
      <div style={{ borderBottom: "1px solid #1e293b", padding: "12px 24px", display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ color: "#10b981", fontWeight: "bold", letterSpacing: 4, fontSize: 14 }}>STRATEGOS</span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {(["mcts", "qualitative"] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "1px solid #1e293b",
                background: mode === m ? "#1e293b" : "transparent",
                color: mode === m ? "#60a5fa" : "#64748b",
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              {m === "mcts" ? "Strategy Search" : "Dialogue Sim"}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "24px 16px" }}>
        {mode === "mcts" && (
          <div>
            <h2 style={{ color: "#60a5fa", fontSize: 14, marginBottom: 16 }}>MCTS Strategy Search</h2>

            {/* Inputs */}
            <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
              <div>
                <label style={{ fontSize: 11, color: "#64748b", display: "block", marginBottom: 4 }}>OBJECTIVE</label>
                <textarea
                  rows={2}
                  style={{ width: "100%", background: "#0f172a", border: "1px solid #1e293b", color: "#e2e8f0", padding: "8px 10px", borderRadius: 6, fontSize: 13, resize: "vertical", boxSizing: "border-box" }}
                  placeholder="Become the top-rated restaurant in downtown…"
                  value={mctsGoal}
                  onChange={(e) => setMctsGoal(e.target.value)}
                  disabled={mctsStatus === "running"}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: "#64748b", display: "block", marginBottom: 4 }}>MARKET CONTEXT</label>
                <textarea
                  rows={3}
                  style={{ width: "100%", background: "#0f172a", border: "1px solid #1e293b", color: "#e2e8f0", padding: "8px 10px", borderRadius: 6, fontSize: 13, resize: "vertical", boxSizing: "border-box" }}
                  placeholder="We have 15 competitors, current rating 3.2, budget $8k…"
                  value={mctsSeed}
                  onChange={(e) => setMctsSeed(e.target.value)}
                  disabled={mctsStatus === "running"}
                />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div>
                  <label style={{ fontSize: 11, color: "#64748b", display: "block", marginBottom: 4 }}>BUDGET (nodes)</label>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    style={{ background: "#0f172a", border: "1px solid #1e293b", color: "#e2e8f0", padding: "6px 10px", borderRadius: 6, fontSize: 13, width: 80 }}
                    value={mctsBudget}
                    onChange={(e) => setMctsBudget(Number(e.target.value))}
                    disabled={mctsStatus === "running"}
                  />
                </div>
                <button
                  onClick={startMctsRun}
                  disabled={mctsStatus === "running" || !mctsGoal.trim() || !mctsSeed.trim()}
                  style={{
                    marginTop: 16,
                    padding: "8px 20px",
                    background: mctsStatus === "running" ? "#1e3a2f" : "#065f46",
                    color: "#a7f3d0",
                    border: "1px solid #10b981",
                    borderRadius: 6,
                    cursor: mctsStatus === "running" ? "not-allowed" : "pointer",
                    fontSize: 13,
                    fontWeight: "bold",
                    opacity: (!mctsGoal.trim() || !mctsSeed.trim()) ? 0.4 : 1,
                  }}
                >
                  {mctsStatus === "running" ? "◈ Running…" : "▶ Run MCTS"}
                </button>
                {mctsStatus === "done" && <span style={{ color: "#34d399", fontSize: 13 }}>✓ Complete</span>}
                {mctsStatus === "error" && <span style={{ color: "#f87171", fontSize: 13 }}>✗ Error</span>}
              </div>
            </div>

            {/* Log */}
            <div style={{ fontSize: 11, color: "#475569", marginBottom: 6 }}>
              LIVE LOG — {mctsLog.length} events
            </div>
            <div
              ref={mctsLogRef}
              style={{
                background: "#070a13",
                border: "1px solid #1e293b",
                borderRadius: 8,
                padding: "12px 14px",
                height: 420,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              {mctsLog.length === 0 ? (
                <span style={{ color: "#334155", fontSize: 12 }}>Events will stream here once you run MCTS…</span>
              ) : (
                mctsLog.map((entry, i) => (
                  <div key={i} style={{ fontSize: 12, color: logColor[entry.type], lineHeight: 1.5, wordBreak: "break-word" }}>
                    {entry.text}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {mode === "qualitative" && (
          <div>
            <h2 style={{ color: "#818cf8", fontSize: 14, marginBottom: 16 }}>Dialogue Simulation</h2>

            {/* Inputs */}
            <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
              <div>
                <label style={{ fontSize: 11, color: "#64748b", display: "block", marginBottom: 4 }}>SCENARIO</label>
                <textarea
                  rows={5}
                  style={{ width: "100%", background: "#0f172a", border: "1px solid #1e293b", color: "#e2e8f0", padding: "8px 10px", borderRadius: 6, fontSize: 13, resize: "vertical", boxSizing: "border-box" }}
                  placeholder="Describe the situation, parties involved, and desired outcome…"
                  value={qualSeed}
                  onChange={(e) => setQualSeed(e.target.value)}
                  disabled={qualStatus === "running"}
                />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <button
                  onClick={startQualRun}
                  disabled={qualStatus === "running" || !qualSeed.trim()}
                  style={{
                    padding: "8px 20px",
                    background: qualStatus === "running" ? "#1e1a3f" : "#1e1b4b",
                    color: "#c7d2fe",
                    border: "1px solid #4f46e5",
                    borderRadius: 6,
                    cursor: qualStatus === "running" ? "not-allowed" : "pointer",
                    fontSize: 13,
                    fontWeight: "bold",
                    opacity: !qualSeed.trim() ? 0.4 : 1,
                  }}
                >
                  {qualStatus === "running" ? "◈ Simulating…" : "▶ Run Dialogue Sim"}
                </button>
                {qualStatus === "done" && <span style={{ color: "#34d399", fontSize: 13 }}>✓ Complete</span>}
                {qualStatus === "error" && <span style={{ color: "#f87171", fontSize: 13 }}>✗ Error</span>}
              </div>
            </div>

            {/* Log */}
            <div style={{ fontSize: 11, color: "#475569", marginBottom: 6 }}>
              LIVE LOG — {qualLog.length} events
            </div>
            <div
              ref={qualLogRef}
              style={{
                background: "#070a13",
                border: "1px solid #1e293b",
                borderRadius: 8,
                padding: "12px 14px",
                height: 420,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              {qualLog.length === 0 ? (
                <span style={{ color: "#334155", fontSize: 12 }}>Events will stream here once you run the dialogue simulation…</span>
              ) : (
                qualLog.map((entry, i) => (
                  <div key={i} style={{ fontSize: 12, color: logColor[entry.type], lineHeight: 1.5, wordBreak: "break-word" }}>
                    {entry.text}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
