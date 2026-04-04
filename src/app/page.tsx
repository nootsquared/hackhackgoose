import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import GooseCallout from "@/components/GooseCallout";

export default function Home() {
  return (
    <div className="min-h-screen bg-surface">
      <TopNav />
      <div className="flex">
        <Sidebar />
        <main className="ml-64 flex-1 px-8 py-12">
          {/* Hero with checkered pattern */}
          <section className="mb-16 relative overflow-hidden rounded-[2.5rem] checkered-pattern p-12 wobbly-1">
            <div className="relative z-10 max-w-2xl">
              <h1 className="text-5xl font-[family-name:var(--font-headline)] font-extrabold text-on-secondary-container mb-4 tracking-tighter">
                Meridian
              </h1>
              <p className="text-lg text-on-secondary-container/80 leading-relaxed">
                Multi-agent qualitative simulation engine.
                Autonomous agents debate, challenge, and synthesize
                strategies that hold up in the real world.
              </p>
              <div className="flex gap-4 mt-8">
                <div className="bg-surface-container-lowest p-6 wobbly-2 shadow-sm inline-block">
                  <p className="font-[family-name:var(--font-label)] text-xs uppercase tracking-widest text-outline">
                    Agent Collaboration
                  </p>
                  <p className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-primary">
                    Real-Time
                  </p>
                </div>
                <div className="bg-surface-container-lowest p-6 wobbly-1 shadow-sm inline-block">
                  <p className="font-[family-name:var(--font-label)] text-xs uppercase tracking-widest text-outline">
                    Qualitative Depth
                  </p>
                  <p className="text-4xl font-[family-name:var(--font-headline)] font-extrabold text-tertiary">
                    Full Context
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* How it works */}
          <section className="mb-16">
            <div className="flex items-center gap-4 mb-8">
              <span className="text-primary font-bold text-[10px] tracking-[0.4em] uppercase bg-primary/10 px-3 py-1 rounded-full font-[family-name:var(--font-label)]">
                How It Works
              </span>
              <div className="h-[2px] flex-1 bg-gradient-to-r from-primary/20 to-transparent" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[
                {
                  step: "01",
                  title: "Describe your scenario",
                  body: "Input your business situation, market context, and strategic objective in plain language.",
                  icon: "edit_note",
                },
                {
                  step: "02",
                  title: "Agents simulate & debate",
                  body: "Autonomous agents with unique personalities and expertise collaborate, challenge assumptions, and explore complexities.",
                  icon: "groups",
                },
                {
                  step: "03",
                  title: "Get synthesized insights",
                  body: "Receive deeply worked-through qualitative results from agents who fully simulated the environment.",
                  icon: "verified",
                },
              ].map(({ step, title, body, icon }) => (
                <div
                  key={step}
                  className="bg-surface-container-lowest p-8 hand-drawn-border shadow-sm hover:-translate-y-1 transition-transform"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <span className="w-10 h-10 bg-primary-container rounded-full flex items-center justify-center">
                      <span className="material-symbols-outlined text-on-primary-container">
                        {icon}
                      </span>
                    </span>
                    <span className="font-[family-name:var(--font-label)] text-xs font-bold text-primary uppercase">
                      Step {step}
                    </span>
                  </div>
                  <h3 className="text-lg font-[family-name:var(--font-headline)] font-extrabold text-on-surface mb-2">
                    {title}
                  </h3>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {body}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* CTA */}
          <section className="flex flex-col items-center text-center mb-16">
            <Link
              href="/pond"
              className="bg-primary text-on-primary px-12 py-5 rounded-2xl font-[family-name:var(--font-headline)] font-extrabold text-xl shadow-xl hover:-translate-y-1 active:translate-y-0 transition-all -rotate-1 flex items-center gap-3"
            >
              <span className="material-symbols-outlined text-2xl">
                rocket_launch
              </span>
              Launch Strategy Engine
            </Link>
            <p className="mt-4 font-[family-name:var(--font-label)] text-[10px] text-on-surface-variant uppercase tracking-widest">
              Multi-Agent Qualitative Simulation
            </p>
          </section>

          {/* Feature cards */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
            <div className="bg-tertiary-container/30 p-6 rounded-xl hand-drawn-border rotate-1 text-center">
              <p className="font-[family-name:var(--font-label)] text-[10px] text-tertiary uppercase font-bold mb-2">
                Multi-Agent Dialogue
              </p>
              <p className="text-3xl font-extrabold text-on-tertiary-container tracking-tighter font-[family-name:var(--font-headline)]">
                Live SSE
              </p>
            </div>
            <div className="bg-primary-container/30 p-6 rounded-xl hand-drawn-border -rotate-1 text-center">
              <p className="font-[family-name:var(--font-label)] text-[10px] text-primary uppercase font-bold mb-2">
                Agent Personalities
              </p>
              <p className="text-3xl font-extrabold text-on-primary-container tracking-tighter font-[family-name:var(--font-headline)]">
                Context-Aware
              </p>
            </div>
            <div className="bg-secondary-container/30 p-6 rounded-xl hand-drawn-border rotate-2 text-center border-2 border-secondary/20">
              <p className="font-[family-name:var(--font-label)] text-[10px] text-secondary uppercase font-bold mb-2">
                Qualitative Synthesis
              </p>
              <p className="text-3xl font-extrabold text-on-secondary-container tracking-tighter font-[family-name:var(--font-headline)]">
                Deep Analysis
              </p>
            </div>
          </section>

          {/* Goose tip */}
          <div className="max-w-md">
            <GooseCallout author="Gander Tip!">
              The flock flies strongest when every strategy is
              stress-tested. Head to the Strategy Pond to ignite your
              first simulation run.
            </GooseCallout>
          </div>
        </main>
      </div>
    </div>
  );
}
