"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect, useCallback } from "react";
import { useSimulation } from "@/lib/SimulationContext";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

const NAV_LINKS = [
  { href: "/simulate",   label: "Simulate"   },
  { href: "/repository", label: "Repository" },
  { href: "/analytics",  label: "Analytics"  },
];

export default function TopNav() {
  const pathname        = usePathname();
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const { runStatus }   = useSimulation();
  const isRunning       = runStatus === "running";

  // ── Auth state ─────────────────────────────────────────────────────────
  const [user,        setUser]        = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [showMenu,    setShowMenu]    = useState(false);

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
      alert(
        "Supabase is not configured yet.\n\n" +
        "Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, " +
        "then enable Google OAuth in your Supabase Dashboard → Authentication → Providers."
      );
      return;
    }
    setAuthLoading(true);
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options:  { redirectTo: `${window.location.origin}/auth/callback` },
    });
    setAuthLoading(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    setShowMenu(false);
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  return (
    <div className="fixed top-5 left-0 right-0 z-50 flex justify-center pointer-events-none">
      <motion.nav
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "tween", ease: [0.16, 1, 0.3, 1], duration: 0.55, delay: 0.1 }}
        className="pointer-events-auto flex items-center gap-1 px-3 py-2 rounded-full shadow-2xl"
        style={{
          background: "#0D0B08",
          border: "1px solid rgba(245,240,232,0.08)",
        }}
        onMouseLeave={() => { setHoveredHref(null); setShowMenu(false); }}
      >
        {/* Wordmark */}
        <Link
          href="/"
          className="mr-3 px-3 py-1 font-extrabold tracking-tighter text-sm select-none"
          style={{ fontFamily: "var(--font-headline)", color: "#F5F0E8", letterSpacing: "-0.03em" }}
        >
          Meridian
        </Link>

        <div style={{ width: 1, height: 18, background: "rgba(245,240,232,0.12)", marginRight: 4 }} />

        {/* Dock items */}
        {NAV_LINKS.map(({ href, label }) => {
          const isActive  = pathname === href || pathname.startsWith(href + "/");
          const isHovered = hoveredHref === href;
          const showDot   = href === "/simulate" && isRunning;
          return (
            <DockItem
              key={href}
              href={href}
              label={label}
              isActive={isActive}
              isHovered={isHovered}
              showRunningDot={showDot}
              onHover={() => setHoveredHref(href)}
            />
          );
        })}

        {/* Divider */}
        <div style={{ width: 1, height: 18, background: "rgba(245,240,232,0.12)", marginLeft: 4 }} />

        {/* Auth button */}
        <div style={{ position: "relative" }}>
          {user ? (
            <button
              onClick={() => setShowMenu(v => !v)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginLeft: 4,
                padding: "4px 10px 4px 6px",
                borderRadius: 999,
                background: "rgba(245,240,232,0.08)",
                border: "1px solid rgba(245,240,232,0.12)",
                cursor: "pointer",
                color: "rgba(245,240,232,0.85)",
                fontFamily: "var(--font-headline)",
                fontSize: "0.72rem",
                fontWeight: 600,
                letterSpacing: "-0.01em",
                transition: "background 0.15s",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "rgba(245,240,232,0.14)")}
              onMouseLeave={e => (e.currentTarget.style.background = "rgba(245,240,232,0.08)")}
            >
              <div
                style={{
                  width: 22, height: 22, borderRadius: "50%",
                  background: "rgba(140,106,58,0.4)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "0.62rem", fontWeight: 800, color: "#C9913A",
                }}
              >
                {(user.email?.[0] ?? "U").toUpperCase()}
              </div>
              {user.email?.split("@")[0]?.slice(0, 12)}
            </button>
          ) : (
            <button
              onClick={handleSignIn}
              disabled={authLoading}
              style={{
                marginLeft: 4,
                padding: "5px 14px",
                borderRadius: 999,
                background: "rgba(245,240,232,0.1)",
                border: "1px solid rgba(245,240,232,0.12)",
                cursor: "pointer",
                color: "rgba(245,240,232,0.75)",
                fontFamily: "var(--font-headline)",
                fontSize: "0.72rem",
                fontWeight: 600,
                letterSpacing: "-0.01em",
                transition: "background 0.15s, color 0.15s",
                opacity: authLoading ? 0.5 : 1,
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = "rgba(245,240,232,0.16)";
                e.currentTarget.style.color = "rgba(245,240,232,1)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = "rgba(245,240,232,0.1)";
                e.currentTarget.style.color = "rgba(245,240,232,0.75)";
              }}
            >
              {authLoading ? "…" : "Sign in"}
            </button>
          )}

          {/* Sign-out dropdown */}
          <AnimatePresence>
            {showMenu && user && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.15 }}
                style={{
                  position: "absolute",
                  top: "calc(100% + 10px)",
                  right: 0,
                  background: "#0D0B08",
                  border: "1px solid rgba(245,240,232,0.12)",
                  borderRadius: 12,
                  padding: "6px",
                  minWidth: 160,
                  boxShadow: "0 16px 40px rgba(0,0,0,0.4)",
                  zIndex: 100,
                }}
              >
                <div
                  style={{
                    padding: "6px 10px 8px",
                    borderBottom: "1px solid rgba(245,240,232,0.08)",
                    marginBottom: 4,
                  }}
                >
                  <p style={{ fontFamily: "var(--font-label)", fontSize: "0.55rem", letterSpacing: "0.2em", color: "rgba(245,240,232,0.35)", textTransform: "uppercase", marginBottom: 2 }}>
                    Signed in as
                  </p>
                  <p style={{ fontFamily: "var(--font-headline)", fontSize: "0.76rem", color: "rgba(245,240,232,0.8)", letterSpacing: "-0.01em", fontWeight: 600 }}>
                    {user.email}
                  </p>
                </div>
                <button
                  onClick={handleSignOut}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "7px 10px",
                    borderRadius: 8,
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    fontFamily: "var(--font-headline)",
                    fontSize: "0.74rem",
                    fontWeight: 600,
                    color: "rgba(245,240,232,0.55)",
                    transition: "background 0.12s, color 0.12s",
                    letterSpacing: "-0.01em",
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = "rgba(245,240,232,0.07)";
                    e.currentTarget.style.color = "rgba(245,240,232,0.9)";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "rgba(245,240,232,0.55)";
                  }}
                >
                  Sign out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.nav>
    </div>
  );
}

