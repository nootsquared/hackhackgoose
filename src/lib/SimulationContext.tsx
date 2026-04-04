"use client";

/**
 * SimulationContext — global simulation state that survives tab navigation.
 *
 * The SSE EventSource lives here so it is NOT torn down when the user
 * navigates from /simulate to /repository or /analytics.  The simulate page
 * reads all state from this context and the TopNav reads runStatus to show
 * the "running" indicator.
 */

import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useCallback,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { GraphEdge } from "@/components/SimulateGraph3D";
import type { ChatMessage } from "@/components/SimulateGraph2D";

// ── Types ──────────────────────────────────────────────────────────────────

export type RunStatus = "idle" | "running" | "done" | "error";
export type Phase     = "idle" | "active";

export interface UploadedFile {
  name:     string;
  size:     number;
  content:  string;
  mimeType: string;
}

export interface TermLine {
  id:      number;
  type:    "turn" | "stage" | "monitor" | "synthesis" | "error" | "info";
  text:    string;
  ts:      number;
  speaker?: string;
}

interface AgentInfo {
  lastText:  string;
  count:     number;
  clusterId: string;
}

interface SimCtxValue {
  // ── State ────────────────────────────────────────────────────────────────
  phase:        Phase;
  runStatus:    RunStatus;
  scenario:     string;
  files:        UploadedFile[];
  termLines:    TermLine[];
  agentRoster:  string[];
  stageHistory: { id: string; label: string }[];
  graphEdges:   GraphEdge[];
  chatMessages: ChatMessage[];

  // Exposed refs so the simulate page can pass them to buildGraph
  agentTurnsRef: React.MutableRefObject<Map<string, AgentInfo>>;
  synthIdsRef:   React.MutableRefObject<Set<string>>;

  // ── Actions ──────────────────────────────────────────────────────────────
  setScenario:      (s: string) => void;
  setFiles:         Dispatch<SetStateAction<UploadedFile[]>>;
  startSimulation:  () => Promise<void>;
  stopSimulation:   () => void;
  resetSimulation:  () => void;

  // Internal helpers also used by the simulate page
  pushTerm:    (type: TermLine["type"], text: string, speaker?: string) => void;
  upsertAgent: (speaker: string, text: string) => void;
  addStage:    (id: string, label: string) => void;
}

const SimulationContext = createContext<SimCtxValue | null>(null);

const API_BASE =
  typeof process !== "undefined"
    ? process.env.NEXT_PUBLIC_QUAL_API_BASE ?? "http://127.0.0.1:8000"
    : "http://127.0.0.1:8000";

let _termId = 0;
function nid() { return ++_termId; }

// ── Provider ───────────────────────────────────────────────────────────────

