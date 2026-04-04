"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import * as THREE from "three";
import styles from "@/app/simulate/styles.module.css";

// ── Types ─────────────────────────────────────────────────────────────

export interface GraphNode {
  id: string;
  type: "agent" | "stage" | "monitor" | "synthesis";
  label: string;
  clusterId: string;
  lastText?: string;
  turnCount?: number;
  confidence?: number;
  reached?: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  active: boolean;
}

export interface GraphCluster {
  id: string;
  label: string;
  type: "stage" | "agents";
}

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: GraphCluster[];
  running: boolean;
}

// ── Palette ───────────────────────────────────────────────────────────

const AGENT_COLORS = [
  0xc9913a, // gold
  0x8c6a3a, // brown-gold
  0xa78bfa, // violet
  0x60a5fa, // blue
  0x34d399, // emerald
  0xf472b6, // pink
  0x22d3ee, // cyan
  0xfb923c, // orange
];

const STAGE_COLOR = 0xede8df;
const MONITOR_COLOR = 0x86efac;
const SYNTHESIS_COLOR = 0xa78bfa;

function nodeColor(node: GraphNode, idx: number): number {
  if (node.type === "stage") return STAGE_COLOR;
  if (node.type === "monitor") return MONITOR_COLOR;
  if (node.type === "synthesis") return SYNTHESIS_COLOR;
  return AGENT_COLORS[idx % AGENT_COLORS.length];
}

// ── Force layout (simple spring-repulsion in 3D) ──────────────────────

interface PhysNode {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  clusterId: string;
}

function buildPhysNodes(
  nodes: GraphNode[],
  existing: Map<string, PhysNode>
): Map<string, PhysNode> {
  const next = new Map<string, PhysNode>();
  // Group by cluster to seed positions
  const clusterCenters = new Map<string, { x: number; y: number; z: number }>();
  let ci = 0;
  for (const n of nodes) {
    if (!clusterCenters.has(n.clusterId)) {
      const angle = (ci * Math.PI * 2) / Math.max(1, 8);
      const r = 4 + ci * 1.2;
      clusterCenters.set(n.clusterId, {
        x: Math.cos(angle) * r,
        y: (Math.random() - 0.5) * 2,
        z: Math.sin(angle) * r,
      });
      ci++;
    }
  }

  for (const n of nodes) {
    if (existing.has(n.id)) {
      next.set(n.id, existing.get(n.id)!);
    } else {
      const c = clusterCenters.get(n.clusterId) ?? { x: 0, y: 0, z: 0 };
      next.set(n.id, {
        id: n.id,
        x: c.x + (Math.random() - 0.5) * 2,
        y: c.y + (Math.random() - 0.5) * 2,
        z: c.z + (Math.random() - 0.5) * 2,
        vx: 0,
        vy: 0,
        vz: 0,
        clusterId: n.clusterId,
      });
    }
  }
  return next;
}

function tickForce(phys: Map<string, PhysNode>, edges: GraphEdge[]): void {
  const arr = Array.from(phys.values());
  const REPEL = 3.5;
  const REPEL_DIST = 3.5;
  const ATTRACT = 0.012;
  const CLUSTER_ATTRACT = 0.025;
  const DAMP = 0.85;

  // Repulsion
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      const a = arr[i];
      const b = arr[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
      if (dist < REPEL_DIST) {
        const f = REPEL / (dist * dist);
        a.vx += (dx / dist) * f;
        a.vy += (dy / dist) * f;
        a.vz += (dz / dist) * f;
        b.vx -= (dx / dist) * f;
        b.vy -= (dy / dist) * f;
        b.vz -= (dz / dist) * f;
      }
    }
  }

  // Edge spring attraction
  for (const e of edges) {
    const a = phys.get(e.from);
    const b = phys.get(e.to);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    a.vx += dx * ATTRACT;
    a.vy += dy * ATTRACT;
    a.vz += dz * ATTRACT;
    b.vx -= dx * ATTRACT;
    b.vy -= dy * ATTRACT;
    b.vz -= dz * ATTRACT;
  }

  // Cluster center pull (nodes in same cluster attract to each other)
  const clusterPos = new Map<string, { x: number; y: number; z: number; n: number }>();
  for (const p of arr) {
    const c = clusterPos.get(p.clusterId) ?? { x: 0, y: 0, z: 0, n: 0 };
    c.x += p.x; c.y += p.y; c.z += p.z; c.n++;
    clusterPos.set(p.clusterId, c);
  }
  for (const p of arr) {
    const c = clusterPos.get(p.clusterId);
    if (!c || c.n < 2) continue;
    const cx = c.x / c.n;
    const cy = c.y / c.n;
    const cz = c.z / c.n;
    p.vx += (cx - p.x) * CLUSTER_ATTRACT;
    p.vy += (cy - p.y) * CLUSTER_ATTRACT;
    p.vz += (cz - p.z) * CLUSTER_ATTRACT;
  }

  // Integrate
  for (const p of arr) {
    p.vx *= DAMP;
    p.vy *= DAMP;
    p.vz *= DAMP;
    p.x += p.vx;
    p.y += p.vy;
    p.z += p.vz;
  }
}

