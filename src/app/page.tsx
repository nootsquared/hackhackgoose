"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SimulationDiagram from "@/components/SimulationDiagram";

// ── Types ──────────────────────────────────────────────────────────────────

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

// ── Particle Network Canvas ────────────────────────────────────────────────

function ParticleNet() {
  const cvs = useRef<HTMLCanvasElement>(null);
  const mouse = useRef({ x: -9999, y: -9999 });
  const raf = useRef(0);

  useEffect(() => {
    const c = cvs.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    let W = 0,
      H = 0;

    const resize = () => {
      W = c.width = window.innerWidth;
      H = c.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const N = Math.min(90, Math.floor((window.innerWidth * window.innerHeight) / 11000));
    const D_MAX = 160;
    const M_R = 210;
    const V_MAX = 0.65;

    const pts: Particle[] = Array.from({ length: N }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      r: Math.random() * 1.3 + 0.35,
      alpha: Math.random() * 0.32 + 0.08,
    }));

    const frame = () => {
      ctx.clearRect(0, 0, W, H);
      const { x: mx, y: my } = mouse.current;

      for (const p of pts) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) { p.x = 0; p.vx *= -1; }
        if (p.x > W) { p.x = W; p.vx *= -1; }
        if (p.y < 0) { p.y = 0; p.vy *= -1; }
        if (p.y > H) { p.y = H; p.vy *= -1; }

        const dx = p.x - mx;
        const dy = p.y - my;
        const d = Math.hypot(dx, dy);
        if (d < M_R && d > 0) {
          const f = (1 - d / M_R) * 0.011;
          p.vx += (dx / d) * f;
          p.vy += (dy / d) * f;
        }

        const s = Math.hypot(p.vx, p.vy);
        if (s > V_MAX) {
          p.vx = (p.vx / s) * V_MAX;
          p.vy = (p.vy / s) * V_MAX;
        }
      }

      for (let i = 0; i < pts.length - 1; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
          if (d < D_MAX) {
            const a = (1 - d / D_MAX) * 0.2;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.strokeStyle = `rgba(201,145,58,${a})`;
            ctx.lineWidth = 0.65;
            ctx.stroke();
          }
        }
      }

      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(201,145,58,${p.alpha})`;
        ctx.fill();
      }

      raf.current = requestAnimationFrame(frame);
    };

    frame();

    const onMove = (e: MouseEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", onMove);

    return () => {
      cancelAnimationFrame(raf.current);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  return (
    <canvas
      ref={cvs}
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
}

// ── Scroll reveal hook ─────────────────────────────────────────────────────

function useInView() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return { ref, visible };
}

// ── Divider SVG ────────────────────────────────────────────────────────────

function GoldDivider() {
  return (
    <svg
      width="100%"
      height="1"
      viewBox="0 0 600 1"
      preserveAspectRatio="none"
      style={{ display: "block" }}
    >
      <defs>
        <linearGradient id="gd" x1="0" y1="0" x2="600" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0B0A08" stopOpacity="0" />
          <stop offset="0.5" stopColor="#C9913A" stopOpacity="0.45" />
          <stop offset="1" stopColor="#0B0A08" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" y1="0.5" x2="600" y2="0.5" stroke="url(#gd)" strokeWidth="1" />
    </svg>
  );
}

// ── Landing Page ───────────────────────────────────────────────────────────

export default function Landing() {
  const [mounted, setMounted] = useState(false);
  const [heroIn, setHeroIn] = useState(false);
  const processSection = useInView();
  const ctaSection = useInView();

  useEffect(() => {
    setMounted(true);
    const t = setTimeout(() => setHeroIn(true), 90);
    return () => clearTimeout(t);
  }, []);

  // Staggered hero entrance helper
  const enter = (delayMs: number): React.CSSProperties => ({
    transition: `opacity 1.1s cubic-bezier(0.16,1,0.3,1) ${delayMs}ms, transform 1.1s cubic-bezier(0.16,1,0.3,1) ${delayMs}ms`,
    opacity: heroIn ? 1 : 0,
    transform: heroIn ? "translateY(0px)" : "translateY(30px)",
  });

  const reveal = (visible: boolean, delayMs = 0): React.CSSProperties => ({
    transition: `opacity 0.95s cubic-bezier(0.16,1,0.3,1) ${delayMs}ms, transform 0.95s cubic-bezier(0.16,1,0.3,1) ${delayMs}ms`,
    opacity: visible ? 1 : 0,
    transform: visible ? "translateY(0px)" : "translateY(44px)",
  });

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0B0A08",
        color: "#EDE5D0",
        overflowX: "hidden",
        position: "relative",
      }}
    >
      {/* Film grain overlay */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          zIndex: 1,
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.72' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundSize: "512px 512px",
          opacity: 0.032,
          mixBlendMode: "overlay",
        }}
      />

      {/* Ambient warm glows */}
      <div
        className="fixed pointer-events-none"
        style={{
          top: "-35%",
          right: "-18%",
          width: "750px",
          height: "750px",
          background: "radial-gradient(circle, rgba(201,145,58,0.055) 0%, transparent 60%)",
          zIndex: 0,
        }}
      />
      <div
        className="fixed pointer-events-none"
        style={{
          bottom: "-30%",
          left: "-18%",
          width: "620px",
          height: "620px",
          background: "radial-gradient(circle, rgba(201,145,58,0.038) 0%, transparent 60%)",
          zIndex: 0,
        }}
      />

      {/* Particle network */}
      {mounted && <ParticleNet />}

      {/* ── NAV ─────────────────────────────────────────────────────────── */}
      <nav
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "1.4rem 3rem",
          borderBottom: "1px solid rgba(201,145,58,0.07)",
        }}
      >
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <circle cx="9" cy="9" r="8" stroke="#C9913A" strokeWidth="1.2" />
            <circle cx="9" cy="9" r="3" stroke="#C9913A" strokeWidth="1" opacity="0.5" />
            <line x1="9" y1="1" x2="9" y2="17" stroke="#C9913A" strokeWidth="0.8" opacity="0.3" />
            <line x1="1" y1="9" x2="17" y2="9" stroke="#C9913A" strokeWidth="0.8" opacity="0.3" />
          </svg>
          <span
            style={{
              fontFamily: "var(--font-headline)",
              fontWeight: 800,
              fontSize: "1.2rem",
              letterSpacing: "-0.04em",
              color: "#EDE5D0",
            }}
          >
            Meridian
          </span>
        </div>

        {/* Right side */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          {/* System ready indicator */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.45rem",
              marginRight: "0.75rem",
            }}
          >
            <span
              style={{
                width: "5px",
                height: "5px",
                borderRadius: "50%",
                background: "#C9913A",
                display: "inline-block",
                animation: "blink-gold 2.4s ease-in-out infinite",
              }}
            />
            <span
              style={{
                fontFamily: "var(--font-label)",
                fontSize: "0.6rem",
                color: "rgba(201,145,58,0.55)",
                letterSpacing: "0.18em",
                textTransform: "uppercase",
              }}
            >
              System Ready
            </span>
          </div>

          <button
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontFamily: "var(--font-label)",
              fontSize: "0.8rem",
              color: "#5A5550",
              letterSpacing: "0.02em",
              padding: "0.5rem 1rem",
              transition: "color 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "#EDE5D0")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "#5A5550")}
          >
            Sign In
          </button>

          <Link
            href="/pond"
            style={{
              background: "#C9913A",
              color: "#0B0A08",
              padding: "0.55rem 1.4rem",
              borderRadius: "0.45rem",
              fontFamily: "var(--font-headline)",
              fontWeight: 700,
              fontSize: "0.82rem",
              textDecoration: "none",
              letterSpacing: "-0.01em",
              display: "inline-block",
              transition: "background 0.2s, transform 0.15s",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLAnchorElement).style.background = "#DFA840";
              (e.currentTarget as HTMLAnchorElement).style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLAnchorElement).style.background = "#C9913A";
              (e.currentTarget as HTMLAnchorElement).style.transform = "translateY(0)";
            }}
          >
            Start Simulation
          </Link>
        </div>
      </nav>

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section
        style={{
          position: "relative",
          zIndex: 10,
          minHeight: "calc(100vh - 69px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: "4rem 2rem 5rem",
        }}
      >
        {/* Overline label */}
        <div style={{ ...enter(0), marginBottom: "2.25rem" }}>
          <span
            style={{
              fontFamily: "var(--font-label)",
              fontSize: "0.62rem",
              letterSpacing: "0.48em",
              color: "rgba(201,145,58,0.75)",
              textTransform: "uppercase",
            }}
          >
            Strategy Simulation Engine
          </span>
        </div>

        {/* H1 */}
        <div style={{ ...enter(100), marginBottom: "1.75rem" }}>
          <h1
            style={{
              fontFamily: "var(--font-headline)",
              fontWeight: 800,
              fontSize: "clamp(3.5rem, 9.5vw, 8.75rem)",
              lineHeight: 0.9,
              letterSpacing: "-0.048em",
              color: "#EDE5D0",
              margin: 0,
            }}
          >
            Your campaign,
            <br />
            <span style={{ color: "#C9913A" }}>stress&#8209;tested</span>
            <br />
            before launch.
          </h1>
        </div>

        {/* Gradient divider */}
        <div
          style={{
            ...enter(200),
            width: "100%",
            maxWidth: "500px",
            marginBottom: "2rem",
          }}
        >
          <GoldDivider />
        </div>

        {/* Subtext */}
        <div style={{ ...enter(290), marginBottom: "3.25rem" }}>
          <p
            style={{
              fontFamily: "var(--font-body)",
              color: "#5E5850",
              fontSize: "1.05rem",
              lineHeight: 1.8,
              maxWidth: "490px",
              margin: 0,
            }}
          >
            10–14 AI consumer personas across 3 demographic clusters react to
            your campaign strategies in real time — before you commit a single
            dollar of budget.
          </p>
        </div>

        {/* CTA buttons */}
        <div
          style={{
            ...enter(390),
            display: "flex",
            gap: "1rem",
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/pond"
            style={{
              background: "#C9913A",
              color: "#0B0A08",
              padding: "1.05rem 2.75rem",
              borderRadius: "0.65rem",
              fontFamily: "var(--font-headline)",
              fontWeight: 800,
              fontSize: "1.05rem",
              textDecoration: "none",
              letterSpacing: "-0.02em",
              display: "inline-block",
              transition: "background 0.2s, transform 0.15s, box-shadow 0.2s",
              boxShadow: "0 0 0 rgba(201,145,58,0)",
            }}
            onMouseEnter={(e) => {
              const a = e.currentTarget as HTMLAnchorElement;
              a.style.background = "#DFA840";
              a.style.transform = "translateY(-2px)";
              a.style.boxShadow = "0 8px 32px rgba(201,145,58,0.25)";
            }}
            onMouseLeave={(e) => {
              const a = e.currentTarget as HTMLAnchorElement;
              a.style.background = "#C9913A";
              a.style.transform = "translateY(0)";
              a.style.boxShadow = "0 0 0 rgba(201,145,58,0)";
            }}
          >
            Start Simulation →
          </Link>

          <button
            style={{
              background: "transparent",
              color: "#5A5550",
              border: "1px solid #252018",
              padding: "1.05rem 2.75rem",
              borderRadius: "0.65rem",
              fontFamily: "var(--font-headline)",
              fontWeight: 700,
              fontSize: "1.05rem",
              cursor: "pointer",
              letterSpacing: "-0.02em",
              transition: "color 0.2s, border-color 0.2s, transform 0.15s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = "#EDE5D0";
              e.currentTarget.style.borderColor = "#5A5550";
              e.currentTarget.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = "#5A5550";
              e.currentTarget.style.borderColor = "#252018";
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            Sign In
          </button>
        </div>

        {/* Scroll cue */}
        <div
          style={{
            ...enter(600),
            position: "absolute",
            bottom: "2.5rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.5rem",
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-label)",
              fontSize: "0.55rem",
              letterSpacing: "0.35em",
              color: "#302C28",
              textTransform: "uppercase",
            }}
          >
            Scroll
          </span>
          <div
            style={{
              width: "1px",
              height: "44px",
              background: "linear-gradient(to bottom, #3A352E, transparent)",
            }}
          />
        </div>
      </section>

      {/* ── MARQUEE ──────────────────────────────────────────────────────── */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          borderTop: "1px solid #191610",
          borderBottom: "1px solid #191610",
          overflow: "hidden",
          padding: "0.8rem 0",
        }}
      >
        <div
          style={{
            display: "flex",
            whiteSpace: "nowrap",
            animation: "marquee 38s linear infinite",
          }}
        >
          {[0, 1].map((i) => (
            <span
              key={i}
              style={{
                fontFamily: "var(--font-label)",
                fontSize: "0.62rem",
                letterSpacing: "0.22em",
                color: "#302C28",
                textTransform: "uppercase",
                paddingRight: "5rem",
                flexShrink: 0,
              }}
            >
              Consumer Intelligence &nbsp;·&nbsp; Campaign Simulation
              &nbsp;·&nbsp; Real-Time Market Reaction &nbsp;·&nbsp; Demographic
              Analysis &nbsp;·&nbsp; Strategy Optimization &nbsp;·&nbsp;
              Pre-Launch Testing &nbsp;·&nbsp; Sentiment Mapping &nbsp;·&nbsp;
              Multi-Persona Modelling &nbsp;&nbsp;&nbsp;
            </span>
          ))}
        </div>
      </div>

      {/* ── STATS BAR ────────────────────────────────────────────────────── */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexWrap: "wrap",
          borderBottom: "1px solid #191610",
        }}
      >
        {(
          [
            ["10–14", "AI Consumer Personas"],
            ["3", "Campaign Strategies"],
            ["3–4", "Demographic Clusters"],
            ["Real-Time", "Market Reaction"],
          ] as [string, string][]
        ).map(([val, label], i) => (
          <div key={i} style={{ display: "flex", alignItems: "center" }}>
            <div style={{ textAlign: "center", padding: "2.25rem 3.25rem" }}>
              <div
                style={{
                  fontFamily: "var(--font-headline)",
                  fontWeight: 800,
                  fontSize: "2rem",
                  letterSpacing: "-0.04em",
                  color: "#C9913A",
                  lineHeight: 1,
                  marginBottom: "0.3rem",
                }}
              >
                {val}
              </div>
              <div
                style={{
                  fontFamily: "var(--font-label)",
                  fontSize: "0.58rem",
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: "#3E3A35",
                }}
              >
                {label}
              </div>
            </div>
            {i < 3 && (
              <div
                style={{ width: "1px", height: "44px", background: "#191610" }}
              />
            )}
          </div>
        ))}
      </div>

      {/* ── ENGINE VISUALIZATION ─────────────────────────────────────────── */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "6rem 2.5rem 3rem",
        }}
      >
        {/* Section header */}
        <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
          <p
            style={{
              fontFamily: "var(--font-label)",
              fontSize: "0.62rem",
              letterSpacing: "0.45em",
              color: "rgba(201,145,58,0.65)",
              textTransform: "uppercase",
              marginBottom: "1.25rem",
            }}
          >
            The Engine
          </p>
          <h2
            style={{
              fontFamily: "var(--font-headline)",
              fontWeight: 800,
              fontSize: "clamp(2rem, 4vw, 3.25rem)",
              letterSpacing: "-0.044em",
              color: "#EDE5D0",
              lineHeight: 1.05,
              marginBottom: "1.25rem",
            }}
          >
            Watch the simulation think.
          </h2>
          <p
            style={{
              fontFamily: "var(--font-body)",
              color: "#4E4A45",
              fontSize: "0.95rem",
              maxWidth: "540px",
              margin: "0 auto",
              lineHeight: 1.75,
            }}
          >
            Three campaign variants run in parallel. Each one deploys a cluster of
            AI consumer personas that debate, react, and reach a verdict — while a
            goal sentinel monitors confidence in real time.
          </p>
        </div>

        {/* The live canvas */}
        <SimulationDiagram />

        {/* Key labels below */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1rem",
            marginTop: "1.5rem",
            padding: "0 0.5rem",
          }}
        >
          {[
            { label: "Brand Input", desc: "Plain-language brief fed to the compiler" },
            { label: "Variant Clusters", desc: "3 campaign angles run simultaneously" },
            { label: "Persona Dialogue", desc: "10–14 agents debate within each cluster" },
            { label: "Goal Sentinel", desc: "Monitors sentiment confidence in real time" },
            { label: "Final Playbook", desc: "The winning strategy, ranked and reasoned" },
          ].map(({ label, desc }) => (
            <div
              key={label}
              style={{
                flex: "1 1 160px",
                borderLeft: "1px solid #252018",
                paddingLeft: "1rem",
              }}
            >
              <p
                style={{
                  fontFamily: "var(--font-label)",
                  fontSize: "0.65rem",
                  letterSpacing: "0.1em",
                  color: "#C9913A",
                  marginBottom: "0.3rem",
                  textTransform: "uppercase",
                }}
              >
                {label}
              </p>
              <p
                style={{
                  fontFamily: "var(--font-body)",
                  fontSize: "0.78rem",
                  color: "#3E3A35",
                  lineHeight: 1.5,
                }}
              >
                {desc}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* ── HOW IT WORKS ─────────────────────────────────────────────────── */}
      <div
        ref={processSection.ref}
        style={{
          position: "relative",
          zIndex: 10,
          maxWidth: "1120px",
          margin: "0 auto",
          padding: "7rem 2.5rem",
          ...reveal(processSection.visible),
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "5rem" }}>
          <p
            style={{
              fontFamily: "var(--font-label)",
              fontSize: "0.62rem",
              letterSpacing: "0.45em",
              color: "rgba(201,145,58,0.65)",
              textTransform: "uppercase",
              marginBottom: "1.25rem",
            }}
          >
            The Process
          </p>
          <h2
            style={{
              fontFamily: "var(--font-headline)",
              fontWeight: 800,
              fontSize: "clamp(2rem, 4vw, 3.25rem)",
              letterSpacing: "-0.044em",
              color: "#EDE5D0",
              lineHeight: 1.05,
              margin: 0,
            }}
          >
            From brief to playbook
            <br />
            in minutes.
          </h2>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
            gap: "1.5rem",
          }}
        >
          {(
            [
              {
                n: "01",
                title: "Brief your brand",
                body: "Describe your product, audience, price point, and differentiators in plain language. No structured forms, no templates.",
                glyph: "◈",
              },
              {
                n: "02",
                title: "The crowd reacts",
                body: "10–14 AI consumer personas across 3 demographic clusters evaluate three distinct campaign strategies — in real time.",
                glyph: "◉",
              },
              {
                n: "03",
                title: "Get your playbook",
                body: "See which angle resonated, which segments converted, and receive a concrete action plan to take into your actual campaign.",
                glyph: "✦",
              },
            ] as { n: string; title: string; body: string; glyph: string }[]
          ).map(({ n, title, body, glyph }) => (
            <div
              key={n}
              style={{
                background: "#0F0E0C",
                border: "1px solid #201D18",
                borderRadius: "1.25rem",
                padding: "2.5rem",
                transition: "border-color 0.3s, transform 0.3s, box-shadow 0.3s",
                cursor: "default",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = "rgba(201,145,58,0.28)";
                e.currentTarget.style.transform = "translateY(-5px)";
                e.currentTarget.style.boxShadow =
                  "0 12px 40px rgba(0,0,0,0.35)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "#201D18";
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  marginBottom: "2.25rem",
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-headline)",
                    fontWeight: 800,
                    fontSize: "3.75rem",
                    lineHeight: 1,
                    color: "rgba(201,145,58,0.1)",
                    letterSpacing: "-0.04em",
                  }}
                >
                  {n}
                </span>
                <span style={{ color: "#C9913A", fontSize: "1.1rem", opacity: 0.55 }}>
                  {glyph}
                </span>
              </div>
              <h3
                style={{
                  fontFamily: "var(--font-headline)",
                  fontWeight: 700,
                  fontSize: "1.2rem",
                  color: "#EDE5D0",
                  letterSpacing: "-0.025em",
                  marginBottom: "0.75rem",
                }}
              >
                {title}
              </h3>
              <p
                style={{
                  fontFamily: "var(--font-body)",
                  color: "#4E4A45",
                  fontSize: "0.88rem",
                  lineHeight: 1.8,
                  margin: 0,
                }}
              >
                {body}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* ── BOTTOM CTA ───────────────────────────────────────────────────── */}
      <div
        ref={ctaSection.ref}
        style={{
          position: "relative",
          zIndex: 10,
          textAlign: "center",
          padding: "4rem 2rem 7rem",
          ...reveal(ctaSection.visible, 80),
        }}
      >
        {/* Vertical rule */}
        <svg
          width="1"
          height="72"
          style={{ display: "block", margin: "0 auto 4.5rem" }}
        >
          <line
            x1="0.5"
            y1="0"
            x2="0.5"
            y2="72"
            stroke="#252018"
            strokeWidth="1"
          />
        </svg>

        <p
          style={{
            fontFamily: "var(--font-label)",
            fontSize: "0.62rem",
            letterSpacing: "0.45em",
            color: "rgba(201,145,58,0.65)",
            textTransform: "uppercase",
            marginBottom: "1.5rem",
          }}
        >
          Begin Now
        </p>

        <h2
          style={{
            fontFamily: "var(--font-headline)",
            fontWeight: 800,
            fontSize: "clamp(2.75rem, 6.5vw, 5.5rem)",
            letterSpacing: "-0.048em",
            color: "#EDE5D0",
            lineHeight: 0.92,
            marginBottom: "1.75rem",
          }}
        >
          Ready to simulate?
        </h2>

        <p
          style={{
            fontFamily: "var(--font-body)",
            color: "#4E4A45",
            fontSize: "1.05rem",
            marginBottom: "3.25rem",
          }}
        >
          Run your first simulation in under 5 minutes. No setup required.
        </p>

        <Link
          href="/pond"
          style={{
            background: "#C9913A",
            color: "#0B0A08",
            padding: "1.2rem 3.75rem",
            borderRadius: "0.8rem",
            fontFamily: "var(--font-headline)",
            fontWeight: 800,
            fontSize: "1.2rem",
            textDecoration: "none",
            letterSpacing: "-0.025em",
            display: "inline-block",
            transition: "background 0.2s, transform 0.15s, box-shadow 0.2s",
          }}
          onMouseEnter={(e) => {
            const a = e.currentTarget as HTMLAnchorElement;
            a.style.background = "#DFA840";
            a.style.transform = "translateY(-3px)";
            a.style.boxShadow = "0 12px 40px rgba(201,145,58,0.28)";
          }}
          onMouseLeave={(e) => {
            const a = e.currentTarget as HTMLAnchorElement;
            a.style.background = "#C9913A";
            a.style.transform = "translateY(0)";
            a.style.boxShadow = "none";
          }}
        >
          Start Simulation →
        </Link>
      </div>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <footer
        style={{
          position: "relative",
          zIndex: 10,
          textAlign: "center",
          padding: "1.5rem",
          borderTop: "1px solid #191610",
          fontFamily: "var(--font-label)",
          fontSize: "0.58rem",
          letterSpacing: "0.32em",
          color: "#2A2720",
          textTransform: "uppercase",
        }}
      >
        Meridian &nbsp;·&nbsp; Strategy Simulation Engine &nbsp;·&nbsp; 2026
      </footer>
    </div>
  );
}
