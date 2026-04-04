"use client";

import { useRef, useEffect, useState } from "react";
import type { GraphNode, GraphEdge } from "./SimulateGraph3D";

export type { GraphNode, GraphEdge } from "./SimulateGraph3D";

// ── Types ─────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: number;
  fromId: string;
  toId: string | null;
  text: string;
  ts: number;
}

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  running: boolean;
  messages?: ChatMessage[];
}

// ── Physics node ──────────────────────────────────────────────────────

interface PNode {
  id: string;
  x: number; y: number;
  vx: number; vy: number;
  phase: number;
  label: string;
  opacity: number;
  clusterId: string;
  hue: number;
}

interface SpeechBubble {
  id: number;
  fromId: string;
  text: string;
  start: number;
}

const NODE_BASE_R = 38;
const BUBBLE_TTL_MS = 5500;
const BUBBLE_MAX_CHARS = 52;
const BUBBLE_FONT = `500 9px "Be Vietnam Pro", "Plus Jakarta Sans", sans-serif`;

function hashHue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
}

/** Organic blob outline (wobbling radius by angle). */
function blobPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseR: number,
  phase: number,
  timeMs: number,
  wobbleAmp: number
) {
  const segs = 48;
  const t0 = timeMs * 0.0017;
  const t1 = timeMs * 0.0011;
  ctx.beginPath();
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const w =
      1 +
      wobbleAmp * Math.sin(3 * ang + phase + t0) +
      wobbleAmp * 0.55 * Math.sin(5 * ang - phase * 0.7 + t1) +
      wobbleAmp * 0.35 * Math.sin(7 * ang + t0 * 0.8);
    const r = baseR * w;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}


// ── Component ─────────────────────────────────────────────────────────

