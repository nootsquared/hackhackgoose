"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_LINKS = [
  { href: "/pond", label: "Strategy Pond" },
  { href: "/repository", label: "Migration Map" },
  { href: "/analytics", label: "Flock Stats" },
];

export default function TopNav() {
  const pathname = usePathname();

  return (
    <nav className="flex justify-between items-center w-full px-8 py-4 sticky top-0 z-50 bg-surface/70 backdrop-blur-md shadow-xl shadow-on-surface/5">
      <div className="flex items-center gap-6">
        <Link
          href="/"
          className="text-3xl font-extrabold tracking-tighter text-primary font-[family-name:var(--font-headline)] active:rotate-1 transition-transform cursor-pointer"
        >
          Meridian
        </Link>
        <div className="hidden md:flex gap-8">
          {NAV_LINKS.map(({ href, label }) => {
            const isActive = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`font-[family-name:var(--font-headline)] font-bold hover:opacity-80 transition-opacity ${
                  isActive
                    ? "text-primary underline decoration-2 underline-offset-4"
                    : "text-on-surface"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-4">
        <div className="hidden lg:flex bg-surface-container-lowest rounded-full px-4 py-2 items-center gap-2 shadow-sm">
          <span className="material-symbols-outlined text-outline">search</span>
          <input
            className="bg-transparent border-none focus:ring-0 text-sm font-[family-name:var(--font-label)] outline-none w-40"
            placeholder="Search strategy..."
            type="text"
          />
        </div>
        <Link
          href="/pond"
          className="bg-primary text-on-primary px-6 py-2 rounded-xl font-[family-name:var(--font-headline)] font-bold active:scale-95 transition-all -rotate-1"
        >
          Waddle Forward
        </Link>
        <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-primary-container font-[family-name:var(--font-headline)] font-bold text-sm">
          CG
        </div>
      </div>
    </nav>
  );
}
