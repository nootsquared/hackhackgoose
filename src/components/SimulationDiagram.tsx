"use client";

import { useEffect, useRef } from "react";

// ── Canvas logical dimensions ──────────────────────────────────────────────
const CW = 1100;
const CH = 560;
const CYCLE = 24; // seconds per full animation loop

// ── Node & edge data ────────────────────────────────────────────────────────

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
  { id: "brand",    x: 62,  y: CH / 2,       label: "Brand",     sub: "Context",       r: 30, group: "input" },
  { id: "compiler", x: 190, y: CH / 2,       label: "Compiler",  sub: "Scenario Eng.", r: 24, group: "input" },

  // ── Variant headers
  { id: "v1", x: 335, y: 100,      label: "Direct",   sub: "& Bold",      r: 22, group: "v1" },
  { id: "v2", x: 335, y: CH / 2,  label: "Empathy",  sub: "‑Led",        r: 22, group: "v2" },
  { id: "v3", x: 335, y: CH - 100,label: "Proof",    sub: "‑Based",      r: 22, group: "v3" },

  // ── V1 personas
  { id: "p1a", x: 468, y: 42,  label: "Alex",   sub: "28 · Urban Pro", r: 17, group: "v1" },
  { id: "p1b", x: 468, y: 100, label: "Jordan", sub: "34 · Manager",   r: 17, group: "v1" },
  { id: "p1c", x: 468, y: 158, label: "Sam",    sub: "22 · Student",   r: 17, group: "v1" },

  // ── V2 personas (will be pruned)
  { id: "p2a", x: 468, y: CH / 2 - 56, label: "Maria", sub: "45 · Parent",    r: 17, group: "v2" },
  { id: "p2b", x: 468, y: CH / 2,      label: "Chen",  sub: "38 · Director",  r: 17, group: "v2" },
  { id: "p2c", x: 468, y: CH / 2 + 56, label: "Pat",   sub: "29 · Freelance", r: 17, group: "v2" },

  // ── V3 personas
  { id: "p3a", x: 468, y: CH - 158, label: "Taylor", sub: "52 · VP Sales",  r: 17, group: "v3" },
  { id: "p3b", x: 468, y: CH - 100, label: "Morgan", sub: "41 · Analyst",   r: 17, group: "v3" },
  { id: "p3c", x: 468, y: CH - 42,  label: "Casey",  sub: "35 · Buyer",     r: 17, group: "v3" },

  // ── Monitor & synthesis pipeline
  { id: "monitor",   x: 630, y: CH / 2, label: "Monitor",   sub: "Goal Sentinel",   r: 26, group: "output" },
  { id: "synthesis", x: 780, y: CH / 2, label: "Synthesis", sub: "Comparative",     r: 26, group: "output" },
  { id: "playbook",  x: 950, y: CH / 2, label: "Playbook",  sub: "Final Strategy",  r: 34, group: "output" },
];

const NODE_MAP = new Map<string, NodeDef>(NODES.map((n) => [n.id, n]));

// All possible edges (drawn dim when visible, bright when active)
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

// Floating message snippets shown near active persona nodes
const FLOAT_MSGS = [
  "resonates strongly",
  "skeptical of tone",
  "trust signals low",
  "compelling story",
  "data‑driven—good",
  "emotionally flat",
  "strong value prop",
  "needs more proof",
  "positive sentiment",
  "reaching goal...",
  "pruning — negative",
  "synthesizing...",
];

// ── Types ──────────────────────────────────────────────────────────────────

interface Particle {
  from: string;
  to: string;
  t: number;
  speed: number;
  r: number;
  alpha: number;
}

interface FloatMsg {
  x: number;
  y: number;
  text: string;
  life: number; // 0→1 (dead at 1)
}

// ── Component ──────────────────────────────────────────────────────────────

