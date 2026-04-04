import Link from "next/link";

export default function Home() {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6"
      style={{ backgroundColor: "#06070f", color: "#e2e8f0" }}
    >
      <main className="max-w-2xl w-full text-center space-y-8">
        {/* Wordmark */}
        <div className="flex items-center justify-center gap-3">
          <div
            className="w-2.5 h-2.5 rounded-full animate-pulse"
            style={{ backgroundColor: "#10b981" }}
          />
          <span
            className="font-mono text-xl font-bold tracking-widest uppercase"
            style={{ color: "#10b981" }}
          >
            STRATEGOS
          </span>
        </div>

        {/* Headline */}
        <div className="space-y-4">
          <h1
            className="text-4xl sm:text-5xl font-bold leading-tight"
            style={{ color: "#f1f5f9" }}
          >
            Stop getting{" "}
            <span
              className="relative inline-block"
              style={{ color: "#10b981" }}
            >
              one answer.
            </span>
            <br />
            Stress-test a thousand.
          </h1>
          <p className="text-slate-400 text-base max-w-lg mx-auto leading-relaxed">
            STRATEGOS uses Monte Carlo Tree Search to explore a space of strategies,
            run each against six adversarial scenarios — market downturns,
            competitor surges, budget shocks — and find the plan that holds up
            in the real world, not just the baseline.
          </p>
        </div>

        {/* Feature pills */}
        <div className="flex flex-wrap justify-center gap-2">
          {[
            { icon: "⊕", label: "MCTS Search" },
            { icon: "◈", label: "6-Scenario Ensemble" },
            { icon: "⊗", label: "Fragile-strategy Pruning" },
            { icon: "◉", label: "Robustness Scoring" },
          ].map(({ icon, label }) => (
            <div
              key={label}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono"
              style={{
                backgroundColor: "#0f172a",
                border: "1px solid #1e293b",
                color: "#64748b",
              }}
            >
              <span style={{ color: "#10b981" }}>{icon}</span>
              <span>{label}</span>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="space-y-3">
          <Link
            href="/simulate"
            className="inline-flex items-center gap-2 px-8 py-3 rounded-xl font-mono font-bold text-sm uppercase tracking-widest transition-all hover:opacity-90"
            style={{
              backgroundColor: "#065f46",
              color: "#a7f3d0",
              border: "1px solid #10b981",
            }}
          >
            ▶ Open Strategy Search
          </Link>
          <p className="text-slate-700 text-xs font-mono">
            MCTS + ensemble simulation · no signup required
          </p>
        </div>

        {/* Explainer grid */}
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left mt-8 rounded-2xl p-6"
          style={{ backgroundColor: "#0b0f1a", border: "1px solid #1e293b" }}
        >
          {[
            {
              step: "01",
              title: "Describe your goal",
              body: "Input your objective and market context in plain language.",
            },
            {
              step: "02",
              title: "Search runs 6 trials per node",
              body: "Each strategy is tested under baseline, market downturn, competitor surge, viral moment, budget shock, and regulatory change.",
            },
            {
              step: "03",
              title: "Get the robust plan",
              body: "See which strategies survive adversarial conditions — not just which one looks best on paper.",
            },
          ].map(({ step, title, body }) => (
            <div key={step} className="space-y-2">
              <p className="font-mono text-xs" style={{ color: "#10b981" }}>
                {step}
              </p>
              <p className="text-sm font-semibold text-slate-200">{title}</p>
              <p className="text-xs text-slate-500 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