export default function SimulateGraph2D({ nodes, edges, running: _running, messages = [] }: Props) {
  const mountRef  = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pNodes      = useRef<Map<string, PNode>>(new Map());
  const W           = useRef(0);
  const H           = useRef(0);
  const rafRef      = useRef(0);

  const nodesRef    = useRef(nodes);
  const edgesRef    = useRef(edges);
  const messagesRef = useRef(messages);
  useEffect(() => { nodesRef.current   = nodes;    }, [nodes]);
  useEffect(() => { edgesRef.current   = edges;    }, [edges]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  const processedMsgIds = useRef<Set<number>>(new Set());

  // On mount: mark all already-existing messages as seen so revisiting
  // the tab doesn't flood the canvas with stale bubbles.
  useEffect(() => {
    for (const msg of messagesRef.current) {
      processedMsgIds.current.add(msg.id);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (messages.length === 0) {
      processedMsgIds.current.clear();
      bubblesRef.current = [];
    }
  }, [messages]);
  const bubblesRef = useRef<SpeechBubble[]>([]);

  const [hoveredNode, setHoveredNode] = useState<{
    node: GraphNode; sx: number; sy: number;
  } | null>(null);
  const hoveredIdRef = useRef<string | null>(null);

  // ── Sync physics nodes ────────────────────────────────────────────

  useEffect(() => {
    const cx = W.current / 2 || 400;
    const cy = H.current / 2 || 300;

    for (const n of nodes) {
      if (n.type === "stage") continue;

      if (!pNodes.current.has(n.id)) {
        const a = Math.random() * Math.PI * 2;
        const r = 70 + Math.random() * 90;
        pNodes.current.set(n.id, {
          id: n.id,
          x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r,
          vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5,
          phase: Math.random() * Math.PI * 2,
          label: n.label, opacity: 0, clusterId: n.clusterId,
          hue: hashHue(n.id),
        });
      } else {
        const p = pNodes.current.get(n.id)!;
        p.label = n.label;
        p.clusterId = n.clusterId;
      }
    }
    for (const [id] of pNodes.current) {
      if (!nodes.find(n => n.id === id)) pNodes.current.delete(id);
    }
  }, [nodes]);

  // ── Main render loop ──────────────────────────────────────────────

  useEffect(() => {
    const mount  = mountRef.current;
    const canvas = canvasRef.current;
    if (!mount || !canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;

    const resize = () => {
      const cw = mount.clientWidth;
      const ch = mount.clientHeight;
      W.current = cw; H.current = ch;
      canvas.width  = cw * dpr;
      canvas.height = ch * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const smoothstep01 = (t: number) => {
      const x = Math.max(0, Math.min(1, t));
      return x * x * (3 - 2 * x);
    };

    const draw = () => {
      rafRef.current = requestAnimationFrame(draw);
      const cw = W.current;
      const ch = H.current;
      if (cw === 0 || ch === 0) return;
      const cx = cw / 2;
      const cy = ch / 2;
      const now = performance.now();

      for (const msg of messagesRef.current) {
        if (!processedMsgIds.current.has(msg.id)) {
          processedMsgIds.current.add(msg.id);
          const t =
            msg.text.length > 220 ? `${msg.text.slice(0, 217)}…` : msg.text;
          bubblesRef.current.push({
            id: msg.id,
            fromId: msg.fromId,
            text: t,
            start: now,
          });
          if (bubblesRef.current.length > 40)
            bubblesRef.current.splice(0, bubblesRef.current.length - 40);
        }
      }
      bubblesRef.current = bubblesRef.current.filter(
        b => now - b.start < BUBBLE_TTL_MS
      );

      // ── Background ─────────────────────────────────────────────────
      ctx.fillStyle = "#F5F0E8";
      ctx.fillRect(0, 0, cw, ch);

      // Dot grid — more visible
      ctx.fillStyle = "rgba(13,11,8,0.11)";
      const pitch = 28;
      for (let gx = pitch / 2; gx < cw; gx += pitch) {
        for (let gy = pitch / 2; gy < ch; gy += pitch) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const physArr = Array.from(pNodes.current.values());

      // ── Waiting state ───────────────────────────────────────────────
      if (physArr.length === 0) {
        ctx.save();
        ctx.font = `500 15px "Be Vietnam Pro",sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(13,11,8,0.28)";
        ctx.fillText("Compiling agents…", cx, cy);
        ctx.restore();
        return;
      }

      // ── Physics ─────────────────────────────────────────────────────

      const repelR = 280;
      for (let i = 0; i < physArr.length; i++) {
        for (let j = i + 1; j < physArr.length; j++) {
          const a = physArr[i], b = physArr[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d < repelR) {
            const f = 3.1 * (1 - d / repelR) / d;
            a.vx += dx * f; a.vy += dy * f;
            b.vx -= dx * f; b.vy -= dy * f;
          }
        }
      }

      const clusterCentroids = new Map<string, { x: number; y: number; n: number }>();
      for (const p of physArr) {
        const c = clusterCentroids.get(p.clusterId) ?? { x: 0, y: 0, n: 0 };
        c.x += p.x; c.y += p.y; c.n++;
        clusterCentroids.set(p.clusterId, c);
      }
      for (const p of physArr) {
        const c = clusterCentroids.get(p.clusterId);
        if (c && c.n > 1) {
          p.vx += (c.x / c.n - p.x) * 0.018;
          p.vy += (c.y / c.n - p.y) * 0.018;
        }
      }

      for (const p of physArr) {
        p.vx += (cx - p.x) * 0.0024;
        p.vy += (cy - p.y) * 0.0024;
      }

      for (const e of edgesRef.current) {
        const a = pNodes.current.get(e.from);
        const b = pNodes.current.get(e.to);
        if (!a || !b) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const ideal = e.active ? 205 : 235;
        const f = (d - ideal) * 0.0022;
        a.vx += (dx / d) * f; a.vy += (dy / d) * f;
        b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
      }

      const margin = 100;
      for (const p of physArr) {
        p.vx *= 0.88; p.vy *= 0.88;
        p.x += p.vx; p.y += p.vy;
        p.x = Math.max(margin, Math.min(cw - margin, p.x));
        p.y = Math.max(margin, Math.min(ch - margin, p.y));
        p.opacity = Math.min(1, p.opacity + 0.018);
      }

      // Keep the whole formation visually centered in the viewport
      let avx = 0, avy = 0;
      for (const p of physArr) { avx += p.x; avy += p.y; }
      avx /= physArr.length; avy /= physArr.length;
      const pull = 0.072;
      for (const p of physArr) {
        p.x += (cx - avx) * pull;
        p.y += (cy - avy) * pull;
      }

      // Render positions: gentle ambient drift
      const drift = new Map<string, { rx: number; ry: number }>();
      for (const p of physArr) {
        const ox =
          Math.sin(now * 0.00088 + p.phase) * 3.4 +
          Math.sin(now * 0.00052 + p.phase * 2.05) * 2.1;
        const oy =
          Math.cos(now * 0.00096 + p.phase * 0.78) * 3.1 +
          Math.cos(now * 0.00058 + p.phase * 1.33) * 1.7;
        drift.set(p.id, { rx: p.x + ox, ry: p.y + oy });
      }

      // ── Cluster regions (min size shrinks as more nodes join) ───────

      const clusterGroups = new Map<string, PNode[]>();
      for (const p of physArr) {
        if (!clusterGroups.has(p.clusterId)) clusterGroups.set(p.clusterId, []);
        clusterGroups.get(p.clusterId)!.push(p);
      }

      for (const [clusterId, cnodes] of clusterGroups) {
        if (cnodes.length < 1) continue;

        const pad = Math.max(56, 140 - cnodes.length * 20);
        const rxs = cnodes.map(n => drift.get(n.id)!.rx);
        const rys = cnodes.map(n => drift.get(n.id)!.ry);
        let minX = Math.min(...rxs) - pad;
        let maxX = Math.max(...rxs) + pad;
        let minY = Math.min(...rys) - pad;
        let maxY = Math.max(...rys) + pad;

        const cxb = (minX + maxX) / 2;
        const cyb = (minY + maxY) / 2;
        let wBox = maxX - minX;
        let hBox = maxY - minY;
        const minW = Math.max(400, 580 - cnodes.length * 88);
        const minH = Math.max(260, 420 - cnodes.length * 58);
        if (wBox < minW) {
          minX = cxb - minW / 2;
          maxX = cxb + minW / 2;
          wBox = minW;
        }
        if (hBox < minH) {
          minY = cyb - minH / 2;
          maxY = cyb + minH / 2;
          hBox = minH;
        }

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(minX, minY, wBox, hBox, 22);
        ctx.fillStyle = "rgba(13,11,8,0.035)";
        ctx.fill();
        ctx.strokeStyle = "rgba(13,11,8,0.11)";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([5, 9]);
        ctx.stroke();
        ctx.setLineDash([]);

        if (clusterId !== "agents") {
          const labelName = clusterId.replace(/^stage-/, "").replace(/_/g, " ");
          ctx.font = `600 9px "Be Vietnam Pro",sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillStyle = "rgba(13,11,8,0.28)";
          ctx.letterSpacing = "0.08em";
          ctx.fillText(labelName.toUpperCase(), (minX + maxX) / 2, minY - 6);
          ctx.letterSpacing = "0px";
        }
        ctx.restore();
      }

      // ── Edges ────────────────────────────────────────────────────────

      for (const e of edgesRef.current) {
        const a = pNodes.current.get(e.from);
        const b = pNodes.current.get(e.to);
        if (!a || !b) continue;
        const ra = drift.get(a.id)!;
        const rb = drift.get(b.id)!;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ra.rx, ra.ry);
        ctx.lineTo(rb.rx, rb.ry);
        ctx.strokeStyle = e.active
          ? "rgba(140,106,58,0.52)"
          : "rgba(13,11,8,0.12)";
        ctx.lineWidth = e.active ? 2 : 0.9;
        ctx.stroke();
        ctx.restore();
      }

      // ── Nodes — colorful wobbling blobs ─────────────────────────────

      const wobbleAmp = 0.11;
      for (const p of physArr) {
        const op = p.opacity;
        const isHov = hoveredIdRef.current === p.id;
        const inActiveEdge = edgesRef.current.some(
          e => (e.from === p.id || e.to === p.id) && e.active
        );
        const { rx, ry } = drift.get(p.id)!;

        ctx.save();
        ctx.globalAlpha = op;

        const g = ctx.createRadialGradient(
          rx - NODE_BASE_R * 0.35,
          ry - NODE_BASE_R * 0.4,
          2,
          rx,
          ry,
          NODE_BASE_R * 1.35
        );
        g.addColorStop(0, `hsl(${p.hue} 72% 62%)`);
        g.addColorStop(0.55, `hsl(${p.hue} 58% 52%)`);
        g.addColorStop(1, `hsl(${p.hue} 48% 42%)`);

        blobPath(ctx, rx, ry, NODE_BASE_R, p.phase, now, wobbleAmp);
        ctx.fillStyle = g;
        ctx.shadowColor = `hsla(${p.hue}, 40%, 20%, 0.22)`;
        ctx.shadowBlur = 22;
        ctx.fill();
        ctx.shadowBlur = 0;

        blobPath(ctx, rx, ry, NODE_BASE_R, p.phase, now, wobbleAmp);
        ctx.strokeStyle = isHov
          ? "rgba(13,11,8,0.45)"
          : inActiveEdge
          ? "rgba(140,106,58,0.85)"
          : "rgba(255,255,255,0.55)";
        ctx.lineWidth = inActiveEdge || isHov ? 2.4 : 1.5;
        ctx.stroke();

        ctx.font = `700 13px "Be Vietnam Pro",sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.shadowColor = "rgba(13,11,8,0.25)";
        ctx.shadowBlur = 4;
        ctx.fillText(p.label.charAt(0).toUpperCase(), rx, ry);
        ctx.shadowBlur = 0;

        const displayName = p.label.replace(/_/g, " ");
        const shortName =
          displayName.length > 18 ? `${displayName.slice(0, 17)}…` : displayName;
        ctx.font = `600 10.5px "Be Vietnam Pro",sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = "rgba(13,11,8,0.42)";
        ctx.fillText(shortName, rx, ry + NODE_BASE_R + 14);

        ctx.restore();
      }

      // ── Compact message labels (one per node, most recent only) ────

      // Group bubbles by node — keep only the most recent per speaker
      const latestByNode = new Map<string, SpeechBubble>();
      for (const b of bubblesRef.current) {
        const cur = latestByNode.get(b.fromId);
        if (!cur || b.start > cur.start) latestByNode.set(b.fromId, b);
      }

      ctx.font = BUBBLE_FONT;
      const padX = 7;
      const labelH = 16;

      for (const [nodeId, b] of latestByNode) {
        const pn = pNodes.current.get(nodeId);
        if (!pn) continue;
        const { rx, ry } = drift.get(pn.id)!;
        const age = now - b.start;
        const alpha =
          smoothstep01(age / 280) *
          (1 - smoothstep01((age - (BUBBLE_TTL_MS - 500)) / 420)) *
          pn.opacity;
        if (alpha <= 0) continue;

        const truncated =
          b.text.length > BUBBLE_MAX_CHARS
            ? `${b.text.slice(0, BUBBLE_MAX_CHARS - 1)}…`
            : b.text;

        ctx.font = BUBBLE_FONT;
        const tw = ctx.measureText(truncated).width;
        const bw = tw + padX * 2;
        // Position: just below the node name label
        const nameLabelY = ry + NODE_BASE_R + 14;
        const by = nameLabelY + 10;
        const bx = Math.max(6, Math.min(rx - bw / 2, cw - bw - 6));

        // Clamp vertically so it never overflows bottom
        const byC = Math.min(by, ch - labelH - 6);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.roundRect(bx, byC, bw, labelH, 4);
        ctx.fillStyle = "rgba(245,240,232,0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(13,11,8,0.09)";
        ctx.lineWidth = 0.7;
        ctx.stroke();

        ctx.fillStyle = "rgba(13,11,8,0.48)";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(truncated, bx + padX, byC + labelH / 2);
        ctx.restore();
      }

      // ── Stage breadcrumb pills (horizontally centered) ───────────────

      const stageNodes = nodesRef.current.filter(n => n.type === "stage");
      if (stageNodes.length > 0) {
        const pillW = 152;
        const pillH = 34;
        const gap = 10;
        const totalW = stageNodes.length * pillW + (stageNodes.length - 1) * gap;
        let sx = cx - totalW / 2;
        sx = Math.max(14, Math.min(sx, cw - totalW - 14));
        const sy = 24;

        for (let i = 0; i < stageNodes.length; i++) {
          const sn = stageNodes[i];
          const label =
            sn.label.length > 22 ? `${sn.label.slice(0, 21)}…` : sn.label;
          const isLast = i === stageNodes.length - 1;

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(sx, sy, pillW, pillH, 10);
          ctx.fillStyle = isLast ? "rgba(140,106,58,0.12)" : "rgba(13,11,8,0.05)";
          ctx.fill();
          ctx.strokeStyle = isLast ? "rgba(140,106,58,0.38)" : "rgba(13,11,8,0.1)";
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.font = `600 10.5px "Be Vietnam Pro",sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = isLast ? "rgba(140,106,58,0.9)" : "rgba(13,11,8,0.38)";
          ctx.fillText(label, sx + pillW / 2, sy + pillH / 2);

          if (i < stageNodes.length - 1) {
            ctx.strokeStyle = "rgba(13,11,8,0.1)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx + pillW + 1, sy + pillH / 2);
            ctx.lineTo(sx + pillW + gap - 1, sy + pillH / 2);
            ctx.stroke();
          }

          ctx.restore();
          sx += pillW + gap;
        }
      }
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
    };
  }, []);

  // ── Hover detection ────────────────────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      let foundId: string | null = null;
      let foundNode: GraphNode | null = null;
      let foundSx = 0, foundSy = 0;

      for (const [id, p] of pNodes.current) {
        const d = Math.sqrt((p.x - mx) ** 2 + (p.y - my) ** 2);
        if (d < NODE_BASE_R * 1.35 + 10) {
          foundId   = id;
          foundSx   = p.x;
          foundSy   = p.y;
          foundNode = nodesRef.current.find(n => n.id === id) ?? null;
          break;
        }
      }

      if (foundId !== hoveredIdRef.current) {
        hoveredIdRef.current = foundId;
        setHoveredNode(foundNode ? { node: foundNode, sx: foundSx, sy: foundSy } : null);
      }
    };

    const onLeave = () => {
      hoveredIdRef.current = null;
      setHoveredNode(null);
    };

    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);
    return () => {
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  // ── Render ────────────────────────────────────────────────────────

  return (
    <div ref={mountRef} style={{ width: "100%", height: "100%", position: "relative", overflow: "hidden" }}>
      <canvas ref={canvasRef} style={{ display: "block", width: "100%", height: "100%" }} />

      {hoveredNode && (
        <div style={{
          position:       "absolute",
          left:           Math.min(hoveredNode.sx + 30, (W.current || 600) - 240),
          top:            Math.max(hoveredNode.sy - 80, 10),
          width:          220,
          background:     "rgba(13,11,8,0.91)",
          border:         "1px solid rgba(13,11,8,0.14)",
          borderRadius:   12,
          padding:        "11px 14px",
          backdropFilter: "blur(12px)",
          pointerEvents:  "none",
          zIndex:         20,
          boxShadow:      "0 8px 28px rgba(13,11,8,0.14)",
        }}>
          <div style={{
            color: "rgba(245,240,232,0.95)",
            fontFamily: '"Be Vietnam Pro",sans-serif',
            fontWeight: 700, fontSize: 12, marginBottom: 5,
          }}>
            {hoveredNode.node.label.replace(/_/g, " ")}
          </div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: hoveredNode.node.lastText ? 7 : 0 }}>
            <span style={{
              padding: "2px 7px", borderRadius: 5,
              background: "rgba(245,240,232,0.07)",
              color: "rgba(245,240,232,0.45)",
              fontFamily: '"Be Vietnam Pro",sans-serif',
              fontSize: 9, fontWeight: 600,
            }}>
              {hoveredNode.node.type}
            </span>
            {hoveredNode.node.turnCount != null && hoveredNode.node.turnCount > 0 && (
              <span style={{
                padding: "2px 7px", borderRadius: 5,
                background: "rgba(140,106,58,0.14)",
                color: "rgba(201,145,58,0.9)",
                fontFamily: '"Be Vietnam Pro",sans-serif',
                fontSize: 9, fontWeight: 600,
              }}>
                {hoveredNode.node.turnCount} turn{hoveredNode.node.turnCount !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          {hoveredNode.node.lastText && (
            <div style={{
              color: "rgba(245,240,232,0.62)",
              fontFamily: '"Be Vietnam Pro",sans-serif',
              fontSize: 9.5, lineHeight: 1.6,
              borderTop: "1px solid rgba(245,240,232,0.07)",
              paddingTop: 7, marginTop: 2,
              fontStyle: "italic",
            }}>
              &ldquo;{hoveredNode.node.lastText.slice(0, 160)}{hoveredNode.node.lastText.length > 160 ? "…" : ""}&rdquo;
            </div>
          )}
        </div>
      )}
    </div>
  );
}