// ── Tooltip data ──────────────────────────────────────────────────────

interface TooltipData {
  x: number;
  y: number;
  node: GraphNode;
}

// ── Main component ────────────────────────────────────────────────────

export default function SimulateGraph3D({ nodes, edges, clusters, running }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);

  // Three.js refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rafRef = useRef<number>(0);

  // Object maps
  const nodeMeshes = useRef<Map<string, THREE.Mesh>>(new Map());
  const edgeLines = useRef<Map<string, THREE.Line>>(new Map());
  const clusterSpheres = useRef<Map<string, THREE.Mesh>>(new Map());
  const physNodes = useRef<Map<string, PhysNode>>(new Map());
  const edgeParticles = useRef<Map<string, { obj: THREE.Points; t: number }>>(new Map());

  // Camera orbit state
  const isDragging = useRef(false);
  const prevMouse = useRef({ x: 0, y: 0 });
  const theta = useRef(0.3);
  const phi = useRef(Math.PI / 3.5);
  const radius = useRef(18);

  // Raycasting for hover
  const raycaster = useRef(new THREE.Raycaster());
  const mouse2d = useRef(new THREE.Vector2(-9999, -9999));
  const nodesDataRef = useRef<GraphNode[]>([]);

  // Keep nodes data ref in sync
  useEffect(() => {
    nodesDataRef.current = nodes;
  }, [nodes]);

  // ── Init scene ────────────────────────────────────────────────────

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0xf5f0e8, 1);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Fog for depth feel
    scene.fog = new THREE.FogExp2(0xf5f0e8, 0.04);

    // Camera
    const camera = new THREE.PerspectiveCamera(
      50,
      mount.clientWidth / mount.clientHeight,
      0.1,
      200
    );
    cameraRef.current = camera;

    // Ambient + directional light
    const ambient = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xfff5e8, 1.4);
    dir.position.set(10, 14, 8);
    scene.add(dir);

    // Grid helper (subtle)
    const grid = new THREE.GridHelper(40, 40, 0xede8df, 0xede8df);
    (grid.material as THREE.Material).opacity = 0.35;
    (grid.material as THREE.Material).transparent = true;
    grid.position.y = -4;
    scene.add(grid);

    // Resize handler
    const onResize = () => {
      if (!mount || !renderer || !camera) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(rafRef.current);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  // ── Update graph objects when nodes/edges change ───────────────────

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Update phys nodes
    physNodes.current = buildPhysNodes(nodes, physNodes.current);

    // Remove stale node meshes
    for (const [id, mesh] of nodeMeshes.current) {
      if (!nodes.find((n) => n.id === id)) {
        scene.remove(mesh);
        nodeMeshes.current.delete(id);
      }
    }

    // Add new node meshes
    const agentIdx = new Map<string, number>();
    let aCount = 0;
    for (const node of nodes) {
      if (node.type === "agent") {
        if (!agentIdx.has(node.id)) agentIdx.set(node.id, aCount++);
      }
    }

    for (const node of nodes) {
      if (!nodeMeshes.current.has(node.id)) {
        const idx = agentIdx.get(node.id) ?? 0;
        const color = nodeColor(node, idx);
        const radius = node.type === "stage" ? 0.22 : 0.18;
        const geo = new THREE.SphereGeometry(radius, 20, 20);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.35,
          metalness: 0.15,
          emissive: color,
          emissiveIntensity: 0.08,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData = { nodeId: node.id };
        scene.add(mesh);
        nodeMeshes.current.set(node.id, mesh);
      }
    }

    // Update cluster spheres
    for (const [id, mesh] of clusterSpheres.current) {
      if (!clusters.find((c) => c.id === id)) {
        scene.remove(mesh);
        clusterSpheres.current.delete(id);
      }
    }
    for (const cluster of clusters) {
      if (!clusterSpheres.current.has(cluster.id)) {
        const geo = new THREE.SphereGeometry(2.2, 32, 32);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xe3ddd4,
          transparent: true,
          opacity: 0.12,
          roughness: 1,
          side: THREE.BackSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData = { clusterId: cluster.id };
        scene.add(mesh);
        clusterSpheres.current.set(cluster.id, mesh);
      }
    }

    // Update edge lines
    const edgeKey = (e: GraphEdge) => `${e.from}->${e.to}`;
    for (const [key, line] of edgeLines.current) {
      if (!edges.find((e) => edgeKey(e) === key)) {
        scene.remove(line);
        edgeLines.current.delete(key);
      }
    }
    for (const edge of edges) {
      const key = edgeKey(edge);
      if (!edgeLines.current.has(key)) {
        const geo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(1, 0, 0),
        ]);
        const mat = new THREE.LineBasicMaterial({
          color: 0xb8b3ae,
          transparent: true,
          opacity: 0.35,
        });
        const line = new THREE.Line(geo, mat);
        line.userData = { edgeKey: key };
        scene.add(line);
        edgeLines.current.set(key, line);

        // Animated particle along the edge
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute(
          "position",
          new THREE.Float32BufferAttribute([0, 0, 0], 3)
        );
        const pMat = new THREE.PointsMaterial({
          color: 0xc9913a,
          size: 0.1,
          transparent: true,
          opacity: 0.9,
        });
        const pts = new THREE.Points(pGeo, pMat);
        scene.add(pts);
        edgeParticles.current.set(key, { obj: pts, t: Math.random() });
      }
    }

    // Remove stale particles
    for (const [key, { obj }] of edgeParticles.current) {
      if (!edges.find((e) => edgeKey(e) === key)) {
        scene.remove(obj);
        edgeParticles.current.delete(key);
      }
    }
  }, [nodes, edges, clusters]);

  // ── Animation loop ────────────────────────────────────────────────

  const animate = useCallback(() => {
    rafRef.current = requestAnimationFrame(animate);

    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!scene || !renderer || !camera) return;

    // Run force ticks
    if (running || physNodes.current.size > 0) {
      for (let i = 0; i < 3; i++) tickForce(physNodes.current, edges);
    }

    // Update node mesh positions
    for (const [id, mesh] of nodeMeshes.current) {
      const p = physNodes.current.get(id);
      if (p) {
        mesh.position.lerp(new THREE.Vector3(p.x, p.y, p.z), 0.12);
      }
    }

    // Update cluster sphere positions
    const clusterCenters = new Map<string, THREE.Vector3>();
    for (const [, p] of physNodes.current) {
      const cur = clusterCenters.get(p.clusterId) ?? new THREE.Vector3(0, 0, 0);
      cur.add(new THREE.Vector3(p.x, p.y, p.z));
      clusterCenters.set(p.clusterId, cur);
    }
    const clusterCounts = new Map<string, number>();
    for (const [, p] of physNodes.current) {
      clusterCounts.set(p.clusterId, (clusterCounts.get(p.clusterId) ?? 0) + 1);
    }
    for (const [id, mesh] of clusterSpheres.current) {
      const center = clusterCenters.get(id);
      const count = clusterCounts.get(id) ?? 1;
      if (center) {
        const avg = center.clone().divideScalar(count);
        mesh.position.lerp(avg, 0.08);
      }
    }

    // Update edge lines
    for (const edge of edges) {
      const key = `${edge.from}->${edge.to}`;
      const line = edgeLines.current.get(key);
      const fromP = physNodes.current.get(edge.from);
      const toP = physNodes.current.get(edge.to);
      if (line && fromP && toP) {
        const positions = (line.geometry.attributes.position as THREE.BufferAttribute);
        positions.setXYZ(0, fromP.x, fromP.y, fromP.z);
        positions.setXYZ(1, toP.x, toP.y, toP.z);
        positions.needsUpdate = true;

        // Active edges glow
        (line.material as THREE.LineBasicMaterial).opacity = edge.active ? 0.7 : 0.25;
        (line.material as THREE.LineBasicMaterial).color.set(
          edge.active ? 0xc9913a : 0xb8b3ae
        );
      }

      // Animate particle along edge
      const particle = edgeParticles.current.get(key);
      if (particle && fromP && toP) {
        particle.t = (particle.t + 0.008) % 1;
        const px = fromP.x + (toP.x - fromP.x) * particle.t;
        const py = fromP.y + (toP.y - fromP.y) * particle.t;
        const pz = fromP.z + (toP.z - fromP.z) * particle.t;
        const pos = particle.obj.geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, px, py, pz);
        pos.needsUpdate = true;
        (particle.obj.material as THREE.PointsMaterial).opacity = edge.active ? 0.9 : 0.3;
      }
    }

    // Auto-rotate camera when not dragging
    if (!isDragging.current) {
      theta.current += 0.002;
    }

    // Camera orbit
    const cx = radius.current * Math.sin(phi.current) * Math.cos(theta.current);
    const cy = radius.current * Math.cos(phi.current);
    const cz = radius.current * Math.sin(phi.current) * Math.sin(theta.current);
    camera.position.set(cx, cy, cz);
    camera.lookAt(0, 0, 0);

    // Raycasting for hover tooltip
    raycaster.current.setFromCamera(mouse2d.current, camera);
    const meshArr = Array.from(nodeMeshes.current.values());
    const intersects = raycaster.current.intersectObjects(meshArr);

    if (intersects.length > 0) {
      const hit = intersects[0].object;
      const nodeId = hit.userData.nodeId as string;
      const nd = nodesDataRef.current.find((n) => n.id === nodeId);
      if (nd && mountRef.current) {
        const screenPos = new THREE.Vector3();
        hit.getWorldPosition(screenPos);
        screenPos.project(camera);
        const w = mountRef.current.clientWidth;
        const h = mountRef.current.clientHeight;
        const sx = ((screenPos.x + 1) / 2) * w;
        const sy = ((-screenPos.y + 1) / 2) * h;
        setTooltip({ x: sx, y: sy, node: nd });
      }
    } else {
      setTooltip(null);
    }

    renderer.render(scene, camera);
  }, [edges, running]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [animate]);

  // ── Mouse / touch orbit controls ──────────────────────────────────

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const onMouseDown = (e: MouseEvent) => {
      isDragging.current = true;
      prevMouse.current = { x: e.clientX, y: e.clientY };
    };
    const onMouseMove = (e: MouseEvent) => {
      // Update raycaster mouse
      const rect = mount.getBoundingClientRect();
      mouse2d.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse2d.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (!isDragging.current) return;
      const dx = e.clientX - prevMouse.current.x;
      const dy = e.clientY - prevMouse.current.y;
      theta.current -= dx * 0.008;
      phi.current = Math.max(0.15, Math.min(Math.PI - 0.15, phi.current + dy * 0.008));
      prevMouse.current = { x: e.clientX, y: e.clientY };
    };
    const onMouseUp = () => { isDragging.current = false; };
    const onWheel = (e: WheelEvent) => {
      radius.current = Math.max(6, Math.min(40, radius.current + e.deltaY * 0.025));
    };
    const onMouseLeave = () => {
      mouse2d.current.set(-9999, -9999);
      setTooltip(null);
    };

    mount.addEventListener("mousedown", onMouseDown);
    mount.addEventListener("mousemove", onMouseMove);
    mount.addEventListener("mouseup", onMouseUp);
    mount.addEventListener("wheel", onWheel, { passive: true });
    mount.addEventListener("mouseleave", onMouseLeave);

    return () => {
      mount.removeEventListener("mousedown", onMouseDown);
      mount.removeEventListener("mousemove", onMouseMove);
      mount.removeEventListener("mouseup", onMouseUp);
      mount.removeEventListener("wheel", onWheel);
      mount.removeEventListener("mouseleave", onMouseLeave);
    };
  }, []);

  // ── Render ────────────────────────────────────────────────────────

  const hasNodes = nodes.length > 0;

  return (
    <div ref={mountRef} style={{ width: "100%", height: "100%", position: "relative", cursor: "grab" }}>
      {!hasNodes && (
        <div className={styles.graphEmpty}>
          <div className={styles.graphEmptyIcon}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="3" />
              <circle cx="4" cy="6" r="2" />
              <circle cx="20" cy="6" r="2" />
              <circle cx="4" cy="18" r="2" />
              <circle cx="20" cy="18" r="2" />
              <line x1="6" y1="6.5" x2="10" y2="11" />
              <line x1="18" y1="6.5" x2="14" y2="11" />
              <line x1="6" y1="17.5" x2="10" y2="13" />
              <line x1="18" y1="17.5" x2="14" y2="13" />
            </svg>
          </div>
          <p className={styles.graphEmptyText}>Simulation Space</p>
          <p className={styles.graphEmptySub}>
            {running
              ? "Agents are initializing — nodes will appear here shortly…"
              : "Start the simulation to see the 3D agent network"}
          </p>
        </div>
      )}

      {tooltip && (
        <div
          className={styles.nodeTooltip}
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div className={styles.tooltipName}>{tooltip.node.label}</div>
          <div className={styles.tooltipMeta}>
            {tooltip.node.type}
            {tooltip.node.turnCount != null
              ? ` · ${tooltip.node.turnCount} turn${tooltip.node.turnCount !== 1 ? "s" : ""}`
              : ""}
            {tooltip.node.confidence != null
              ? ` · ${(tooltip.node.confidence * 100).toFixed(0)}% confidence`
              : ""}
          </div>
          {tooltip.node.lastText && (
            <div className={styles.tooltipText}>{tooltip.node.lastText}</div>
          )}
        </div>
      )}
    </div>
  );
}
