"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import TopNav from "@/components/TopNav";
import styles from "./styles.module.css";
import { useSimulation } from "@/lib/SimulationContext";
import type { UploadedFile } from "@/lib/SimulationContext";
import type { GraphNode, GraphEdge, GraphCluster } from "@/components/SimulateGraph3D";

const SimulateGraph2D = dynamic(
  () => import("@/components/SimulateGraph2D"),
  { ssr: false, loading: () => <div style={{ flex: 1, background: "#0A0907" }} /> },
);

// ── Grouped terminal ──────────────────────────────────────────────────────

import type { TermLine } from "@/lib/SimulationContext";

type TermGroup =
  | { type: "turn"; speaker: string; lines: TermLine[]; ts: number }
  | { type: "system"; line: TermLine };

function groupTermLines(lines: TermLine[]): TermGroup[] {
  const groups: TermGroup[] = [];
  for (const line of lines) {
    if (line.type === "turn" && line.speaker) {
      const last = groups[groups.length - 1];
      if (last?.type === "turn" && last.speaker === line.speaker) {
        last.lines.push(line);
        last.ts = line.ts;
      } else {
        groups.push({ type: "turn", speaker: line.speaker, lines: [line], ts: line.ts });
      }
    } else {
      groups.push({ type: "system", line });
    }
  }
  return groups;
}

// ── Helpers ───────────────────────────────────────────────────────────────

function readFileAsText(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload  = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsText(file);
  });
}

