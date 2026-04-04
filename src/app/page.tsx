"use client";

import { useRef, useEffect, useState, useCallback, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SimulationDiagram from "@/components/SimulationDiagram";
import { motion, type Variants } from "framer-motion";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

// ── Design tokens ──────────────────────────────────────────────────────────
const T = {
  cream:     "#F5F0E8",
  creamDim:  "#EDE8DF",
  creamDeep: "#E3DDD4",
  ink:       "#0D0B08",
  inkSoft:   "#6B6460",
  inkFaint:  "#B8B3AE",
  gold:      "#8C6A3A",
  border:    "rgba(13,11,8,0.08)",
  borderMid: "rgba(13,11,8,0.12)",
} as const;

// ── Fonts shorthand ────────────────────────────────────────────────────────
const F = {
  headline: "var(--font-headline)",
  body:     "var(--font-body)",
  label:    "var(--font-label)",
} as const;

// ── Framer Motion variants ─────────────────────────────────────────────────

const heroVariants: Variants = {
  hidden: { opacity: 0, y: 28 },
  visible: (delay: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: delay * 0.001,
      duration: 1.1,
      ease: [0.16, 1, 0.3, 1],
    },
  }),
};

// ── Flat oscillating grid canvas ───────────────────────────────────────────
//   Top-down orthographic grid that gently oscillates ±20° around its center.
//   No perspective distortion — stays perfectly flat and clean.

function SpinningGrid({ heroSectionRef }: { heroSectionRef: RefObject<HTMLElement | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const angleRef = useRef(0);
  const hoverCellRef = useRef<{ ix: number; jz: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    const start = performance.now();
    let W = 0, H = 0;

    const setSize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      W = canvas.width = rect.width * dpr;
      H = canvas.height = rect.height * dpr;
    };
    setSize();
    requestAnimationFrame(setSize);
    window.addEventListener("resize", setSize);

    // Grid extends far enough that rotating ±20° never reveals empty corners
    const STEP = 82;
    const N    = 22;  // ±22 cells — diagonal at full rotation always covers viewport

    const screenToCell = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const px = (clientX - rect.left) * scaleX;
      const py = (clientY - rect.top) * scaleY;
      const angle = angleRef.current;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const dx = px - cx;
      const dy = py - cy;
      const gx = dx * cosA + dy * sinA;
      const gz = -dx * sinA + dy * cosA;
      const ix = Math.floor(gx / STEP);
      const jz = Math.floor(gz / STEP);
      if (ix < -N || ix >= N || jz < -N || jz >= N) return null;
      return { ix, jz };
    };

    const hero = heroSectionRef.current;
    const onMove = (e: MouseEvent) => {
      hoverCellRef.current = screenToCell(e.clientX, e.clientY);
    };
    const onLeave = () => {
      hoverCellRef.current = null;
    };
    hero?.addEventListener("mousemove", onMove);
    hero?.addEventListener("mouseleave", onLeave);

    function render(now: number) {
      ctx.clearRect(0, 0, W, H);

      const elapsed = (now - start) / 1000;

      // Slow sinusoidal oscillation: full swing takes ~38 s, amplitude ±22°
      const angle = Math.sin(elapsed * 0.165) * 0.38;
      angleRef.current = angle;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const cx = W / 2;
      const cy = H / 2;

      const hover = hoverCellRef.current;
      if (hover) {
        const { ix, jz } = hover;
        const x0 = ix * STEP;
        const z0 = jz * STEP;
        const x1 = (ix + 1) * STEP;
        const z1 = (jz + 1) * STEP;
        const corners: [number, number][] = [
          [x0, z0],
          [x1, z0],
          [x1, z1],
          [x0, z1],
        ];
        ctx.beginPath();
        for (let c = 0; c < 4; c++) {
          const [gx, gz] = corners[c]!;
          const sx = cx + gx * cosA - gz * sinA;
          const sy = cy + gx * sinA + gz * cosA;
          if (c === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        const g = ctx.createLinearGradient(
          cx + x0 * cosA - z0 * sinA,
          cy + x0 * sinA + z0 * cosA,
          cx + x1 * cosA - z1 * sinA,
          cy + x1 * sinA + z1 * cosA,
        );
        g.addColorStop(0, "rgba(13,11,8,0.07)");
        g.addColorStop(0.5, "rgba(13,11,8,0.11)");
        g.addColorStop(1, "rgba(140,106,58,0.09)");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = "rgba(140,106,58,0.22)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      ctx.lineWidth = 0.85;
      ctx.strokeStyle = "rgba(13,11,8,0.14)";

      // Rows — lines along the X axis at each Z step
      for (let j = -N; j <= N; j++) {
        const gx0 = -N * STEP, gz0 = j * STEP;
        const gx1 =  N * STEP, gz1 = j * STEP;
        ctx.beginPath();
        ctx.moveTo(cx + gx0 * cosA - gz0 * sinA, cy + gx0 * sinA + gz0 * cosA);
        ctx.lineTo(cx + gx1 * cosA - gz1 * sinA, cy + gx1 * sinA + gz1 * cosA);
        ctx.stroke();
      }

      // Columns — lines along the Z axis at each X step
      for (let i = -N; i <= N; i++) {
        const gx0 = i * STEP, gz0 = -N * STEP;
        const gx1 = i * STEP, gz1 =  N * STEP;
        ctx.beginPath();
        ctx.moveTo(cx + gx0 * cosA - gz0 * sinA, cy + gx0 * sinA + gz0 * cosA);
        ctx.lineTo(cx + gx1 * cosA - gz1 * sinA, cy + gx1 * sinA + gz1 * cosA);
        ctx.stroke();
      }

      raf = requestAnimationFrame(render);
    }

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", setSize);
      hero?.removeEventListener("mousemove", onMove);
      hero?.removeEventListener("mouseleave", onLeave);
    };
  }, [heroSectionRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        // Circular vignette — opaque center, soft fade to edges
        maskImage:
          "radial-gradient(ellipse 82% 76% at 50% 48%, black 12%, rgba(0,0,0,0.62) 48%, transparent 76%)",
        WebkitMaskImage:
          "radial-gradient(ellipse 82% 76% at 50% 48%, black 12%, rgba(0,0,0,0.62) 48%, transparent 76%)",
      }}
    />
  );
}