export default function SimulationDiagram() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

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

    // ── Mutable state ───────────────────────────────────────────────────
    const nodeStates = new Map<string, NodeState>(NODES.map((n) => [n.id, "hidden"]));
    const particles: Particle[] = [];
    const floats: FloatMsg[] = [];
    let lastFloat = 0;
    let confidence1 = 0;
    let confidence3 = 0;
    let pruneT = 0; // 0=intact, 1=fully pruned
    let playbookFlash = 0; // 0-1 glow burst
    let startTime = performance.now();
    let raf = 0;

    // ── Helpers ─────────────────────────────────────────────────────────

    function phase(t: number) {
      if (t < 1.5) return 0; // brand → compiler
      if (t < 3.5) return 1; // fan-out to variants
      if (t < 6.5) return 2; // spawn personas
      if (t < 13)  return 3; // active dialogue
      if (t < 15)  return 4; // monitor phase
      if (t < 17)  return 5; // prune V2 complete, synthesis
      if (t < 19)  return 6; // comparative
      return 7;               // playbook done
    }

    function spawnParticle(from: string, to: string, speed = 0.25) {
      const f = NODE_MAP.get(from);
      const t = NODE_MAP.get(to);
      if (!f || !t) return;
      particles.push({
        from, to,
        t: 0,
        speed: speed * (0.75 + Math.random() * 0.5),
        r: 2 + Math.random() * 2,
        alpha: 0.55 + Math.random() * 0.4,
      });
    }

    function spawnFloat(nodeId: string, text: string) {
      const n = NODE_MAP.get(nodeId);
      if (!n) return;
      floats.push({ x: n.x + n.r + 8, y: n.y - 6, text, life: 0 });
    }

    // ── Draw helpers ─────────────────────────────────────────────────────

    function drawEdge(from: string, to: string, alpha: number, dashed = false) {
      const f = NODE_MAP.get(from);
      const t = NODE_MAP.get(to);
      if (!f || !t) return;
      const dx = t.x - f.x, dy = t.y - f.y;
      const len = Math.hypot(dx, dy);
      const sx = f.x + (dx / len) * f.r;
      const sy = f.y + (dy / len) * f.r;
      const ex = t.x - (dx / len) * t.r;
      const ey = t.y - (dy / len) * t.r;

      ctx.save();
      ctx.beginPath();
      if (dashed) ctx.setLineDash([3, 5]);
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = `rgba(201,145,58,${alpha})`;
      ctx.lineWidth = dashed ? 0.6 : 0.8;
      ctx.stroke();
      ctx.restore();
    }

    function drawNode(n: NodeDef, state: NodeState, glow: number, pruneAlpha: number) {
      if (state === "hidden") return;
      const gold  = [201, 145, 58] as const;
      const red   = [180, 60, 60]  as const;
      const [r, g, b] = state === "pruned" ? red : gold;

      const opacity = state === "pruned" ? Math.max(0.12, pruneAlpha) : 1;
      ctx.save();
      ctx.globalAlpha = opacity;

      // Outer glow halo
      if (glow > 0) {
        const grad = ctx.createRadialGradient(n.x, n.y, n.r * 0.6, n.x, n.y, n.r * 3.5);
        grad.addColorStop(0, `rgba(${r},${g},${b},${0.28 * glow})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * 3.5, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // Playbook flash burst
      if (n.id === "playbook" && playbookFlash > 0) {
        const burst = ctx.createRadialGradient(n.x, n.y, n.r, n.x, n.y, n.r * 5);
        burst.addColorStop(0, `rgba(201,145,58,${0.5 * playbookFlash})`);
        burst.addColorStop(1, `rgba(201,145,58,0)`);
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * 5, 0, Math.PI * 2);
        ctx.fillStyle = burst;
        ctx.fill();
      }

      // Ring (double ring for output nodes)
      if (state === "done" && n.r >= 30) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${r},${g},${b},0.2)`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // Main circle
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${r},${g},${b},${state === "done" ? 1 : 0.7})`;
      ctx.lineWidth = state === "done" ? 1.5 : 1;
      ctx.stroke();

      // Fill
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r - 1, 0, Math.PI * 2);
      ctx.fillStyle =
        state === "done"
          ? `rgba(${r},${g},${b},0.14)`
          : `rgba(${r},${g},${b},0.06)`;
      ctx.fill();

      // Label text
      const fontSize = n.r < 20 ? 8 : n.r < 28 ? 9 : 10;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle =
        state === "pruned"
          ? `rgba(${r},${g},${b},0.6)`
          : state === "done"
          ? "#EDE5D0"
          : `rgba(${r},${g},${b},0.95)`;
      ctx.font = `600 ${fontSize}px 'Lexend', 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.fillText(n.label, n.x, n.y - 4);

      ctx.fillStyle =
        state === "pruned"
          ? `rgba(${r},${g},${b},0.3)`
          : `rgba(${r},${g},${b},0.45)`;
      ctx.font = `${fontSize - 1}px 'Lexend', system-ui, sans-serif`;
      ctx.fillText(n.sub, n.x, n.y + 6);

      // Strike-through on pruned
      if (state === "pruned") {
        ctx.strokeStyle = `rgba(${r},${g},${b},0.5)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(n.x - n.r + 4, n.y);
        ctx.lineTo(n.x + n.r - 4, n.y);
        ctx.stroke();
      }

      ctx.restore();
    }

    function drawParticle(p: Particle) {
      const f = NODE_MAP.get(p.from);
      const t = NODE_MAP.get(p.to);
      if (!f || !t) return;

      const x = f.x + (t.x - f.x) * p.t;
      const y = f.y + (t.y - f.y) * p.t;
      const tx = f.x + (t.x - f.x) * Math.max(0, p.t - 0.07);
      const ty = f.y + (t.y - f.y) * Math.max(0, p.t - 0.07);

      // Trail
      const trail = ctx.createLinearGradient(tx, ty, x, y);
      trail.addColorStop(0, `rgba(201,145,58,0)`);
      trail.addColorStop(1, `rgba(201,145,58,${p.alpha * 0.25})`);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.strokeStyle = trail;
      ctx.lineWidth = p.r;
      ctx.stroke();

      // Dot
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(201,145,58,${p.alpha})`;
      ctx.fill();
    }

    function drawFloat(fm: FloatMsg) {
      const fadeIn  = fm.life < 0.15 ? fm.life / 0.15 : 1;
      const fadeOut = fm.life > 0.72 ? 1 - (fm.life - 0.72) / 0.28 : 1;
      const alpha   = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `8px 'Lexend', system-ui, sans-serif`;

      const w = ctx.measureText(fm.text).width;
      const pad = 8;
      const h = 14;

      ctx.beginPath();
      // @ts-expect-error – roundRect available in modern browsers
      ctx.roundRect(fm.x - 2, fm.y - h / 2, w + pad * 2, h, 3);
      ctx.fillStyle = "rgba(11,10,8,0.85)";
      ctx.fill();
      ctx.strokeStyle = "rgba(201,145,58,0.22)";
      ctx.lineWidth = 0.5;
      ctx.stroke();

      ctx.fillStyle = "rgba(201,145,58,0.9)";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(fm.text, fm.x + pad - 2, fm.y);
      ctx.restore();
    }

    function drawConfidenceBars(ph: number) {
      if (ph < 4) return;
      const m = NODE_MAP.get("monitor")!;
      const bx = m.x + m.r + 12;
      const by1 = m.y - 32;
      const by2 = m.y + 8;
      const bw = 64;
      const bh = 6;

      const bar = (y: number, pct: number, label: string) => {
        ctx.fillStyle = "rgba(201,145,58,0.08)";
        ctx.fillRect(bx, y, bw, bh);
        ctx.fillStyle = "rgba(201,145,58,0.65)";
        ctx.fillRect(bx, y, bw * pct, bh);
        ctx.fillStyle = "rgba(201,145,58,0.38)";
        ctx.font = `7px 'Lexend', system-ui, sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(`${label} · ${Math.round(pct * 100)}%`, bx, y - 1);
      };

      bar(by1, confidence1, "V1");
      bar(by2, confidence3, "V3");
    }

    // Phase status labels
    const STATUS = [
      "Initializing brand context…",
      "Compiling scenario variants…",
      "Deploying persona clusters…",
      "Dialogue in progress · monitoring sentiment…",
      "Goal sentinel active · evaluating confidence…",
      "Early prune — Variant 2 negative response",
      "Comparative synthesis · selecting winner…",
      "Strategy playbook complete ✓",
    ];

    // ── Main render loop ────────────────────────────────────────────────

    let prevT = -1;

    function render(now: number) {
      const elapsed = (now - startTime) / 1000;
      const t = elapsed % CYCLE;
      const ph = phase(t);

      // Reset on new cycle
      if (t < prevT) {
        NODES.forEach((n) => nodeStates.set(n.id, "hidden"));
        particles.length = 0;
        floats.length = 0;
        confidence1 = 0;
        confidence3 = 0;
        pruneT = 0;
        playbookFlash = 0;
      }
      prevT = t;

      // ── Node state machine
      if (t >= 0)   nodeStates.set("brand", "active");
      if (t >= 1)   nodeStates.set("compiler", "active");
      if (t >= 2)   { ["v1","v2","v3"].forEach(id => nodeStates.set(id, "active")); }
      if (t >= 4) {
        ["p1a","p1b","p1c","p2a","p2b","p2c","p3a","p3b","p3c"].forEach(id =>
          nodeStates.set(id, nodeStates.get(id) === "pruned" ? "pruned" : "active")
        );
      }

      // V2 prune at t=9
      if (t >= 9) {
        pruneT = Math.min(1, (t - 9) * 0.6);
        ["v2","p2a","p2b","p2c"].forEach(id => nodeStates.set(id, "pruned"));
      }

      // Confidence bars
      if (t >= 13) {
        confidence1 = Math.min(1, (t - 13) / 3.5);
        confidence3 = Math.min(0.9, (t - 13) / 4.5);
      }

      if (t >= 14)  nodeStates.set("monitor", "active");
      if (t >= 16)  nodeStates.set("synthesis", "active");
      if (t >= 18) {
        nodeStates.set("playbook", "done");
        nodeStates.set("v1", "done");
        nodeStates.set("v3", "done");
        // Decay flash
        if (playbookFlash < 0.01) playbookFlash = 1.0;
      }
      if (playbookFlash > 0) playbookFlash = Math.max(0, playbookFlash - 0.025);

      // ── Spawn particles
      const roll = Math.random();
      if (roll < 0.07) {
        if (ph === 0) spawnParticle("brand", "compiler", 0.3);
        if (ph === 1) spawnParticle("compiler", ["v1","v2","v3"][Math.floor(Math.random()*3)], 0.25);
        if (ph >= 2 && ph <= 3) {
          const pEdges: [string,string][] = [
            ["v1","p1a"],["v1","p1b"],["v1","p1c"],
            ["v3","p3a"],["v3","p3b"],["v3","p3c"],
            ...(ph < 5 && nodeStates.get("v2") !== "pruned"
              ? [["v2","p2a"],["v2","p2b"],["v2","p2c"]] as [string,string][]
              : []),
          ];
          const [f,t] = pEdges[Math.floor(Math.random()*pEdges.length)];
          spawnParticle(f, t, 0.2);
        }
        if (ph === 3) {
          const dialogue: [string,string][] = [
            ["p1a","p1b"],["p1b","p1c"],["p1a","p1c"],
            ["p3a","p3b"],["p3b","p3c"],["p3a","p3c"],
            ...(nodeStates.get("p2a") !== "pruned"
              ? [["p2a","p2b"],["p2b","p2c"]] as [string,string][]
              : []),
          ];
          const [f,t] = dialogue[Math.floor(Math.random()*dialogue.length)];
          spawnParticle(f, t, 0.45);
        }
        if (ph >= 4) {
          spawnParticle("p1c", "monitor", 0.2);
          spawnParticle("p3c", "monitor", 0.2);
        }
        if (ph >= 5) spawnParticle("monitor", "synthesis", 0.18);
        if (ph >= 6) spawnParticle("synthesis", "playbook", 0.14);
      }

      // ── Spawn floating messages
      if (ph >= 3 && ph < 6 && now - lastFloat > 1800 + Math.random() * 2200) {
        lastFloat = now;
        const pool =
          ph === 5
            ? ["pruning — negative", "synthesizing..."]
            : FLOAT_MSGS.slice(0, 10);
        const candidates =
          ph === 5
            ? ["v2","p2a"]
            : ["p1a","p1b","p1c","p3a","p3b","p3c"];
        const id = candidates[Math.floor(Math.random() * candidates.length)];
        spawnFloat(id, pool[Math.floor(Math.random() * pool.length)]);
      }

      // ── Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].t += particles[i].speed / 60;
        if (particles[i].t >= 1) particles.splice(i, 1);
      }

      // ── Update floats
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].life += 0.006;
        floats[i].y -= 0.28;
        if (floats[i].life >= 1) floats.splice(i, 1);
      }

      // ──────────── DRAW ─────────────────────────────────────────────────

      ctx.clearRect(0, 0, CW, CH);

      // Background
      ctx.fillStyle = "#0B0A08";
      ctx.fillRect(0, 0, CW, CH);

      // Subtle dot grid
      ctx.fillStyle = "rgba(201,145,58,0.04)";
      for (let x = 30; x < CW; x += 50) {
        for (let y = 30; y < CH; y += 50) {
          ctx.beginPath();
          ctx.arc(x, y, 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Cluster bracket lines (visual grouping)
      const drawBracket = (ids: string[], labelText: string, pruned: boolean) => {
        const ns = ids.map(id => NODE_MAP.get(id)).filter(Boolean) as NodeDef[];
        if (!ns.length) return;
        const ys = ns.map(n => n.y);
        const yMin = Math.min(...ys) - ns[0].r - 6;
        const yMax = Math.max(...ys) + ns[0].r + 6;
        const x = ns[0].x - ns[0].r - 14;
        const alpha = pruned ? 0.08 : 0.12;

        ctx.strokeStyle = `rgba(201,145,58,${alpha})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x + 4, yMin);
        ctx.lineTo(x, yMin);
        ctx.lineTo(x, yMax);
        ctx.lineTo(x + 4, yMax);
        ctx.stroke();

        ctx.fillStyle = `rgba(201,145,58,${pruned ? 0.1 : 0.22})`;
        ctx.font = `7px 'Lexend', system-ui, sans-serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(labelText, x - 2, (yMin + yMax) / 2);
      };

      if (nodeStates.get("p1a") !== "hidden") drawBracket(["p1a","p1b","p1c"], "Variant 01", false);
      if (nodeStates.get("p2a") !== "hidden") drawBracket(["p2a","p2b","p2c"], "Variant 02", nodeStates.get("p2a") === "pruned");
      if (nodeStates.get("p3a") !== "hidden") drawBracket(["p3a","p3b","p3c"], "Variant 03", false);

      // All edges (dim)
      for (const [f, t] of ALL_EDGES) {
        const fs = nodeStates.get(f);
        const ts = nodeStates.get(t);
        if (fs === "hidden" || ts === "hidden") continue;
        const pruned = fs === "pruned" || ts === "pruned";
        drawEdge(f, t, pruned ? 0.04 : 0.1, pruned);
      }

      // Confidence bars
      drawConfidenceBars(ph);

      // Particles
      for (const p of particles) drawParticle(p);

      // Floating messages
      for (const fm of floats) drawFloat(fm);

      // Nodes
      for (const n of NODES) {
        const state = nodeStates.get(n.id) ?? "hidden";
        const pulse = (Math.sin(now / 900 + n.x * 0.01) * 0.5 + 0.5);
        const glow =
          state === "done"    ? 1 :
          state === "active"  ? 0.3 + pulse * 0.5 :
          0;
        const pFade = n.group === "v2" ? 1 - pruneT * 0.88 : 1;
        drawNode(n, state, glow, pFade);
      }

      // ── Phase status label
      const statusText = STATUS[Math.min(ph, STATUS.length - 1)];
      ctx.fillStyle = "rgba(201,145,58,0.35)";
      ctx.font = `8px 'Lexend', system-ui, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("◉ " + statusText, 14, 12);

      // ── Cycle progress
      const pct = t / CYCLE;
      ctx.fillStyle = "rgba(201,145,58,0.07)";
      ctx.fillRect(14, CH - 6, CW - 28, 2);
      ctx.fillStyle = "rgba(201,145,58,0.3)";
      ctx.fillRect(14, CH - 6, (CW - 28) * pct, 2);

      // ── Legend (bottom-right)
      const legendItems = [
        { color: "rgba(201,145,58,0.7)",  label: "Active agent" },
        { color: "rgba(180,60,60,0.5)",    label: "Pruned variant" },
        { color: "rgba(201,145,58,0.9)",   label: "Winning strategy" },
      ];
      let lx = CW - 14;
      let ly = CH - 22;
      ctx.font = `7px 'Lexend', system-ui, sans-serif`;
      for (let i = legendItems.length - 1; i >= 0; i--) {
        const item = legendItems[i];
        const tw = ctx.measureText(item.label).width;
        lx -= tw;
        ctx.fillStyle = "rgba(201,145,58,0.3)";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(item.label, lx, ly);
        ctx.beginPath();
        ctx.arc(lx - 7, ly, 3, 0, Math.PI * 2);
        ctx.fillStyle = item.color;
        ctx.fill();
        lx -= 16;
        if (i > 0) {
          ctx.fillStyle = "rgba(201,145,58,0.15)";
          ctx.fillText("·", lx, ly);
          lx -= 10;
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
        background: "#0B0A08",
        border: "1px solid #1A1710",
        borderRadius: "1rem",
        overflow: "hidden",
      }}
    >
      <canvas ref={canvasRef} style={{ display: "block", width: "100%" }} />
    </div>
  );
}
