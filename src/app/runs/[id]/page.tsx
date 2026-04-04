import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  createServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export default async function RunDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    redirect("/");
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: run, error } = await supabase
    .from("saved_runs")
    .select("id, user_id, goal, seed, result_json, created_at")
    .eq("id", id)
    .maybeSingle();

  if (error || !run) {
    notFound();
  }

  if (run.user_id !== user.id) {
    notFound();
  }

  const passed =
    typeof run.result_json === "object" &&
    run.result_json !== null &&
    "passed" in run.result_json &&
    typeof (run.result_json as { passed: unknown }).passed === "boolean"
      ? (run.result_json as { passed: boolean }).passed
      : null;

  return (
    <div
      className="min-h-screen px-6 py-10"
      style={{ background: "#042C53", color: "#E6F1FB" }}
    >
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/runs"
            className="text-sm text-[#B5D4F4] underline-offset-4 hover:text-[#E6F1FB] hover:underline"
          >
            ← My Runs
          </Link>
          <span
            className="text-xs font-mono"
            style={{ color: "#B5D4F4", opacity: 0.55 }}
          >
            {new Date(run.created_at).toLocaleString()}
          </span>
        </div>

        <h1 className="text-2xl font-semibold leading-snug">{run.goal}</h1>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {passed === null ? (
            <span
              className="rounded-full px-3 py-1 text-xs font-medium"
              style={{
                background: "rgba(181,212,244,0.12)",
                color: "#B5D4F4",
              }}
            >
              Result: unknown
            </span>
          ) : passed ? (
            <span
              className="rounded-full px-3 py-1 text-xs font-medium"
              style={{
                background: "rgba(16,185,129,0.15)",
                color: "#10B981",
              }}
            >
              Passed
            </span>
          ) : (
            <span
              className="rounded-full px-3 py-1 text-xs font-medium"
              style={{
                background: "rgba(248,113,113,0.15)",
                color: "#F87171",
              }}
            >
              Failed
            </span>
          )}
        </div>

        <section className="mt-10">
          <h2
            className="mb-2 text-xs font-mono uppercase tracking-widest"
            style={{ color: "#B5D4F4", opacity: 0.45 }}
          >
            Seed
          </h2>
          <pre
            className="overflow-x-auto rounded-xl border border-white/10 bg-black/30 p-4 text-sm leading-relaxed whitespace-pre-wrap"
            style={{ color: "#B5D4F4" }}
          >
            {run.seed}
          </pre>
        </section>

        <section className="mt-8">
          <h2
            className="mb-2 text-xs font-mono uppercase tracking-widest"
            style={{ color: "#B5D4F4", opacity: 0.45 }}
          >
            Result (JSON)
          </h2>
          <pre
            className="overflow-x-auto rounded-xl border border-white/10 bg-black/30 p-4 text-xs font-mono leading-relaxed"
            style={{ color: "#B5D4F4" }}
          >
            {JSON.stringify(run.result_json, null, 2)}
          </pre>
        </section>
      </div>
    </div>
  );
}