// ── Section label ──────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      style={{
        fontFamily: F.label,
        fontSize: "0.6rem",
        letterSpacing: "0.44em",
        color: T.inkFaint,
        textTransform: "uppercase",
        marginBottom: "1rem",
      }}
    >
      {children}
    </p>
  );
}

// ── Divider ────────────────────────────────────────────────────────────────

function Divider({ opacity = 1 }: { opacity?: number }) {
  return (
    <hr
      style={{
        border: "none",
        borderTop: `1px solid rgba(13,11,8,${0.07 * opacity})`,
        margin: 0,
      }}
    />
  );
}

// ── Landing Page ───────────────────────────────────────────────────────────

export default function Landing() {
  const heroSectionRef = useRef<HTMLElement>(null);
  const router = useRouter();

  const [user,        setUser]        = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleSignIn = useCallback(async () => {
    if (!isSupabaseConfigured) {
      alert("Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.");
      return;
    }
    if (user) {
      router.push("/simulate");
      return;
    }
    setAuthLoading(true);
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    setAuthLoading(false);
  }, [user, router]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: T.cream,
        color: T.ink,
        overflowX: "hidden",
        position: "relative",
      }}
    >
      {/* ── NAV ─────────────────────────────────────────────────────────── */}
      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0.55rem 1.25rem",
          background: "rgba(245,240,232,0.92)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          borderBottom: `1px solid ${T.border}`,
        }}
      >
        <Link
          href="/"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.45rem",
            textDecoration: "none",
            color: "inherit",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
            <circle cx="8" cy="8" r="7" stroke={T.ink} strokeWidth="1" />
            <circle cx="8" cy="8" r="2.5" fill={T.ink} opacity="0.15" />
            <line x1="8" y1="1" x2="8" y2="15" stroke={T.ink} strokeWidth="0.6" opacity="0.25" />
            <line x1="1" y1="8" x2="15" y2="8" stroke={T.ink} strokeWidth="0.6" opacity="0.25" />
          </svg>
          <span
            style={{
              fontFamily: F.headline,
              fontWeight: 800,
              fontSize: "1.05rem",
              letterSpacing: "-0.04em",
              color: T.ink,
            }}
          >
            Meridian
          </span>
        </Link>
      </nav>

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section
        ref={heroSectionRef}
        style={{
          position: "relative",
          /* Compact hero so Engine / simulation animation peeks below */
          minHeight: "calc(100svh - 52px - clamp(13rem, 26vh, 21rem))",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          /* Bottom padding clears the absolute marquee */
          padding:
            "clamp(1rem, 2.2vh, 2rem) 2rem clamp(4.25rem, 7.5vh, 5.75rem)",
          overflow: "hidden",
        }}
      >
        {/* Spinning perspective grid — positioned behind text */}
        <SpinningGrid heroSectionRef={heroSectionRef} />

        {/* Overline */}
        <motion.div
          custom={0}
          initial="hidden"
          animate="visible"
          variants={heroVariants}
          style={{ marginBottom: "0.5rem", position: "relative", zIndex: 1 }}
        >
          <span
            style={{
              fontFamily: F.label,
              fontSize: "0.6rem",
              letterSpacing: "0.5em",
              color: T.inkFaint,
              textTransform: "uppercase",
            }}
          >
            Strategy Simulation Engine
          </span>
        </motion.div>

        {/* H1 */}
        <motion.div
          custom={120}
          initial="hidden"
          animate="visible"
          variants={heroVariants}
          style={{ marginBottom: "1rem", position: "relative", zIndex: 1 }}
        >
          <h1
            style={{
              fontFamily: F.headline,
              fontWeight: 800,
              fontSize: "clamp(2.15rem, 5.8vw, 5rem)",
              lineHeight: 1.0,
              letterSpacing: "-0.046em",
              color: T.ink,
              margin: 0,
            }}
          >
            Predict the{" "}
            <span style={{ color: T.gold }}>Unpredictable</span>
          </h1>
        </motion.div>

        {/* Subtext */}
        <motion.div
          custom={240}
          initial="hidden"
          animate="visible"
          variants={heroVariants}
          style={{ marginBottom: "1.5rem", position: "relative", zIndex: 1 }}
        >
          <p
            style={{
              fontFamily: F.body,
              color: T.inkSoft,
              fontSize: "0.92rem",
              lineHeight: 1.4,
              maxWidth: "34rem",
              margin: 0,
              padding: "0.35rem 0",
            }}
          >
            Welcome to Meridian, the future of marketing
          </p>
        </motion.div>

        {/* CTAs */}
        <motion.div
          custom={340}
          initial="hidden"
          animate="visible"
          variants={heroVariants}
          style={{
            display: "flex",
            gap: "0.75rem",
            justifyContent: "center",
            flexWrap: "wrap",
            position: "relative",
            zIndex: 1,
            marginBottom: "0.2rem",
          }}
        >
          <Link
            href="/simulate"
            style={{
              background: T.ink,
              color: T.cream,
              padding: "0.8rem 2rem",
              borderRadius: "0.5rem",
              fontFamily: F.headline,
              fontWeight: 800,
              fontSize: "0.95rem",
              textDecoration: "none",
              letterSpacing: "-0.02em",
              display: "inline-block",
              transition: "background 0.2s, transform 0.15s",
            }}
            onMouseEnter={(e) => {
              const a = e.currentTarget as HTMLAnchorElement;
              a.style.background = "#2A2724";
              a.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={(e) => {
              const a = e.currentTarget as HTMLAnchorElement;
              a.style.background = T.ink;
              a.style.transform = "translateY(0)";
            }}
          >
            Start Simulation →
          </Link>
          <button
            onClick={handleSignIn}
            disabled={authLoading}
            style={{
              background: "transparent",
              color: T.inkSoft,
              border: `1px solid ${T.border}`,
              padding: "0.8rem 2rem",
              borderRadius: "0.5rem",
              fontFamily: F.headline,
              fontWeight: 600,
              fontSize: "0.95rem",
              cursor: authLoading ? "not-allowed" : "pointer",
              letterSpacing: "-0.02em",
              transition: "color 0.2s, border-color 0.2s, transform 0.15s",
              opacity: authLoading ? 0.6 : 1,
            }}
            onMouseEnter={(e) => {
              if (authLoading) return;
              e.currentTarget.style.color = T.ink;
              e.currentTarget.style.borderColor = T.borderMid;
              e.currentTarget.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = T.inkSoft;
              e.currentTarget.style.borderColor = T.border;
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            {authLoading ? "Signing in…" : user ? `Go to app →` : "Sign In"}
          </button>
        </motion.div>

        {/* ── MARQUEE — hero band, visible in first view ─────────────────── */}
        <div className="landing-marquee">
          <div className="landing-marquee__sheen" aria-hidden />
          <div className="landing-marquee__track">
            {[0, 1, 2].map((i) => (
              <span key={i} className="landing-marquee__segment">
                <span className="landing-marquee__phrase">
                  Consumer Intelligence
                </span>
                <span className="landing-marquee__dot">◆</span>
                <span className="landing-marquee__phrase">
                  Campaign Simulation
                </span>
                <span className="landing-marquee__dot">◆</span>
                <span className="landing-marquee__phrase">
                  Real-Time Market Reaction
                </span>
                <span className="landing-marquee__dot">◆</span>
                <span className="landing-marquee__phrase">
                  Demographic Analysis
                </span>
                <span className="landing-marquee__dot">◆</span>
                <span className="landing-marquee__phrase">
                  Strategy Optimization
                </span>
                <span className="landing-marquee__dot">◆</span>
                <span className="landing-marquee__phrase">
                  Pre-Launch Testing
                </span>
                <span className="landing-marquee__dot">◆</span>
                <span className="landing-marquee__phrase">
                  Sentiment Mapping
                </span>
                <span className="landing-marquee__dot">◆</span>
                <span className="landing-marquee__phrase">
                  Multi-Persona Modelling
                </span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <Divider />

      {/* ── ENGINE VISUALIZATION ─────────────────────────────────────────── */}
      <div
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "clamp(2rem, 3.5vh, 3.25rem) 2.5rem 3rem",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "clamp(1.5rem, 3vh, 2.25rem)" }}>
          <SectionLabel>The Engine</SectionLabel>
          <h2
            style={{
              fontFamily: F.headline,
              fontWeight: 800,
              fontSize: "clamp(1.85rem, 3.8vw, 3rem)",
              letterSpacing: "-0.044em",
              color: T.ink,
              lineHeight: 1.05,
              marginBottom: "1rem",
            }}
          >
            Watch the simulation think.
          </h2>
          <p
            style={{
              fontFamily: F.body,
              color: T.inkSoft,
              fontSize: "0.93rem",
              maxWidth: "520px",
              margin: "0 auto",
              lineHeight: 1.8,
            }}
          >
            Three campaign variants run in parallel. Each deploys a cluster of
            AI consumer personas that debate, react, and reach a verdict while
            a goal sentinel monitors confidence in real time.
          </p>
        </div>

        <SimulationDiagram />

        {/* Key labels */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, 1fr)",
            gap: "0",
            marginTop: "0",
            border: `1px solid ${T.border}`,
            borderTop: "none",
            borderRadius: "0 0 1rem 1rem",
            overflow: "hidden",
          }}
        >
          {[
            { label: "Brand Input",    desc: "Plain-language brief fed to the compiler" },
            { label: "Variant Clusters", desc: "3 campaign angles run simultaneously" },
            { label: "Persona Dialogue", desc: "10–14 agents debate within each cluster" },
            { label: "Goal Sentinel",   desc: "Monitors sentiment confidence in real time" },
            { label: "Final Playbook",  desc: "The winning strategy, ranked and reasoned" },
          ].map(({ label, desc }, i) => (
            <div
              key={label}
              style={{
                padding: "1.5rem 1.25rem",
                borderRight: i < 4 ? `1px solid ${T.border}` : "none",
              }}
            >
              <p
                style={{
                  fontFamily: F.label,
                  fontSize: "0.58rem",
                  letterSpacing: "0.12em",
                  color: T.gold,
                  marginBottom: "0.4rem",
                  textTransform: "uppercase",
                }}
              >
                {label}
              </p>
              <p
                style={{
                  fontFamily: F.body,
                  fontSize: "0.78rem",
                  color: T.inkSoft,
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                {desc}
              </p>
            </div>
          ))}
        </div>
      </div>


      <Divider />

      {/* ── BOTTOM CTA ───────────────────────────────────────────────────── */}
      <div
        style={{
          textAlign: "center",
          padding: "6rem 2rem 7rem",
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
        >
          <SectionLabel>Begin Now</SectionLabel>
          <h2
            style={{
              fontFamily: F.headline,
              fontWeight: 800,
              fontSize: "clamp(2.5rem, 6vw, 5rem)",
              letterSpacing: "-0.048em",
              color: T.ink,
              lineHeight: 0.94,
              marginBottom: "1.5rem",
            }}
          >
            Ready to simulate?
          </h2>
          <p
            style={{
              fontFamily: F.body,
              color: T.inkSoft,
              fontSize: "1rem",
              marginBottom: "3rem",
              lineHeight: 1.75,
            }}
          >
            Run your first simulation in under 5 minutes. No setup required.
          </p>
          <Link
            href="/simulate"
            style={{
              background: T.ink,
              color: T.cream,
              padding: "1.15rem 3.5rem",
              borderRadius: "0.55rem",
              fontFamily: F.headline,
              fontWeight: 800,
              fontSize: "1.1rem",
              textDecoration: "none",
              letterSpacing: "-0.025em",
              display: "inline-block",
              transition: "background 0.2s, transform 0.15s",
            }}
            onMouseEnter={(e) => {
              const a = e.currentTarget as HTMLAnchorElement;
              a.style.background = "#2A2724";
              a.style.transform = "translateY(-3px)";
            }}
            onMouseLeave={(e) => {
              const a = e.currentTarget as HTMLAnchorElement;
              a.style.background = T.ink;
              a.style.transform = "translateY(0)";
            }}
          >
            Start Simulation →
          </Link>
        </motion.div>
      </div>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <footer
        style={{
          borderTop: `1px solid ${T.border}`,
          textAlign: "center",
          padding: "1.5rem",
          fontFamily: F.label,
          fontSize: "0.55rem",
          letterSpacing: "0.32em",
          color: T.inkFaint,
          textTransform: "uppercase",
          background: T.creamDim,
        }}
      >
        Meridian &nbsp;·&nbsp; Strategy Simulation Engine &nbsp;·&nbsp; 2026
      </footer>
    </div>
  );
}