export function SimulationProvider({ children }: { children: ReactNode }) {
  const [phase,        setPhase]     = useState<Phase>("idle");
  const [runStatus,    setRunStatus] = useState<RunStatus>("idle");
  const [scenario,     setScenario]  = useState("");
  const [files,        setFiles]     = useState<UploadedFile[]>([]);
  const [termLines,    setTermLines] = useState<TermLine[]>([]);
  const [agentRoster,  setRoster]   = useState<string[]>([]);
  const [stageHistory, setStages]   = useState<{ id: string; label: string }[]>([]);
  const [graphEdges,   setEdges]    = useState<GraphEdge[]>([]);
  const [chatMessages, setChats]    = useState<ChatMessage[]>([]);

  const agentTurnsRef    = useRef<Map<string, AgentInfo>>(new Map());
  const synthIdsRef      = useRef<Set<string>>(new Set());
  const lastSpeakerRef   = useRef<string | null>(null);
  const currentCluster   = useRef("agents");
  const esRef            = useRef<EventSource | null>(null);
  const activeScenario   = useRef("");   // stable copy for the SSE callback

  // ── Helpers ──────────────────────────────────────────────────────────────

  const pushTerm = useCallback(
    (type: TermLine["type"], text: string, speaker?: string) => {
      setTermLines(prev => [
        ...prev.slice(-399),
        { id: nid(), type, text, ts: Date.now(), speaker },
      ]);
    },
    [],
  );

  const upsertAgent = useCallback((speaker: string, text: string) => {
    const cid = currentCluster.current;
    const ex  = agentTurnsRef.current.get(speaker);
    agentTurnsRef.current.set(speaker, {
      lastText:  text,
      count:     (ex?.count ?? 0) + 1,
      clusterId: cid,
    });
    setRoster(prev => (prev.includes(speaker) ? prev : [...prev, speaker]));

    const last   = lastSpeakerRef.current;
    const fromId = `agent-${speaker}`;
    const toId   = last ? `agent-${last}` : null;

    setChats(prev => [
      ...prev.slice(-79),
      { id: nid(), fromId, toId, text, ts: Date.now() },
    ]);

    if (last && last !== speaker) {
      const key = `${fromId}->${toId}`;
      setEdges(prev => {
        if (prev.find(e => `${e.from}->${e.to}` === key))
          return prev.map(e => ({ ...e, active: `${e.from}->${e.to}` === key }));
        return [
          ...prev.map(e => ({ ...e, active: false })),
          { from: fromId, to: toId!, active: true },
        ];
      });
    }
    lastSpeakerRef.current = speaker;
  }, []);

  const addStage = useCallback((id: string, label: string) => {
    currentCluster.current = id;
    setStages(prev =>
      prev.find(s => s.id === id) ? prev : [...prev, { id, label }],
    );
  }, []);

  // ── Stop / Reset ──────────────────────────────────────────────────────────

  const stopSimulation = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    setRunStatus("idle");
    pushTerm("info", "Simulation stopped.");
  }, [pushTerm]);

  const resetSimulation = useCallback(() => {
    if (esRef.current) { esRef.current.close(); esRef.current = null; }
    setPhase("idle");
    setRunStatus("idle");
    setTermLines([]);
    setRoster([]);
    setStages([]);
    setEdges([]);
    setChats([]);
    agentTurnsRef.current.clear();
    lastSpeakerRef.current  = null;
    currentCluster.current  = "agents";
    synthIdsRef.current.clear();
    activeScenario.current  = "";
  }, []);

  // ── Start ──────────────────────────────────────────────────────────────────

  const startSimulation = useCallback(async () => {
    if (!scenario.trim()) return;

    activeScenario.current = scenario;

    setPhase("active");
    setRunStatus("running");
    setTermLines([]);
    setRoster([]);
    setStages([]);
    setEdges([]);
    setChats([]);
    agentTurnsRef.current.clear();
    lastSpeakerRef.current  = null;
    currentCluster.current  = "agents";
    synthIdsRef.current.clear();

    pushTerm("info", `Starting — ${scenario.length} chars`);

    try {
      const res = await fetch(`${API_BASE}/qualitative/runs`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ raw_text: scenario }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { run_id } = (await res.json()) as { run_id: string };
      pushTerm("info", `Run ${run_id} — streaming`);

      const es = new EventSource(`${API_BASE}/qualitative/runs/${run_id}/stream`);
      esRef.current = es;

      es.onmessage = async (e) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ev: Record<string, any> = JSON.parse(e.data);

        if (ev.event === "turn") {
          const t: string = ev.text;
          pushTerm("turn", t.slice(0, 160) + (t.length > 160 ? "…" : ""), ev.speaker as string);
          upsertAgent(ev.speaker as string, t);

        } else if (ev.event === "stage") {
          if (ev.stage !== "dialogue_start" && ev.stage !== "monitor") {
            pushTerm("stage", ev.message as string);
            addStage(
              (ev.stage as string) ?? `s-${Date.now()}`,
              (ev.message as string).slice(0, 38),
            );
          }

        } else if (ev.event === "monitor") {
          const conf =
            typeof ev.confidence === "number"
              ? ` (${(ev.confidence * 100).toFixed(0)}%)`
              : "";
          pushTerm("monitor", `${ev.reason as string}${conf}`);

        } else if (ev.event === "attempt_failed") {
          pushTerm("error", (ev.what_failed as string) ?? "retrying…");

        } else if (ev.event === "synthesis") {
          pushTerm("synthesis", ev.message as string);
          if (lastSpeakerRef.current)
            synthIdsRef.current.add(lastSpeakerRef.current);

        } else if (ev.event === "complete") {
          es.close();
          esRef.current = null;
          setRunStatus("done");
          pushTerm("info", "Simulation complete ✓");

          // Fetch the full result and save to store
          try {
            const resultRes = await fetch(
              `${API_BASE}/qualitative/runs/${run_id}/result`,
            );
            if (resultRes.ok) {
              const qualResult = await resultRes.json();
              const { saveRun } = await import("@/lib/runStore");
              await saveRun({
                id:          run_id,
                timestamp:   Date.now(),
                scenario:    activeScenario.current,
                context:     "",
                qualResult,
                qualSummary:
                  (qualResult.comparative_summary as { recommended_next_experiment?: string } | null)
                    ?.recommended_next_experiment ?? "",
              });
            }
          } catch {
            // Non-fatal — the simulation is done regardless
          }
        }
      };

      es.onerror = () => {
        es.close();
        esRef.current = null;
        pushTerm("error", "Stream disconnected");
        setRunStatus("error");
      };

    } catch (err) {
      pushTerm("error", err instanceof Error ? err.message : "Unknown error");
      setRunStatus("error");
    }
  }, [scenario, pushTerm, upsertAgent, addStage]);

  return (
    <SimulationContext.Provider
      value={{
        phase, runStatus, scenario, files, termLines,
        agentRoster, stageHistory, graphEdges, chatMessages,
        agentTurnsRef, synthIdsRef,
        setScenario, setFiles,
        startSimulation, stopSimulation, resetSimulation,
        pushTerm, upsertAgent, addStage,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useSimulation(): SimCtxValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) throw new Error("useSimulation must be used inside SimulationProvider");
  return ctx;
}