function DockItem({
  href,
  label,
  isActive,
  isHovered,
  showRunningDot,
  onHover,
}: {
  href:           string;
  label:          string;
  isActive:       boolean;
  isHovered:      boolean;
  showRunningDot: boolean;
  onHover:        () => void;
}) {
  return (
    <Link
      href={href}
      className="relative flex items-center px-4 py-1.5 rounded-full text-sm font-semibold select-none"
      style={{
        fontFamily: "var(--font-headline)",
        color: isActive
          ? "#0D0B08"
          : isHovered
          ? "rgba(245,240,232,1)"
          : "rgba(245,240,232,0.65)",
        position: "relative",
        zIndex: 0,
        transition: "color 0.18s ease",
      }}
      onMouseEnter={onHover}
    >
      {/* Active pill */}
      {isActive && (
        <motion.span
          layoutId="dock-active-pill"
          className="absolute inset-0 rounded-full"
          style={{ background: "#F5F0E8", zIndex: -1 }}
          transition={{ type: "spring", stiffness: 500, damping: 45 }}
        />
      )}

      {/* Hover pill */}
      <AnimatePresence>
        {isHovered && !isActive && (
          <motion.span
            layoutId="dock-hover-pill"
            className="absolute inset-0 rounded-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ background: "rgba(245,240,232,0.11)", zIndex: -1 }}
            transition={{ type: "spring", stiffness: 500, damping: 45 }}
          />
        )}
      </AnimatePresence>

      {label}

      {/* Running indicator dot on Simulate tab */}
      <AnimatePresence>
        {showRunningDot && (
          <motion.span
            key="running-dot"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0 }}
            transition={{ duration: 0.2 }}
            style={{
              position: "absolute",
              top: 2,
              right: 2,
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#C9913A",
              boxShadow: "0 0 0 2px #0D0B08",
              animation: "dotPulse 1.3s ease-in-out infinite",
            }}
          />
        )}
      </AnimatePresence>

      <style>{`
        @keyframes dotPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.5; transform: scale(0.75); }
        }
      `}</style>
    </Link>
  );
}
