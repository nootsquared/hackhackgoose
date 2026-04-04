import Link from "next/link";
import { redirect } from "next/navigation";
import {
  createServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

function passedFromResult(resultJson: unknown): boolean | null {
  if (typeof resultJson !== "object" || resultJson === null) return null;
  if ("passed" in resultJson && typeof (resultJson as { passed: unknown }).passed === "boolean") {
    return (resultJson as { passed: boolean }).passed;
  }
  return null;
}

export default async function RunsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div
        className="min-h-screen px-6 py-10"
        style={{ background: "#042C53", color: "#E6F1FB" }}
      >
        <div className="mx-auto max-w-xl">
          <h1 className="text-xl font-semibold">Supabase not configured</h1>
          <p className="mt-3 text-[#B5D4F4]/80">
            Add{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-sm">
              NEXT_PUBLIC_SUPABASE_URL
            </code>{" "}
            and{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-sm">
              NEXT_PUBLIC_SUPABASE_ANON_KEY
            </code>{" "}
            to your environment (e.g. Vercel project settings or{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-sm">
              .env.local
            </code>
            ).
          </p>
          <Link
            href="/"
            className="mt-6 inline-block text-sm text-[#B5D4F4] underline-offset-4 hover:text-[#E6F1FB] hover:underline"
          >
            ← Home
          </Link>
        </div>
      </div>
    );
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: runs, error } = await supabase
    .from("saved_runs")
    .select("id, goal, created_at, result_json")
    .order("created_at", { ascending: false });

  return (
    <div
      className="min-h-screen px-6 py-10"
      style={{ background: "#042C53", color: "#E6F1FB" }}
    >
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">My Runs</h1>
          <Link
            href="/"
            className="text-sm text-[#B5D4F4] underline-offset-4 hover:text-[#E6F1FB] hover:underline"
          >
            ← Home
          </Link>
        </div>

        {error ? (
          <p className="text-red-300">{error.message}</p>
        ) : !runs?.length ? (
          <p className="text-[#B5D4F4]/70">
            No saved runs yet. Run a simulation while signed in and save it from
            the app.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {runs.map((run) => {
              const passed = passedFromResult(run.result_json);
              return (
                <li key={run.id}>
                  <Link
                    href={`/runs/${run.id}`}
                    className="block rounded-xl border border-white/10 bg-white/5 p-5 transition hover:border-white/20 hover:bg-white/[0.07]"
                  >
                    <p className="line-clamp-2 font-medium leading-snug">
                      {run.goal}
                    </p>
                    <p
                      className="mt-2 text-xs font-mono"
                      style={{ color: "#B5D4F4", opacity: 0.55 }}
                    >
                      {new Date(run.created_at).toLocaleString()}
                    </p>
                    <div className="mt-3">
                      {passed === null ? (
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
                          style={{
                            background: "rgba(181,212,244,0.12)",
                            color: "#B5D4F4",
                          }}
                        >
                          —
                        </span>
                      ) : passed ? (
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
                          style={{
                            background: "rgba(16,185,129,0.15)",
                            color: "#10B981",
                          }}
                        >
                          Passed
                        </span>
                      ) : (
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
                          style={{
                            background: "rgba(248,113,113,0.15)",
                            color: "#F87171",
                          }}
                        >
                          Failed
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
