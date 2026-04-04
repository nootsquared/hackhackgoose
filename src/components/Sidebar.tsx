"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", icon: "bakery_dining", label: "Feeding" },
  { href: "/pond", icon: "science", label: "Strategy Pond" },
  { href: "/repository", icon: "flight_takeoff", label: "Migration" },
  { href: "/analytics", icon: "leaderboard", label: "Flock Analytics" },
  { href: "/explorer", icon: "grid_view", label: "Nesting Nodes" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex flex-col fixed left-0 top-0 h-full z-40 bg-surface shadow-[20px_0_40px_rgba(49,46,41,0.06)] w-64 rounded-r-[2rem] -rotate-1 pt-12 pb-8 px-6">
      <div className="mb-10 px-2">
        <p className="font-[family-name:var(--font-headline)] font-extrabold text-2xl text-primary">
          Strategy Pond
        </p>
        <p className="text-xs font-[family-name:var(--font-label)] text-outline uppercase tracking-widest">
          Flock Leader
        </p>
      </div>

      <nav className="flex-1 space-y-2">
        {NAV_ITEMS.map(({ href, icon, label }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 p-3 rounded-xl transition-all font-[family-name:var(--font-headline)] font-bold ${
                isActive
                  ? "text-primary bg-surface-container-high border-r-4 border-primary"
                  : "text-on-surface/60 hover:bg-surface-container-highest/50"
              }`}
            >
              <span
                className="material-symbols-outlined"
                style={
                  isActive
                    ? { fontVariationSettings: "'FILL' 1" }
                    : undefined
                }
              >
                {icon}
              </span>
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-4">
        <Link
          href="/pond"
          className="block w-full bg-primary text-on-primary px-6 py-3 rounded-xl font-[family-name:var(--font-headline)] font-bold text-center active:rotate-1 transition-transform shadow-lg"
        >
          New Simulation
        </Link>
        <button className="w-full bg-secondary-container text-on-secondary-container p-4 rounded-xl flex items-center justify-between font-[family-name:var(--font-headline)] font-bold active:scale-95 duration-200">
          <span>Honk Status</span>
          <span className="material-symbols-outlined">campaign</span>
        </button>
      </div>
    </aside>
  );
}