function fmt(b: number) {
  if (b < 1024)    return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

function fileIcon(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf")                             return "📄";
  if (["md", "txt"].includes(ext))               return "📝";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "🖼";
  if (["csv", "xlsx"].includes(ext))             return "📊";
  if (ext === "json")                            return "{}";
  return "📎";
}

function fmtTs(ts: number) {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

// ── Graph helpers ─────────────────────────────────────────────────────────

function buildGraph(
  agentRoster:  string[],
  stageHistory: { id: string; label: string }[],
  agentTurns:   Map<string, { lastText: string; count: number; clusterId: string }>,
  edges:        GraphEdge[],
  synthIds:     Set<string>,
): { nodes: GraphNode[]; edges: GraphEdge[]; clusters: GraphCluster[] } {
  const nodes:    GraphNode[]    = [];
  const clusters: GraphCluster[] = [];

  for (const s of stageHistory) {
    clusters.push({ id: s.id, label: s.label, type: "stage" });
    nodes.push({ id: `stage-${s.id}`, type: "stage", label: s.label, clusterId: s.id });
  }
  for (const name of agentRoster) {
    const info = agentTurns.get(name);
    nodes.push({
      id:        `agent-${name}`,
      type:      synthIds.has(name) ? "synthesis" : "agent",
      label:     name,
      clusterId: info?.clusterId ?? "agents",
      lastText:  info?.lastText,
      turnCount: info?.count,
    });
  }
  if (agentRoster.length > 0 && !clusters.find(c => c.id === "agents")) {
    clusters.push({ id: "agents", label: "Agents", type: "agents" });
  }
  return { nodes, edges, clusters };
}

// ── Page ──────────────────────────────────────────────────────────────────

export default function SimulatePage() {
  const sim = useSimulation();

  const [isDragging,    setDrag]   = useState(false);
  const [geminiLoading, setGemini] = useState(false);

  const termRef     = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Derived graph data
  const { nodes, edges: derivedEdges } = buildGraph(
    sim.agentRoster,
    sim.stageHistory,
    sim.agentTurnsRef.current,
    sim.graphEdges,
    sim.synthIdsRef.current,
  );

  // Auto-scroll terminal when new lines arrive
  useEffect(() => {
    if (termRef.current) termRef.current.scrollTop = termRef.current.scrollHeight;
  }, [sim.termLines]);

  // ── File handling ─────────────────────────────────────────────────────

  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      const results: UploadedFile[] = [];
      for (const f of Array.from(list).slice(0, 10)) {
        try {
          results.push({
            name:     f.name,
            size:     f.size,
            content:  await readFileAsText(f),
            mimeType: f.type || "text/plain",
          });
        } catch { /* skip unreadable files */ }
      }
      sim.setFiles(prev => {
        const ex = new Set(prev.map(f => f.name));
        return [...prev, ...results.filter(r => !ex.has(r.name))];
      });
    },
    [sim],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDrag(false);
      if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    },
    [addFiles],
  );

  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files?.length) addFiles(e.target.files);
      e.target.value = "";
    },
    [addFiles],
  );

  // ── Claude scenario generation ────────────────────────────────────────

  const generateScenario = useCallback(async () => {
    if (!sim.files.length) return;
    setGemini(true);
    try {
      const res  = await fetch("/api/gemini", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          files: sim.files.map(f => ({
            name:     f.name,
            content:  f.content.slice(0, 8000),
            mimeType: f.mimeType,
          })),
        }),
      });
      const data = await res.json();
      sim.setScenario(data.scenario ?? `Error: ${data.error}`);
    } catch {
      sim.setScenario("Failed to reach Claude API. Check ANTHROPIC_API_KEY in .env.local.");
    } finally {
      setGemini(false);
    }
  }, [sim]);

  // ── Render ────────────────────────────────────────────────────────────

  const termGroups = groupTermLines(sim.termLines);

  return (
    <div className={styles.app}>
      <TopNav />

      <AnimatePresence mode="wait">

        {/* ── IDLE ──────────────────────────────────────────────────── */}
        {sim.phase === "idle" && (
          <motion.div
            key="idle"
            className={styles.idleStage}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.3 }}
          >
            <div className={styles.idleCenter}>
              <motion.p
                className={styles.idleHeadline}
                initial={{ y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.05 }}
              >
                What should we simulate?
              </motion.p>
              <motion.p
                className={styles.idleSub}
                initial={{ y: 8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.1 }}
              >
                Upload documents, let Vaultr synthesize a scenario, then watch a live
                multi-agent debate unfold.
              </motion.p>

              {/* Drop zone */}
              <motion.div
                className={`${styles.dropCard} ${isDragging ? styles.dragging : ""}`}
                initial={{ y: 14, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.14 }}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={handleDrop}
              >
                <div
                  className={styles.dropZone}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => e.key === "Enter" && fileInputRef.current?.click()}
                >
                  <div className={styles.dropIcon}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                      <polyline points="17 8 12 3 7 8"/>
                      <line x1="12" y1="3" x2="12" y2="15"/>
                    </svg>
                  </div>
                  <span className={styles.dropLabel}>
                    {isDragging ? "Drop to add" : "Drop files or click to browse"}
                  </span>
                  <span className={styles.dropSub}>
                    PDF · TXT · MD · JSON · CSV · images — up to 10 files
                  </span>
                </div>

                {sim.files.length > 0 && (
                  <div className={styles.fileList}>
                    {sim.files.map(f => (
                      <div key={f.name} className={styles.fileRow}>
                        <div className={styles.fileIcon}>{fileIcon(f.name)}</div>
                        <span className={styles.fileName}>{f.name}</span>
                        <span className={styles.fileSize}>{fmt(f.size)}</span>
                        <button
                          className={styles.fileRemove}
                          onClick={e => {
                            e.stopPropagation();
                            sim.setFiles(prev => prev.filter(x => x.name !== f.name));
                          }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.txt,.md,.json,.csv,.png,.jpg,.jpeg,.webp"
                style={{ display: "none" }}
                onChange={handleInput}
              />

              {/* Generated scenario */}
              <AnimatePresence>
                {(sim.scenario || geminiLoading) && (
                  <motion.div
                    className={styles.scenarioBlock}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.28 }}
                  >
                    <span className={styles.scenarioLabel}>Generated Scenario</span>
                    <textarea
                      className={styles.scenarioTextarea}
                      value={geminiLoading ? "Vaultr is reading your files…" : sim.scenario}
                      onChange={e => sim.setScenario(e.target.value)}
                      readOnly={geminiLoading}
                      placeholder="Scenario will appear here…"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Action buttons */}
              <motion.div
                className={styles.actionRow}
                initial={{ y: 8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.18 }}
              >
                <button
                  className={styles.btnClaude}
                  onClick={generateScenario}
                  disabled={sim.files.length === 0 || geminiLoading}
                >
                  {geminiLoading
                    ? <><div className={styles.spinner} /> Generating…</>
                    : <><VaultrIcon /> Generate with Vaultr</>}
                </button>

                <button
                  className={styles.btnRun}
                  onClick={sim.startSimulation}
                  disabled={!sim.scenario.trim() || geminiLoading}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5,3 19,12 5,21"/>
                  </svg>
                  Run Simulation
                </button>
              </motion.div>

              {/* Direct type */}
              {!sim.scenario && (
                <motion.p
                  style={{ fontSize: "0.72rem", color: "var(--ink-soft)", textAlign: "center" }}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3 }}
                >
                  or{" "}
                  <button
                    style={{
                      background: "none", border: "none", cursor: "pointer",
                      fontSize: "inherit", color: "var(--gold)",
                      textDecoration: "underline", padding: 0,
                    }}
                    onClick={() => sim.setScenario(" ")}
                  >
                    type a scenario directly
                  </button>
                </motion.p>
              )}
            </div>
          </motion.div>
        )}

        {/* ── ACTIVE ────────────────────────────────────────────────── */}
        {sim.phase === "active" && (
          <motion.div
            key="active"
            className={styles.activeStage}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
          >
            {/* 2D canvas — full left side */}
            <div className={styles.graphCanvas}>
              <SimulateGraph2D
                nodes={nodes}
                edges={derivedEdges}
                running={sim.runStatus === "running"}
                messages={sim.chatMessages}
              />
            </div>

            {/* Right sidebar */}
            <div className={styles.sidebar}>
              {/* Header */}
              <div className={styles.sidebarHeader}>
                <div className={styles.sidebarHeaderLeft}>
                  <span className={styles.sidebarTitle}>Meridian</span>
                  <span className={styles.sidebarStatus}>
                    <span className={`${styles.statusDot} ${styles[sim.runStatus]}`} />
                    {sim.runStatus === "running" ? "Running"
                      : sim.runStatus === "done"  ? "Complete"
                      : sim.runStatus === "error" ? "Error"
                      : "Ready"}
                  </span>
                </div>
                <div className={styles.sidebarHeaderRight}>
                  {sim.runStatus === "running" && (
                    <button className={styles.btnStop} onClick={sim.stopSimulation}>
                      <svg width="7" height="7" viewBox="0 0 7 7" fill="currentColor" aria-hidden>
                        <rect width="7" height="7" rx="1.5"/>
                      </svg>
                      Stop
                    </button>
                  )}
                  <button className={styles.btnReset} onClick={sim.resetSimulation}>
                    ← New
                  </button>
                </div>
              </div>

              {/* Terminal */}
              <div className={styles.terminalWrap}>
                <div className={styles.terminal}>
                  <div className={styles.termHeader}>
                    <div className={styles.termDots}>
                      <span className={styles.termDot} />
                      <span className={styles.termDot} />
                      <span className={styles.termDot} />
                    </div>
                    <span className={styles.termTitle}>simulation.log</span>
                  </div>
                  <div className={styles.termBody} ref={termRef}>
                    {termGroups.map((g, gi) => {
                      if (g.type === "turn") {
                        return (
                          <div key={`grp-${gi}-${g.ts}`} className={styles.termBlock}>
                            <div className={styles.termBlockHeader}>
                              <span className={styles.termBlockSpeaker}>
                                {g.speaker.replace(/_/g, " ")}
                              </span>
                              <span className={styles.termBlockTs}>{fmtTs(g.ts)}</span>
                            </div>
                            {g.lines.map(l => (
                              <div key={l.id} className={styles.termBlockMsg}>
                                {l.text}
                              </div>
                            ))}
                          </div>
                        );
                      }
                      return (
                        <div
                          key={g.line.id}
                          className={`${styles.termLine} ${styles[g.line.type] ?? ""}`}
                        >
                          <span className={styles.termLineTs}>[{fmtTs(g.line.ts)}]</span>
                          {" "}{g.line.text}
                        </div>
                      );
                    })}
                    {sim.runStatus === "running" && (
                      <div className={styles.termLine}>
                        <span className={styles.termCursor} />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Scenario / file panel */}
              <div className={styles.scenarioPanel}>
                <div className={styles.scenarioPanelCard}>
                  <div className={styles.scenarioPanelHeader}>
                    <span className={styles.scenarioPanelTitle}>
                      {sim.files.length > 0
                        ? `${sim.files.length} file${sim.files.length !== 1 ? "s" : ""}`
                        : "Scenario"}
                    </span>
                  </div>
                  {sim.files.length > 0 && (
                    <div className={styles.scenarioPanelFiles}>
                      {sim.files.map(f => (
                        <span key={f.name} className={styles.fileChip}>
                          {fileIcon(f.name)} {f.name.slice(0, 14)}{f.name.length > 14 ? "…" : ""}
                        </span>
                      ))}
                    </div>
                  )}
                  {sim.scenario && (
                    <div className={styles.scenarioPanelText}>{sim.scenario}</div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}

function VaultrIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" opacity="0.85"/>
      <path d="M7 11V7a5 5 0 0 1 10 0v4" opacity="0.85"/>
    </svg>
  );
}
