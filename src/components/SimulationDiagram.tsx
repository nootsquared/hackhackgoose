"use client";

import { useEffect, useRef } from "react";

// ── Canvas logical dimensions ──────────────────────────────────────────────
const CW = 1100;
const CH = 520;
const CYCLE = 26; // seconds per full animation loop

// ── Color tokens ──────────────────────────────────────────────────────────
const C = {
  bg:         "#F5F0E8",
  ink:        "#0D0B08",
  inkSoft:    "#6B6460",
  inkFaint:   "#B8B3AE",
  gold:       "#8C6A3A",
  goldLight:  "#C9913A",
  muted:      "#DAD4CB",
  nodeFill:   "rgba(13,11,8,0.05)",
  nodeActive: "rgba(13,11,8,0.09)",
  nodeDone:   "rgba(140,106,58,0.12)",
  edgeDim:    "rgba(13,11,8,0.08)",
  edgeActive: "rgba(13,11,8,0.22)",
} as const;

// ── Node & edge data ───────────────────────────────────────────────────────

type NodeState = "hidden" | "idle" | "active" | "pruned" | "done";

interface NodeDef {
  id: string;
  x: number;
  y: number;
  label: string;
  sub: string;
  r: number;
  group?: "input" | "v1" | "v2" | "v3" | "output";
}

const NODES: NodeDef[] = [
  // ── Input pipeline
  { id: "brand",    x: 70,  y: CH / 2,        label: "Brand",    sub: "Context",       r: 30, group: "input" },
  { id: "compiler", x: 200, y: CH / 2,        label: "Compiler", sub: "Scenario Eng.", r: 24, group: "input" },

  // ── Variant headers
  { id: "v1", x: 350, y: 95,       label: "Direct",  sub: "& Bold",   r: 22, group: "v1" },
  { id: "v2", x: 350, y: CH / 2,   label: "Empathy", sub: "‑Led",     r: 22, group: "v2" },
  { id: "v3", x: 350, y: CH - 95,  label: "Proof",   sub: "‑Based",   r: 22, group: "v3" },

  // ── V1 personas
  { id: "p1a", x: 490, y: 38,  label: "Alex",   sub: "",  r: 19, group: "v1" },
  { id: "p1b", x: 490, y: 95,  label: "Jordan", sub: "",  r: 19, group: "v1" },
  { id: "p1c", x: 490, y: 152, label: "Sam",    sub: "",  r: 19, group: "v1" },

  // ── V2 personas (pruned)
  { id: "p2a", x: 490, y: CH / 2 - 52, label: "Maria", sub: "", r: 19, group: "v2" },
  { id: "p2b", x: 490, y: CH / 2,      label: "Chen",  sub: "", r: 19, group: "v2" },
  { id: "p2c", x: 490, y: CH / 2 + 52, label: "Pat",   sub: "", r: 19, group: "v2" },

  // ── V3 personas
  { id: "p3a", x: 490, y: CH - 152, label: "Taylor", sub: "", r: 19, group: "v3" },
  { id: "p3b", x: 490, y: CH - 95,  label: "Morgan", sub: "", r: 19, group: "v3" },
  { id: "p3c", x: 490, y: CH - 38,  label: "Casey",  sub: "", r: 19, group: "v3" },

  // ── Output pipeline
  { id: "monitor",   x: 645, y: CH / 2, label: "Monitor",   sub: "Sentinel",    r: 26, group: "output" },
  { id: "synthesis", x: 800, y: CH / 2, label: "Synthesis", sub: "Compare",     r: 26, group: "output" },
  { id: "playbook",  x: 980, y: CH / 2, label: "Playbook",  sub: "Final Plan",  r: 34, group: "output" },
];

const NODE_MAP = new Map<string, NodeDef>(NODES.map((n) => [n.id, n]));

const ALL_EDGES: [string, string][] = [
  ["brand", "compiler"],
  ["compiler", "v1"], ["compiler", "v2"], ["compiler", "v3"],
  ["v1", "p1a"], ["v1", "p1b"], ["v1", "p1c"],
  ["p1a", "p1b"], ["p1b", "p1c"], ["p1a", "p1c"],
  ["v2", "p2a"], ["v2", "p2b"], ["v2", "p2c"],
  ["p2a", "p2b"], ["p2b", "p2c"],
  ["v3", "p3a"], ["v3", "p3b"], ["v3", "p3c"],
  ["p3a", "p3b"], ["p3b", "p3c"], ["p3a", "p3c"],
  ["p1c", "monitor"], ["p3c", "monitor"],
  ["monitor", "synthesis"],
  ["synthesis", "playbook"],
];

