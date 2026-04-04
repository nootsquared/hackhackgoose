"use client";

/**
 * Auth callback page — handles the OAuth redirect from Supabase/Google.
 *
 * After Google OAuth, Supabase redirects here with a ?code= query param.
 * We exchange it for a session then send the user to the home page.
 */

import { useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

function AuthCallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const code = searchParams.get("code");
    if (code) {
      supabase.auth
        .exchangeCodeForSession(code)
        .then(() => router.replace("/"))
        .catch(() => router.replace("/"));
    } else {
      router.replace("/");
    }
  }, [router, searchParams]);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        background: "#F5F0E8",
        fontFamily: "var(--font-body)",
        color: "#6B6460",
        fontSize: "0.9rem",
      }}
    >
      Signing you in…
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "100vh",
            background: "#F5F0E8",
          }}
        />
      }
    >
      <AuthCallbackInner />
    </Suspense>
  );
}
