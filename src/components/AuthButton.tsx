"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createBrowserClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";

function displayName(user: User) {
  const meta = user.user_metadata;
  return (
    (meta?.full_name as string | undefined) ??
    (meta?.name as string | undefined) ??
    user.email ??
    "Account"
  );
}

function avatarUrl(user: User) {
  const meta = user.user_metadata;
  return (
    (meta?.avatar_url as string | undefined) ??
    (meta?.picture as string | undefined) ??
    null
  );
}

export function AuthButton() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = createBrowserClient();

    supabase.auth.getUser().then(({ data: { user: u } }) => {
      setUser(u);
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  async function signInWithGoogle() {
    const supabase = createBrowserClient();
    const origin = window.location.origin;
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${origin}/auth/callback`,
      },
    });
  }

  async function signOut() {
    const supabase = createBrowserClient();
    await supabase.auth.signOut();
    setUser(null);
  }

  if (!ready) {
    return (
      <div
        className="h-9 w-20 animate-pulse rounded-lg bg-white/10"
        aria-hidden
      />
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => void signInWithGoogle()}
        className="rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-sm font-medium text-[#E6F1FB] transition hover:bg-white/10"
      >
        Sign in with Google
      </button>
    );
  }

  const name = displayName(user);
  const av = avatarUrl(user);

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/runs"
        className="text-sm font-medium text-[#B5D4F4] underline-offset-4 hover:text-[#E6F1FB] hover:underline"
      >
        My Runs
      </Link>
      <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1 pr-3">
        {av ? (
          <Image
            src={av}
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 rounded-full object-cover"
            unoptimized
          />
        ) : (
          <div
            className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-[#042C53]"
            style={{ background: "#EF9F27" }}
          >
            {name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <span className="max-w-[140px] truncate text-sm text-[#E6F1FB]">
          {name}
        </span>
      </div>
      <button
        type="button"
        onClick={() => void signOut()}
        className="text-sm text-[#B5D4F4]/80 hover:text-[#E6F1FB]"
      >
        Sign out
      </button>
    </div>
  );
}