const FLOAT_MSGS = [
  "resonates strongly",
  "skeptical of tone",
  "trust signals low",
  "compelling story",
  "data-driven — good",
  "emotionally flat",
  "strong value prop",
  "needs more proof",
  "positive sentiment",
  "reaching goal",
  "synthesizing",
];

interface FloatMsg {
  x: number;
  y: number;
  text: string;
  life: number;
}

// ── Phase helper ───────────────────────────────────────────────────────────

function phase(t: number) {
  if (t < 1.5)  return 0;  // brand → compiler
  if (t < 3.5)  return 1;  // fan-out to variants
  if (t < 6.5)  return 2;  // spawn personas
  if (t < 13)   return 3;  // active dialogue
  if (t < 15)   return 4;  // monitor
  if (t < 17)   return 5;  // prune V2, synthesis
  if (t < 19)   return 6;  // comparative
  return 7;                 // playbook done
}

// ── Draw helpers ────────────────────────────────────────────────────────────

function drawEdgeBezier(
  ctx: CanvasRenderingContext2D,
  f: NodeDef,
  t: NodeDef,
  alpha: number,
  dashOffset: number,
  active: boolean,
) {
  const dx = t.x - f.x;
  const dy = t.y - f.y;
  const len = Math.hypot(dx, dy);
  const sx = f.x + (dx / len) * f.r;
  const sy = f.y + (dy / len) * f.r;
  const ex = t.x - (dx / len) * t.r;
  const ey = t.y - (dy / len) * t.r;

  const cx1 = sx + dx * 0.4;
  const cy1 = sy;
  const cx2 = ex - dx * 0.4;
  const cy2 = ey;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.bezierCurveTo(cx1, cy1, cx2, cy2, ex, ey);

  if (active) {
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = dashOffset;
    ctx.strokeStyle = `rgba(140,106,58,${alpha})`;
    ctx.lineWidth = 1.2;
  } else {
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(13,11,8,${alpha})`;
    ctx.lineWidth = 0.7;
  }
  ctx.stroke();
  ctx.restore();
}

function drawNode(
  ctx: CanvasRenderingContext2D,
  n: NodeDef,
  state: NodeState,
  combinedAlpha: number, // product of fade-in progress and prune fade
) {
  if (state === "hidden" || combinedAlpha <= 0) return;

  const isPruned = state === "pruned";
  const isDone = state === "done";
  const isActive = state === "active";

  ctx.save();
  ctx.globalAlpha = combinedAlpha;

  // Fill
  ctx.beginPath();
  ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
  ctx.fillStyle = isDone
    ? C.nodeDone
    : isActive
    ? C.nodeActive
    : C.nodeFill;
  ctx.fill();

  // Ring
  ctx.beginPath();
  ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
  ctx.strokeStyle = isDone
    ? `rgba(140,106,58,${isPruned ? 0.3 : 0.75})`
    : isPruned
    ? `rgba(13,11,8,0.18)`
    : `rgba(13,11,8,${isActive ? 0.45 : 0.2})`;
  ctx.lineWidth = isDone ? 1.5 : 1;
  ctx.setLineDash([]);
  ctx.stroke();

  // Done: outer accent ring
  if (isDone && n.r >= 26) {
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r + 5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(140,106,58,0.18)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Label — size tuned so text stays inside the ring
  const fSz = n.r <= 19 ? 8 : n.r < 26 ? 9 : 10.5;
  const maxW = (n.r - 4) * 2; // usable diameter minus padding
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = isDone
    ? C.gold
    : isPruned
    ? C.inkFaint
    : isActive
    ? C.ink
    : C.inkSoft;
  ctx.font = `600 ${fSz}px 'Lexend', 'Plus Jakarta Sans', system-ui`;

  // Clip label text to fit within circle width
  const clipText = (text: string, maxWidth: number) => {
    if (!text) return "";
    if (ctx.measureText(text).width <= maxWidth) return text;
    let clipped = text;
    while (clipped.length > 1 && ctx.measureText(clipped + "…").width > maxWidth) {
      clipped = clipped.slice(0, -1);
    }
    return clipped + "…";
  };

  const hasSub = n.sub.length > 0;
  const labelY = hasSub ? n.y - 4.5 : n.y;

  ctx.fillText(clipText(n.label, maxW), n.x, labelY);

  if (hasSub) {
    ctx.fillStyle = isPruned ? C.inkFaint : C.inkSoft;
    ctx.font = `${fSz - 1}px 'Lexend', system-ui`;
    ctx.fillText(clipText(n.sub, maxW), n.x, n.y + 5.5);
  }

  ctx.restore();
}

function drawFloat(ctx: CanvasRenderingContext2D, fm: FloatMsg) {
  const fadeIn  = fm.life < 0.15 ? fm.life / 0.15 : 1;
  const fadeOut = fm.life > 0.72 ? 1 - (fm.life - 0.72) / 0.28 : 1;
  const alpha = fadeIn * fadeOut;
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `500 9px 'Lexend', system-ui`;

  const w = ctx.measureText(fm.text).width;
  const pad = 9;
  const h = 18;
  const rx = fm.x - 2;
  const ry = fm.y - h / 2;

  ctx.beginPath();
  ctx.roundRect(rx, ry, w + pad * 2, h, 4);
  ctx.fillStyle = "rgba(245,240,232,0.95)";
  ctx.fill();
  ctx.strokeStyle = "rgba(13,11,8,0.1)";
  ctx.lineWidth = 0.6;
  ctx.stroke();

  ctx.fillStyle = C.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fm.text, rx + pad, fm.y);
  ctx.restore();
}

function drawConfidenceBars(
  ctx: CanvasRenderingContext2D,
  ph: number,
  c1: number,
  c3: number,
) {
  if (ph < 4) return;
  const m = NODE_MAP.get("monitor")!;
  const bx = m.x + m.r + 14;
  const bw = 72;
  const bh = 5;

  const bar = (by: number, pct: number, label: string) => {
    ctx.fillStyle = "rgba(13,11,8,0.06)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = C.gold;
    ctx.fillRect(bx, by, bw * pct, bh);
    ctx.fillStyle = C.inkSoft;
    ctx.font = `8px 'Lexend', system-ui`;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`${label}  ${Math.round(pct * 100)}%`, bx, by - 2);
  };

  bar(m.y - 30, c1, "V1");
  bar(m.y + 12, c3, "V3");
}

// ── Component ──────────────────────────────────────────────────────────────

export default function SimulationDiagram() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const ctx = canvas.getContext("2d")!;

    const dpr = window.devicePixelRatio || 1;
    const parent = canvas.parentElement!;

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      const scale = rect.width / CW;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${CH * scale}px`;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(CH * scale * dpr);
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    // ── Mutable state ────────────────────────────────────────────────
    const nodeStates = new Map<string, NodeState>(NODES.map((n) => [n.id, "hidden"]));
    // timestamp (ms) when each node first became visible — for fade-in
    const nodeAppearAt = new Map<string, number>();
    const floats: FloatMsg[] = [];
    let lastFloat = 0;
    let confidence1 = 0;
    let confidence3 = 0;
    let pruneT = 0;
    let startTime = performance.now();
    let raf = 0;
    let prevT = -1;

    function spawnFloat(nodeId: string, text: string) {
      const n = NODE_MAP.get(nodeId);
      if (!n) return;
      floats.push({ x: n.x + n.r + 10, y: n.y - 5, text, life: 0 });
    }

    // ── Main render loop ──────────────────────────────────────────────

    function render(now: number) {
      const elapsed = (now - startTime) / 1000;
      const t = elapsed % CYCLE;
      const ph = phase(t);

      // Reset on new cycle
      if (t < prevT) {
        NODES.forEach((n) => nodeStates.set(n.id, "hidden"));
        nodeAppearAt.clear();
        floats.length = 0;
        confidence1 = 0;
        confidence3 = 0;
        pruneT = 0;
      }
      prevT = t;

      // Helper: mark node visible and record first-appear timestamp
      const activate = (id: string, state: NodeState) => {
        const prev = nodeStates.get(id);
        if (prev === "hidden") nodeAppearAt.set(id, now);
        if (prev !== "pruned") nodeStates.set(id, state);
      };
      const prune = (id: string) => {
        if (nodeStates.get(id) !== "pruned") nodeAppearAt.set(id, nodeAppearAt.get(id) ?? now);
        nodeStates.set(id, "pruned");
      };

      // ── Node state machine
      if (t >= 0)   activate("brand", "active");
      if (t >= 1)   activate("compiler", "active");
      if (t >= 2)   ["v1","v2","v3"].forEach(id => activate(id, "active"));
      if (t >= 4) {
        ["p1a","p1b","p1c","p2a","p2b","p2c","p3a","p3b","p3c"].forEach(id => activate(id, "active"));
      }
      if (t >= 9) {
        pruneT = Math.min(1, (t - 9) * 0.5);
        ["v2","p2a","p2b","p2c"].forEach(id => prune(id));
      }
      if (t >= 13) {
        confidence1 = Math.min(1, (t - 13) / 3.5);
        confidence3 = Math.min(0.9, (t - 13) / 4.5);
      }
      if (t >= 14)  activate("monitor", "active");
      if (t >= 16)  activate("synthesis", "active");
      if (t >= 18) {
        ["playbook","v1","v3"].forEach(id => {
          if (nodeStates.get(id) !== "done") nodeAppearAt.set(id, now);
          nodeStates.set(id, "done");
        });
      }

      // ── Spawn floating messages
      if (ph >= 3 && ph < 6 && now - lastFloat > 2000 + Math.random() * 2000) {
        lastFloat = now;
        const pool = ph === 5
          ? ["synthesizing", "variant pruned"]
          : FLOAT_MSGS.slice(0, 9);
        const candidates = ph === 5
          ? ["p2a","p2b"]
          : ["p1a","p1b","p1c","p3a","p3b","p3c"];
        const id = candidates[Math.floor(Math.random() * candidates.length)];
        spawnFloat(id, pool[Math.floor(Math.random() * pool.length)]);
      }

      // ── Update floats
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].life += 0.005;
        floats[i].y -= 0.22;
        if (floats[i].life >= 1) floats.splice(i, 1);
      }

      // ── Animated dash offset (drives the flow on active edges)
      const dashOffset = -(elapsed * 18) % 24;

      // ──────────── DRAW ─────────────────────────────────────────────

      ctx.clearRect(0, 0, CW, CH);

      // Background
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, CW, CH);

      // Subtle grid
      ctx.fillStyle = "rgba(13,11,8,0.03)";
      for (let gx = 40; gx < CW; gx += 60) {
        for (let gy = 40; gy < CH; gy += 60) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // ── Edges
      for (const [fId, tId] of ALL_EDGES) {
        const fs = nodeStates.get(fId);
        const ts = nodeStates.get(tId);
        if (fs === "hidden" || ts === "hidden") continue;
        const f = NODE_MAP.get(fId)!;
        const t = NODE_MAP.get(tId)!;

        const isPruned = fs === "pruned" || ts === "pruned";
        const isActiveEdge =
          !isPruned && (fs === "active" || fs === "done") && (ts === "active" || ts === "done");

        // Fade the edge in based on whichever node appeared later
        const fAppear = nodeAppearAt.get(fId) ?? now;
        const tAppear = nodeAppearAt.get(tId) ?? now;
        const edgeFadeIn = Math.min(
          1,
          (now - Math.max(fAppear, tAppear)) / 700,
        );
        if (edgeFadeIn <= 0) continue;

        const baseAlpha = isPruned ? 0.06 : isActiveEdge ? 0.32 : 0.1;
        drawEdgeBezier(ctx, f, t, baseAlpha * edgeFadeIn, dashOffset, isActiveEdge);
      }

      // ── Confidence bars
      drawConfidenceBars(ctx, ph, confidence1, confidence3);

      // ── Floating messages
      for (const fm of floats) drawFloat(ctx, fm);

      // ── Nodes
      const FADE_IN_MS = 650; // fade-in duration when a node first appears
      for (const n of NODES) {
        const state = nodeStates.get(n.id) ?? "hidden";
        if (state === "hidden") continue;
        // Smooth fade-in from 0→1 over FADE_IN_MS
        const appearAt = nodeAppearAt.get(n.id) ?? now;
        const fadeIn = Math.min(1, (now - appearAt) / FADE_IN_MS);
        // Prune fade-out for V2
        const pFade = n.group === "v2" ? 1 - pruneT * 0.82 : 1;
        drawNode(ctx, n, state, pFade * fadeIn);
      }

      // ── Legend (bottom-right, clean)
      const legend = [
        { label: "Active",  color: C.inkSoft },
        { label: "Pruned",  color: C.inkFaint },
        { label: "Selected", color: C.gold },
      ];
      ctx.font = `7.5px 'Lexend', system-ui`;
      let lx = CW - 16;
      const ly = CH - 16;
      for (let i = legend.length - 1; i >= 0; i--) {
        const item = legend[i];
        const tw = ctx.measureText(item.label).width;
        lx -= tw;
        ctx.fillStyle = C.inkFaint;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(item.label, lx, ly);
        ctx.beginPath();
        ctx.arc(lx - 8, ly, 3, 0, Math.PI * 2);
        ctx.fillStyle = item.color;
        ctx.fill();
        lx -= 20;
        if (i > 0) {
          ctx.fillStyle = C.inkFaint;
          ctx.fillText("·", lx, ly);
          lx -= 12;
        }
      }

      raf = requestAnimationFrame(render);
    }

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        background: "#F5F0E8",
        border: "1px solid rgba(13,11,8,0.08)",
        borderBottom: "none",
        borderRadius: "1rem 1rem 0 0",
        overflow: "hidden",
      }}
    >
      <canvas ref={canvasRef} style={{ display: "block", width: "100%" }} />
    </div>
  );
}
