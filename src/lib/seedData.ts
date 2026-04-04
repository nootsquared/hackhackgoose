/**
 * Realistic fake simulation runs used to seed the Analytics demo view.
 * Generated timestamps are spread over the past 90 days.
 */

import type { StoredRun } from "@/lib/runStore";

const now = Date.now();
const daysAgo = (d: number) => now - d * 24 * 60 * 60 * 1000 - Math.floor(Math.random() * 3600000);

export const SEED_RUNS: StoredRun[] = [
  // ── 1 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-001",
    timestamp: daysAgo(2),
    scenario: "Launching a B2B SaaS product into mid-market healthcare",
    context: "We have a HIPAA-compliant workflow automation tool. Target buyers are hospital operations directors at 200–2,000-bed facilities. Sales cycle is estimated at 90–120 days. Current MRR is $42k from 3 pilot customers. We need a GTM motion that can scale to $1M ARR within 18 months.",
    qualSummary: "The champion-led land-and-expand approach outperformed cold outbound. Consensus identified that compliance storytelling and ROI calculators are the critical enablers for shortening the cycle below 90 days.",
    qualResult: {
      run_id: "seed-run-001",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Champion-Led Land & Expand", rank: 1, rationale: "Lowest CAC and shortest time-to-close when an internal champion is identified early. Pilot programs convert at 68%.", when_to_use: "When you can identify an operations champion through warm intros or LinkedIn outreach." },
          { variant_id: "v2", title: "Channel Partner Network", rank: 2, rationale: "Scales without proportional headcount but requires 6-month onboarding for each partner. Best used after product-market fit is confirmed.", when_to_use: "Post-Series A when you can afford partner enablement resources." },
          { variant_id: "v3", title: "Outbound Cold Sequence", rank: 3, rationale: "High reach but 0.8% reply rate in healthcare ops. Compliance gatekeeping slows cycle to 180+ days.", when_to_use: "Only for brand awareness; not primary revenue driver." },
        ],
        common_failure_modes: ["Procurement stalls when IT security isn't looped in during discovery", "Proof-of-concept scope creep delays go-live by 45+ days", "Champion leaves org mid-cycle causing deal reset"],
        recommended_next_experiment: "Run a 6-week champion identification sprint targeting 40 operations directors via warm LinkedIn intros and measure conversion to discovery call.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Champion-Led Land & Expand",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Map the org chart of top 20 target hospitals using LinkedIn Sales Navigator", rationale: "Identify operations directors and their direct reports before first contact." },
              { step_number: 2, action: "Request warm intro from existing pilot customers to peer operations teams", rationale: "Warm intros convert at 4× the rate of cold outreach in enterprise healthcare." },
              { step_number: 3, action: "Deliver a 30-minute HIPAA compliance demo focused on audit trail features", rationale: "Compliance framing reduces IT security objections in the first meeting." },
              { step_number: 4, action: "Propose a 60-day paid pilot capped at 2 departments and $8k", rationale: "Low commitment entry point with measurable ROI metrics agreed upfront." },
              { step_number: 5, action: "Assign a dedicated customer success manager from day 1 of pilot", rationale: "Reduces churn risk and builds internal champion loyalty for expansion." },
            ],
            risks: ["Champion attrition mid-pilot", "IT security review extends timeline by 6–8 weeks", "Competitor offers free trial undercutting paid pilot model"],
            open_questions: ["What is the minimum ROI metric the champion needs to justify expansion budget?", "Can the pilot be structured to include a department head sign-off?"],
            grounding_citations: ["KLAS Research 2024 – Healthcare Workflow Automation Adoption", "Gartner B2B SaaS Sales Cycle Benchmarks Q3 2024"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Let's explore the champion-led approach. What's the first thing you need to identify a viable champion at a target hospital?", timestamp: daysAgo(2) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "The first signal is whether the operations director has budget authority or is a pure influencer. We want someone who controls at least part of the tech or process budget — typically $50k–$200k discretionary. I'd look at their LinkedIn for any history of software procurement decisions or vendor relationships.", timestamp: daysAgo(2) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What if the champion has budget authority but no political capital with IT? Won't you hit a security review wall regardless?", timestamp: daysAgo(2) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Valid concern. We loop in the IT security lead in week 2, not after the pilot is approved. We send a pre-filled security questionnaire (SOC 2 Type II cert, BAA template, penetration test results) proactively. This cuts the security review from 8 weeks to 3 in 70% of cases based on our pilot data.", timestamp: daysAgo(2) + 4000 },
                { turn_id: 5, attempt_id: 1, speaker: "Facilitator", text: "Walk me through the pilot pricing rationale.", timestamp: daysAgo(2) + 5000 },
                { turn_id: 6, attempt_id: 1, speaker: "Agent", text: "$8k for 60 days at 2 departments is priced below most operations directors' approval thresholds — they can sign without a committee review in most health systems under $200M revenue. The number is also psychologically anchored below $10k, which triggers a different procurement track at many facilities.", timestamp: daysAgo(2) + 6000 },
                { turn_id: 7, attempt_id: 1, speaker: "Critic", text: "And the ROI case — how do you make it concrete enough that the champion can justify expansion to their CFO?", timestamp: daysAgo(2) + 7000 },
                { turn_id: 8, attempt_id: 1, speaker: "Agent", text: "We instrument the pilot with baseline metrics on day 1: hours spent on manual scheduling, error rate on handoff documentation, and nurse overtime related to scheduling gaps. At day 60, we produce a one-page impact report comparing before/after. Average pilot shows 14 hours/week saved per department coordinator. At $45/hr burdened cost, that's $32k annualized — 4× ROI in year one.", timestamp: daysAgo(2) + 8000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Channel Partner Network",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Identify 5 regional healthcare IT consultancies that already serve target hospital tier", rationale: "Partners with existing trust and access remove the cold-start problem." },
              { step_number: 2, action: "Build a partner portal with deal registration, co-sell collateral, and margin calculator", rationale: "Partners need clear economic incentive — target 25–30% reseller margin." },
              { step_number: 3, action: "Run joint webinar with top partner to generate shared pipeline in first 60 days", rationale: "Shared pipeline creates mutual investment in the relationship." },
            ],
            risks: ["Partner conflict if two partners target the same account", "Channel dilutes direct feedback loop needed for early-stage product refinement", "Partner onboarding takes 6 months minimum"],
            open_questions: ["Do we have bandwidth to build and maintain a partner portal?", "What is the deal registration policy for conflict resolution?"],
            grounding_citations: ["Forrester Channel Sales Benchmarks 2024"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "How does the channel partner model change the sales motion vs. direct sales?", timestamp: daysAgo(2) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "The key trade-off is control vs. reach. Partners give us access to 3–5 hospitals per partner immediately, but we lose the direct feedback loop. For an early-stage product, that's risky. I'd recommend a co-sell model rather than pure resell — we're on every deal call, partners bring the relationship.", timestamp: daysAgo(2) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What's your first-year target from the channel?", timestamp: daysAgo(2) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "With 3 active partners and a 6-month ramp, I'd model $180k ARR from channel in year one. That's 2 closed deals per partner at $30k ACV. Conservative, but channel rarely outperforms direct in year one.", timestamp: daysAgo(2) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v3",
          title: "Outbound Cold Sequence",
          status: "failed",
          final_plan: null,
          attempts: [
            {
              attempt_id: 1,
              passed: false,
              carry_forward: {
                what_failed: "Cold email and LinkedIn outreach to hospital ops directors generated <1% reply rate. Healthcare compliance gatekeepers intercepted most messages before reaching the decision-maker.",
                constraints_violated: ["Minimum 5% discovery call conversion rate required", "90-day deal cycle constraint exceeded — modeled at 210 days for cold outreach"],
                suggested_pivots: ["Shift to warm intro sequencing via existing pilot customer networks", "Target administrators at smaller critical access hospitals where procurement is less siloed"],
              },
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Let's stress-test the cold outbound approach. What's your sequence structure?", timestamp: daysAgo(2) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Day 1: personalized LinkedIn connection request referencing a specific pain point from their last 3 LinkedIn posts. Day 3: email with a compliance risk calculator attached — shows how much time their team spends on manual documentation. Day 7: follow-up email with a case study from a comparable hospital. Day 14: phone call.", timestamp: daysAgo(2) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "The problem is that healthcare ops directors have aggressive spam filters and EA gatekeeping. What's your actual reply rate expectation?", timestamp: daysAgo(2) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Industry benchmark is 0.8–1.2% for healthcare cold email. I'll concede this is too low to hit our CAC targets. At $150 CPL and 1% conversion, CAC from cold outbound exceeds $15k, which breaks unit economics at our $30k ACV.", timestamp: daysAgo(2) + 4000 },
                { turn_id: 5, attempt_id: 1, speaker: "Critic", text: "So the approach fails on CAC. Does anything salvage it?", timestamp: daysAgo(2) + 5000 },
                { turn_id: 6, attempt_id: 1, speaker: "Agent", text: "Only if we use it purely for brand warming — 3-touch sequence with no conversion goal, purely to prime the audience for events and content. That changes the success metric from pipeline to awareness lift, but it can't be a primary revenue driver.", timestamp: daysAgo(2) + 6000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 2 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-002",
    timestamp: daysAgo(5),
    scenario: "Negotiating a strategic partnership with a larger competitor",
    context: "Our $3M ARR developer tooling startup has been approached by a $200M ARR player in the same space. They want a reseller agreement; we see potential for a deeper co-development partnership or an acqui-hire. We have 8 months of runway. Board is split on the outcome.",
    qualSummary: "The co-development partnership framing captured the most value but requires a 6-month negotiation window we may not have. The acqui-hire path is fastest but undervalued the team. Best path: use the partnership discussion as leverage to accelerate a fundraise.",
    qualResult: {
      run_id: "seed-run-002",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Co-Development Partnership", rank: 1, rationale: "Preserves independence, aligns incentives, and can include equity cross-holds. Highest value but longest to close.", when_to_use: "When you have 12+ months runway and a strong product roadmap to negotiate with." },
          { variant_id: "v2", title: "Reseller Agreement", rank: 2, rationale: "Closes fastest, generates immediate revenue, but limits strategic optionality. Risk: competitor learns your GTM and builds competing feature.", when_to_use: "When you need immediate revenue bridge and have low strategic leverage." },
          { variant_id: "v3", title: "Acqui-Hire Negotiation", rank: 3, rationale: "Undervalued the team at current offer. Use only as a floor for fundraise leverage, not an actual outcome to pursue.", when_to_use: "Never as primary goal; use offer as BATNA to strengthen fundraise position." },
        ],
        common_failure_modes: ["Negotiation extends beyond runway causing desperation discount", "Reseller agreement locks in exclusivity that blocks other distribution channels", "Competitor uses partnership discussions to extract roadmap information without closing"],
        recommended_next_experiment: "Commission a competitive valuation analysis using the partnership discussion as evidence of strategic interest, then approach 3 tier-1 VCs with this as a fundraise catalyst.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Co-Development Partnership",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Reframe the discussion from 'reseller agreement' to 'joint product integration' in the next meeting", rationale: "Language shift changes the negotiation dynamic from vendor to partner." },
              { step_number: 2, action: "Propose a 90-day technical integration sprint with shared engineering resources", rationale: "Demonstrates seriousness while keeping equity off the table initially." },
              { step_number: 3, action: "Request a cross-hold: 2% equity swap at current valuations", rationale: "Aligns long-term incentives without cash changing hands." },
            ],
            risks: ["Competitor may reject equity cross-hold as too complex", "90-day sprint may distract core product team", "Partnership may not survive leadership changes at larger company"],
            open_questions: ["Who is the internal sponsor at the larger company — and what's their political capital?", "Can we negotiate an exclusivity carve-out for our existing direct customers?"],
            grounding_citations: ["Partnership negotiation frameworks — HBR 2023", "Equity cross-hold structures in SaaS — a16z blog"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Walk me through your opening move in the first partnership meeting.", timestamp: daysAgo(5) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "I open with curiosity, not a proposal. I want to understand their internal motivation for this partnership. Is it to acquire our customer relationships? Our IP? Our team? The answer changes everything about what we should offer and what we should protect.", timestamp: daysAgo(5) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What if they're motivated primarily by blocking you from becoming a competitive threat?", timestamp: daysAgo(5) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Then the partnership is a trap. If their goal is to slow us down, any reseller or exclusivity agreement would be designed to limit our growth. We'd need to either walk away or structure the deal with explicit anti-competitive carve-outs — no exclusivity on vertical markets, right to terminate with 90-day notice.", timestamp: daysAgo(5) + 4000 },
                { turn_id: 5, attempt_id: 1, speaker: "Facilitator", text: "How do you use this discussion to accelerate your fundraise?", timestamp: daysAgo(5) + 5000 },
                { turn_id: 6, attempt_id: 1, speaker: "Agent", text: "We tell investors we have an inbound strategic interest from a $200M ARR player who wants to partner — without disclosing terms. This signals market validation and creates urgency. It's a legitimate fundraise catalyst that can compress a 90-day process to 45 days.", timestamp: daysAgo(5) + 6000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Reseller Agreement (Fast Close)",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Accept reseller terms but negotiate exclusivity removal and 12-month auto-renewal clause", rationale: "Preserve distribution optionality while getting immediate revenue." },
              { step_number: 2, action: "Use reseller revenue ($180k projected year 1) to extend runway by 4 months", rationale: "Buys time for a cleaner fundraise." },
            ],
            risks: ["Competitor learns GTM and replicates product features within 18 months", "Reseller revenue creates dependency that complicates future acquisition discussions"],
            open_questions: ["Can we negotiate a 'first look' clause for any acquisition offer from them?"],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "What are the critical terms you must have in the reseller agreement?", timestamp: daysAgo(5) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Three non-negotiables: no exclusivity clause, no source code access, and a 90-day termination right. Everything else is negotiable. I'd also push for a first-right-of-refusal on any acquisition offer they make to a direct competitor in our space — turns a tactical deal into strategic optionality.", timestamp: daysAgo(5) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "They're unlikely to agree to the first-right-of-refusal. What's your fallback?", timestamp: daysAgo(5) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Drop the ROFR and instead negotiate for a 'strategic review clause' — annual meeting to assess upgrade from reseller to deeper partnership. Weaker, but it keeps the relationship warm.", timestamp: daysAgo(5) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v3",
          title: "Acqui-Hire Path",
          status: "failed",
          final_plan: null,
          attempts: [
            {
              attempt_id: 1,
              passed: false,
              carry_forward: {
                what_failed: "Current acqui-hire offer implies $800k per engineer, which undervalues a team with $3M ARR and proprietary ML infrastructure. The offer does not include retention packages adequate to retain the team post-acquisition.",
                constraints_violated: ["Minimum acceptable valuation of $18M (6× ARR) not met", "Retention package covers less than 60% of team at current offer"],
                suggested_pivots: ["Use acqui-hire offer as a floor to establish valuation evidence in fundraise", "Counter-propose a structured earnout tied to ARR milestones to bridge valuation gap"],
              },
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Evaluate the acqui-hire offer on the table.", timestamp: daysAgo(5) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "At $8M total, this is an engineer-only valuation — they're pricing us as a talent acquisition, not a product business. With $3M ARR and growing 180% YoY, our product has standalone value they're not pricing in.", timestamp: daysAgo(5) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "But you have 8 months of runway. Isn't any liquidity better than running out of runway?", timestamp: daysAgo(5) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Not at this price. Taking the offer signals to the market that we couldn't fundraise, which is a signal future employers and investors read. If we can't get to $15M minimum — which is 5× ARR, below market — we're better off using the offer to catalyze a fundraise. We have 8 months. That's enough time.", timestamp: daysAgo(5) + 4000 },
                { turn_id: 5, attempt_id: 1, speaker: "Critic", text: "What's your BATNA if the fundraise fails?", timestamp: daysAgo(5) + 5000 },
                { turn_id: 6, attempt_id: 1, speaker: "Agent", text: "Default acqui-hire at floor price, or controlled wind-down with IP sale. Neither is good. But the probability of fundraise success given inbound strategic interest is high enough that we shouldn't take the $8M offer.", timestamp: daysAgo(5) + 6000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 3 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-003",
    timestamp: daysAgo(9),
    scenario: "Pricing strategy renegotiation with an enterprise client threatening churn",
    context: "Our largest customer ($420k ARR, 18% of revenue) is requesting a 35% price reduction at renewal, citing budget cuts and a competing offer from a cheaper vendor. We have 6 weeks until contract expiration. They represent our most-cited reference customer.",
    qualSummary: "Preserving the reference value while restructuring terms was the dominant strategy. A pure price cut failed on margin grounds; a feature-tiered offer preserved 92% of ARR with a clear expansion path.",
    qualResult: {
      run_id: "seed-run-003",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Value-Anchored Tier Restructure", rank: 1, rationale: "Preserves 92% of ARR by reducing seats while maintaining premium tier access. Creates natural expansion trigger.", when_to_use: "When customer has genuine budget constraints but high product stickiness." },
          { variant_id: "v2", title: "Multi-Year Lock with Discount", rank: 2, rationale: "15% discount for 2-year commitment preserves predictable revenue. Works if customer has budget certainty.", when_to_use: "When customer has stable budget and you need the predictability." },
        ],
        common_failure_modes: ["Reference customer loss signal causes pipeline freeze in same vertical", "Competitor uses price negotiation to get product evaluation access", "Discount sets a precedent that spreads to other enterprise renewals"],
        recommended_next_experiment: "Instrument NPS and product engagement data to identify the 3 power users at this account — their advocacy should be the centerpiece of the renewal conversation.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Value-Anchored Tier Restructure",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Request an executive business review before entering price discussions", rationale: "Surface value delivered — $2.8M in quantified savings based on their own data — before discussing price." },
              { step_number: 2, action: "Propose a restructured 3-tier contract: reduce seats by 20%, maintain premium features, add a success milestone for seat expansion", rationale: "Matches their near-term budget reality while preserving ARR floor." },
              { step_number: 3, action: "Include a reference customer clause: 2 case study appearances per year in exchange for $20k additional discount", rationale: "Monetizes the reference value they're already providing informally." },
            ],
            risks: ["Finance team overrides the operations sponsor's preference", "Competitor offer is genuinely better — need to assess feature parity"],
            open_questions: ["What specific budget line is being cut — IT, operations, or a new departmental budget?", "Who is the economic buyer at renewal vs. the day-to-day champion?"],
            grounding_citations: ["Customer success renewal playbooks — Gainsight 2024"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "You have 6 weeks. Walk me through your week-by-week plan.", timestamp: daysAgo(9) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Week 1: EBR with the VP of Operations and their CFO. We come in with a value report — $2.8M in documented savings from their own data, not our claims. This reframes the conversation from 'cost' to 'ROI.' Week 2: informal conversation with the daily champion to understand the real internal politics. Week 3: present the restructured offer. Weeks 4–5: negotiate. Week 6: close or BATNA.", timestamp: daysAgo(9) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What if the CFO doesn't show for the EBR? That's a signal they've already decided to churn.", timestamp: daysAgo(9) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "If the CFO declines the EBR, we send the value report by email with a 48-hour read receipt, then schedule a separate 20-minute call framed as 'reviewing the competitive landscape together.' If that also fails, we're in churn territory and should begin reference transition planning.", timestamp: daysAgo(9) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Multi-Year Lock with Discount",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Offer 15% discount for a 24-month prepaid commitment", rationale: "Locks in revenue certainty and removes annual renewal risk." },
              { step_number: 2, action: "Bundle implementation services for new department at no charge", rationale: "Expansion incentive valued at $40k — real cost to us is $12k." },
            ],
            risks: ["2-year lock may not match their budget cycle", "Prepaid requirement may be a blocker for mid-sized enterprise finance"],
            open_questions: ["What is their fiscal year end? Lock needs to align with their budget approval cycle."],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "What makes the multi-year offer attractive from the customer's perspective?", timestamp: daysAgo(9) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Budget certainty. For an enterprise finance team, knowing exactly what they're spending for 24 months simplifies budget planning. The 15% discount is $63k savings on their current contract — real money that CFOs can point to. The bundled implementation is an operational benefit their ops team will value independently.", timestamp: daysAgo(9) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "If their budget is genuinely constrained, how do they come up with prepayment?", timestamp: daysAgo(9) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "We offer annual payment with a 2-year term commitment as an alternative. They still get the 15% discount, we still get the churn protection. Prepayment is the ideal but annual payments with a 2-year lock is acceptable.", timestamp: daysAgo(9) + 4000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 4 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-004",
    timestamp: daysAgo(14),
    scenario: "Expanding into European markets with a $500k budget",
    context: "Our US-based SaaS tool (HR analytics) has inbound interest from 12 EU companies after a LinkedIn post went viral. We have $500k earmarked for EU expansion but no local team, no EU data processing agreements, and no understanding of GDPR implications for our data model.",
    qualSummary: "A UK-first beachhead with a local fractional GTM lead outperformed the multi-country simultaneous launch. GDPR compliance via a DPA template library reduced legal spend by 60% vs. custom counsel.",
    qualResult: {
      run_id: "seed-run-004",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "UK Beachhead + Sequenced Expansion", rank: 1, rationale: "UK has English-language advantage, post-Brexit data rules are separate from GDPR, and 3 of the 12 inbound leads are UK-based.", when_to_use: "When budget is constrained and you need a proof point before scaling." },
          { variant_id: "v2", title: "Multi-Country Simultaneous Launch", rank: 2, rationale: "Captures broader market faster but requires $800k+ budget and exposes you to 4 different regulatory regimes simultaneously.", when_to_use: "Post-Series B with dedicated EU operations team." },
        ],
        common_failure_modes: ["GDPR violations in data processing lead to regulatory action before revenue materializes", "Fractional GTM lead lacks enough context to close enterprise deals", "Currency hedging not addressed — EUR revenue creates FX risk for USD costs"],
        recommended_next_experiment: "Appoint a fractional CRO with EU SaaS experience for 6 months. Target the 3 UK leads immediately. Measure time-to-close vs. US baseline.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "UK Beachhead + Sequenced Expansion",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Engage a UK-based fractional VP Sales with 10+ years in HR tech", rationale: "Local relationships and accent matter in UK enterprise sales — removes the 'American vendor' discount." },
              { step_number: 2, action: "Commission a UK GDPR equivalence analysis (UK GDPR is substantively similar to EU GDPR)", rationale: "Reduces legal complexity vs. starting with EU proper." },
              { step_number: 3, action: "Deploy a UK-region AWS instance for UK customer data", rationale: "Data residency in UK eliminates the primary compliance objection." },
              { step_number: 4, action: "Close the 3 UK inbound leads within 90 days as reference customers", rationale: "UK references accelerate DACH and Nordics expansion in month 6+." },
            ],
            risks: ["Fractional sales resource may not have enough bandwidth for 3 simultaneous enterprise sales", "UK data residency adds $30k/year infrastructure cost not in original budget"],
            open_questions: ["What is the UK HR tech buyer's typical evaluation process?", "Do any of the 3 UK leads have EMEA procurement authority that could accelerate expansion?"],
            grounding_citations: ["UK ICO guidance on UK GDPR post-Brexit", "IDC European HR Technology Market 2024"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "How do you prioritize the 3 UK inbound leads?", timestamp: daysAgo(14) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Company size, decision speed, and reference potential. I want a lead that can close in 60 days AND will be a visible reference — ideally a recognizable brand. A mid-market UK retailer with 800 employees is better than an obscure professional services firm with 2,000, because the retailer's logo sells the next 10 deals.", timestamp: daysAgo(14) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What if none of the 3 leads are logos you can publicly reference?", timestamp: daysAgo(14) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Then we prioritize speed-to-revenue over logo value. Revenue extends runway and validates the market. We can build reference cases in year 2 when we have options. Beggars can't be choosers in market entry.", timestamp: daysAgo(14) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Multi-Country Launch (DACH + UK + Nordics)",
          status: "failed",
          final_plan: null,
          attempts: [
            {
              attempt_id: 1,
              passed: false,
              carry_forward: {
                what_failed: "Budget analysis shows multi-country launch requires €820k minimum: €180k legal/compliance per country × 3 + €200k field sales + €140k infrastructure. This exceeds the $500k (≈€460k) budget by 78%.",
                constraints_violated: ["Budget constraint: $500k cannot support multi-country launch", "Regulatory: simultaneous GDPR and German BDSG compliance requires 2 separate legal engagements"],
                suggested_pivots: ["UK-only beachhead is the only viable approach within budget", "Alternatively, partner with an EU-based HR consultancy as a distribution channel to reach DACH without direct presence"],
              },
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Model the budget requirements for a simultaneous DACH, UK, and Nordics launch.", timestamp: daysAgo(14) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Legal setup: UK company registration, GDPR DPA templates, EU Standard Contractual Clauses — call it €25k. Then EU data processing infrastructure: €40k/year. Field sales: fractional VP in each region — €60k each for 3 regions. That's already €205k before any marketing spend or customer success headcount.", timestamp: daysAgo(14) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What about German labor law implications if you hire a full-time employee in Germany?", timestamp: daysAgo(14) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "German Betriebsrat (works council) requirements kick in at 5+ employees. But even before that, German employment contracts have mandatory notice periods of 4 weeks minimum, usually 3 months at executive level. Wrongful termination exposure is significant. We'd need an EOR like Deel or Remote — add €18k/year per employee. This is getting expensive fast.", timestamp: daysAgo(14) + 4000 },
                { turn_id: 5, attempt_id: 1, speaker: "Critic", text: "Bottom line: can $500k support this?", timestamp: daysAgo(14) + 5000 },
                { turn_id: 6, attempt_id: 1, speaker: "Agent", text: "No. Multi-country launch needs at minimum $820k for year one with minimal marketing. We're 64% over budget before generating a dollar of EU revenue. This approach fails the budget constraint.", timestamp: daysAgo(14) + 6000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 5 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-005",
    timestamp: daysAgo(19),
    scenario: "Managing a public PR crisis after a data breach affecting 80,000 users",
    context: "Our fintech app experienced a SQL injection attack that exposed 80,000 users' email addresses and partial credit card data (last 4 digits only). We discovered it 48 hours ago. No passwords or full card numbers were exposed. Legal is involved. We have not yet made a public statement.",
    qualSummary: "Proactive transparency within 72 hours outperformed delayed disclosure in every simulation. The key differentiator was the speed of the user notification email and the quality of the public post-mortem.",
    qualResult: {
      run_id: "seed-run-005",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Proactive 72-Hour Disclosure", rank: 1, rationale: "Meets regulatory minimums, preserves user trust, and allows you to control the narrative before media discovers the breach.", when_to_use: "Always — delayed disclosure violates GDPR 72-hour notification requirement and typically worsens media coverage." },
          { variant_id: "v2", title: "Coordinated Media + User Notification", rank: 2, rationale: "Adding a coordinated press briefing improves narrative control but requires a PR firm on 24-hour notice.", when_to_use: "If you have an established PR relationship and the breach affects a newsworthy number of users (>10k)." },
        ],
        common_failure_modes: ["Legal hold on disclosure delays notification past 72-hour GDPR window, triggering regulatory penalty", "Notification email uses passive voice and minimization language — users interpret as cover-up", "CEO statement is too technical — causes confusion, increases support volume 5×"],
        recommended_next_experiment: "Draft the user notification email and the public post-mortem now, before the press finds out. Run both through a plain-language test with 5 non-technical users.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Proactive 72-Hour Disclosure",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Send user notification email within 48 hours (before the GDPR 72-hour window)", rationale: "Regulatory compliance and narrative control. Email must be direct, plain-language, and include specific actions users should take." },
              { step_number: 2, action: "Notify the ICO (Information Commissioner's Office) and relevant US state regulators", rationale: "Legal obligation — failure to notify regulators within 72 hours triggers fines up to 4% of global annual revenue." },
              { step_number: 3, action: "Publish a public post-mortem within 7 days including root cause, timeline, and remediation steps", rationale: "Post-mortems with specific technical detail rebuild trust with technical users and press." },
              { step_number: 4, action: "Offer 12 months of free credit monitoring to all affected users", rationale: "Tangible remedy reduces legal exposure and user churn." },
            ],
            risks: ["Post-mortem may contain information that increases legal liability", "Credit monitoring offer may be interpreted as admission of greater harm than occurred"],
            open_questions: ["Has legal cleared the post-mortem for publication?", "Do we need to notify financial regulators beyond ICO — FCA or CFPB?"],
            grounding_citations: ["GDPR Article 33 — Notification of personal data breach to supervisory authority", "FTC Data Breach Response Guide 2024"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Draft the key points for the user notification email.", timestamp: daysAgo(19) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Subject line: 'Important security notice about your [AppName] account.' Opening: 'We want to be direct with you about something that happened.' Three sentences: what was accessed (email address and last 4 of card), what was NOT accessed (full card, password, SSN), and what we're doing (free credit monitoring, patch deployed, third-party audit). Then one action item for the user: update their password as a precaution, even though passwords weren't exposed.", timestamp: daysAgo(19) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "Legal will push back on 'we want to be direct' as informal. How do you hold the line?", timestamp: daysAgo(19) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "I'd show legal the research: plain-language breach notifications have 40% lower churn follow-through than legalistic ones. The goal of the email is not just compliance — it's retention. I'd propose a hybrid: legal can add a disclaimer footer, but the body stays in plain language. Most legal teams accept this compromise.", timestamp: daysAgo(19) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Coordinated Press + User Notification",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Brief 2 key technology journalists under embargo 24 hours before public disclosure", rationale: "Allows you to shape the story — reporters with early access write more balanced pieces." },
              { step_number: 2, action: "Time the press release and user email for 9am ET on a Tuesday — not a Friday", rationale: "Friday news dumps are a cliché associated with cover-ups. Tuesday maximizes addressable coverage before weekend." },
            ],
            risks: ["Embargo leak causes uncontrolled story before user notification goes out", "Journalist decides not to honor embargo — no legal recourse"],
            open_questions: ["Which journalists have covered your company positively in the past?"],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Is a media embargo appropriate here?", timestamp: daysAgo(19) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "It's a calculated risk. For a breach of 80,000 users — significant but not catastrophic — proactively briefing 2 trusted journalists gives us story co-authorship. The risk is embargo breach. I'd brief journalists at publications where we have prior positive coverage and a real relationship with the reporter, not cold contacts.", timestamp: daysAgo(19) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "The 72-hour GDPR clock started 48 hours ago. Can you execute an embargo briefing in 24 hours?", timestamp: daysAgo(19) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "No. With 24 hours remaining, the media coordination is secondary to regulatory compliance. File the ICO notification now, send user emails now. If we have bandwidth for media coordination within this window, we do it simultaneously — but user notification and regulatory filing take absolute priority.", timestamp: daysAgo(19) + 4000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 6 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-006",
    timestamp: daysAgo(24),
    scenario: "Hiring a VP of Sales to scale from $2M to $10M ARR",
    context: "We're a 22-person Series A startup in the developer tools space. Our current $2M ARR is from founder-led sales. We want to hire a VP of Sales who can build a repeatable motion and hit $10M ARR within 24 months. Compensation budget is $220k base + equity.",
    qualSummary: "A VP with a specific developer-tools playbook outperformed a generic enterprise SaaS background. The key hiring filter: candidates who have personally closed $1M+ in developer tooling deals within the last 3 years.",
    qualResult: {
      run_id: "seed-run-006",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Domain-Specific VP (Dev Tools)", rank: 1, rationale: "Developer buyer persona requires specific credibility. A generic SaaS VP will take 6 months to learn the motion vs. 6 weeks for a domain specialist.", when_to_use: "Always when the buyer is technical and the product is developer-adjacent." },
          { variant_id: "v2", title: "Head of Sales (IC) First, VP Later", rank: 2, rationale: "Lower risk — hire a proven individual contributor first to refine the motion, then hire a VP once you have a documented playbook to hand them.", when_to_use: "When you're not ready to give a VP enough runway to succeed — you need 6 months of repeatable pipeline first." },
        ],
        common_failure_modes: ["VP hire fails because the product isn't ready for a repeatable sales motion", "Founder-sales relationship with key customers doesn't transfer cleanly to VP", "Compensation misalignment — VP expects equity that dilutes existing team"],
        recommended_next_experiment: "Before posting the VP role, document the last 5 deals in a sales playbook. If you can't articulate the motion, you're not ready to hire a VP.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Domain-Specific VP (Dev Tools)",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Define the scorecard before sourcing: must have closed $1M+ in dev tools, must have built a team of 5+ AEs, must not require inbound pipeline to succeed", rationale: "Scorecard prevents pattern matching on impressive resumes vs. relevant track records." },
              { step_number: 2, action: "Source from your own customers first — ask who sold them their last dev tool", rationale: "Warm referrals from customers have 3× higher retention than recruiter placements in VP roles." },
              { step_number: 3, action: "Require a 90-day plan presentation in the final interview round", rationale: "Tests strategic thinking AND reveals how much they understand your market without being coached." },
            ],
            risks: ["Small pool of domain-specific candidates allows them to negotiate up compensation", "Domain experts may be too tactical for the organizational build you need"],
            open_questions: ["What's the equity package relative to current team — is it competitive?", "Are you prepared to give the VP a headcount budget of 4 AEs in year one?"],
            grounding_citations: ["First Round Capital — How to hire your first VP of Sales", "Sales Hacker benchmark: VP of Sales compensation 2024"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "What's the single biggest mistake founders make hiring a VP of Sales?", timestamp: daysAgo(24) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Hiring a VP when they need a sales rep. A VP of Sales at a 22-person company will be doing rep work for 18 months while trying to build a team. If you're not ready to let them hire 3 AEs within 6 months, don't call the role VP.", timestamp: daysAgo(24) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "How do you evaluate whether a candidate's track record is transferable to your context?", timestamp: daysAgo(24) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Three reference calls minimum — including one former direct report and one former customer. Ask the direct report: 'Would you work for this person again, and why?' Ask the customer: 'Did this person understand your problem or just demo the product?' The answers tell you more than any interview.", timestamp: daysAgo(24) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Senior AE First, VP Later",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Hire 2 senior AEs at $120k base + commission immediately", rationale: "Validates that the sales motion works with someone other than the founder in 90 days." },
              { step_number: 2, action: "Document every win and loss for 6 months — build the playbook", rationale: "A VP hired into a documented playbook ramps 40% faster than one hired into a blank slate." },
              { step_number: 3, action: "Promote the top AE to player-coach VP or hire externally based on results", rationale: "Internal VP has context; external VP has scale experience. The AE data helps you choose." },
            ],
            risks: ["AEs may plateau without management", "Founder remains the de facto sales leader for 9+ months — not scalable"],
            open_questions: ["Do you have the recruiting bandwidth to hire 2 senior AEs in 60 days?"],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "What's the argument for delaying the VP hire?", timestamp: daysAgo(24) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "The VP will fail if they arrive before the motion is defined. They'll spend 6 months figuring out what works, by which time the board is questioning their performance. Hiring 2 senior AEs first gives you 6 months of data that tells you exactly what the VP needs to scale. It's also 40% cheaper in equity.", timestamp: daysAgo(24) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "Isn't 9+ months of founder-led sales a bottleneck that kills velocity?", timestamp: daysAgo(24) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "The founder stays in deals for the first 90 days to train the AEs, then steps back. AEs should be running calls independently by month 4. If that transition fails, you have a hiring problem, not a VP problem. Fix the AE problem first.", timestamp: daysAgo(24) + 4000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 7 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-007",
    timestamp: daysAgo(31),
    scenario: "Pivoting from a failing consumer app to enterprise sales",
    context: "Our consumer habit-tracking app has 120k downloads but only 1,200 paying users at $8/month. CAC is $38, LTV is $96. We've noticed 3 SMBs are using us for team accountability. We're considering pivoting to a B2B wellness tool.",
    qualSummary: "The pivot is viable but requires a minimum 18-month runway commitment and a complete rebuild of the monetization model. The fastest path is a hybrid: keep the consumer product alive on maintenance mode while building the B2B product in parallel using the 3 existing SMB customers as co-designers.",
    qualResult: {
      run_id: "seed-run-007",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Hybrid: Consumer Maintenance + B2B Build", rank: 1, rationale: "Consumer revenue ($9.6k MRR) funds the B2B build. 3 existing SMB customers become design partners. Lowest risk path.", when_to_use: "When you have enough consumer revenue to cover base costs while building B2B." },
          { variant_id: "v2", title: "Hard Pivot, Consumer Sunset", rank: 2, rationale: "Faster B2B focus but destroys existing consumer goodwill and may trigger churn before B2B revenue materializes.", when_to_use: "Only if consumer product is actively losing money or the team cannot operate both tracks." },
        ],
        common_failure_modes: ["B2B product is too similar to consumer product — buyers see it as a consumer toy", "Pricing too low out of consumer habit — B2B pricing should start at $15/seat/month minimum", "No enterprise features: SSO, admin dashboard, usage reporting — deal-breakers for SMBs"],
        recommended_next_experiment: "Interview all 3 SMB users this week. Ask: what would they pay for a version built for teams? What features are non-negotiable? Use their answers to define the B2B MVP.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Hybrid: Consumer Maintenance + B2B Build",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Contact all 3 SMB users this week and offer them a 12-month free enterprise license in exchange for weekly product feedback sessions", rationale: "Design partners reduce product risk and provide proof points for future sales." },
              { step_number: 2, action: "Freeze consumer feature development — maintenance mode only", rationale: "Frees engineering resources for B2B build without killing consumer revenue." },
              { step_number: 3, action: "Define B2B MVP: team dashboard, admin controls, Slack integration, CSV data export", rationale: "These 4 features are the minimum enterprise buyers expect and are not available in the consumer product." },
              { step_number: 4, action: "Price B2B at $18/seat/month, minimum 10 seats ($180/month minimum)", rationale: "$18/seat is at the lower end of comparable wellness SaaS tools — room to move up as features expand." },
            ],
            risks: ["Design partner feedback conflicts with broader market needs", "Consumer users notice maintenance mode and perception of abandonment increases churn"],
            open_questions: ["Are any of the 3 SMB customers willing to pay now vs. for free access?", "What is the minimum viable B2B feature set that generates a paying customer?"],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "How do you position the pivot to existing consumer users without causing panic?", timestamp: daysAgo(31) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "You don't announce a pivot. You announce an enterprise tier. The messaging is additive: 'We're launching [AppName] for Teams.' Consumer users see it as the product growing, not changing. Keep all existing consumer plans exactly as-is. The pivot is internal — externally it's an expansion.", timestamp: daysAgo(31) + 2000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Hard Pivot: Consumer Sunset",
          status: "failed",
          final_plan: null,
          attempts: [
            {
              attempt_id: 1,
              passed: false,
              carry_forward: {
                what_failed: "Consumer sunset eliminates $9.6k MRR before B2B revenue materializes. At current burn, this compresses runway from 14 months to 8 months — insufficient to close first 3 enterprise deals.",
                constraints_violated: ["Minimum runway constraint of 12 months for B2B sales cycle not met", "Consumer goodwill destruction harms App Store ratings, increasing future CAC for any consumer offering"],
                suggested_pivots: ["Maintenance mode hybrid is the only approach that preserves runway", "If the team cannot manage both, hire a part-time consumer support contractor ($3k/month) to free engineering"],
              },
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Model the runway impact of sunsetting the consumer product.", timestamp: daysAgo(31) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Consumer MRR is $9,600. Monthly burn is $68k. Consumer revenue covers 14% of burn. Losing it extends the runway reduction from month 14 to month 8 — we lose 6 months of runway. Given B2B enterprise sales cycles of 60–90 days and a pipeline that doesn't exist yet, month 8 is too tight.", timestamp: daysAgo(31) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What if we use the consumer shutdown to force urgency and close the first B2B deal faster?", timestamp: daysAgo(31) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Artificial urgency doesn't work in B2B. Enterprise procurement has its own timeline driven by budget cycles and committee approval, not your runway. The shutdown creates team anxiety without accelerating customer decisions. It's a self-defeating move.", timestamp: daysAgo(31) + 4000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 8 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-008",
    timestamp: daysAgo(38),
    scenario: "Raising a Series A while navigating conflicting investor demands",
    context: "We've received term sheets from 3 investors: a $4M offer at $18M pre-money from a generalist fund with a board seat, a $6M offer at $24M pre-money from a strategic corporate VC with a right-of-first-refusal on acquisition, and a $3M offer at $20M pre-money from an angel syndicate with no board involvement.",
    qualSummary: "The generalist fund term sheet offered the best long-term optionality despite the lowest valuation. The corporate VC's ROFR was a structural deal-breaker that would suppress future fundraise and acquisition options.",
    qualResult: {
      run_id: "seed-run-008",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Generalist VC Lead + Angel Co-Investment", rank: 1, rationale: "Best long-term optionality. Board seat adds governance support. No ROFR means future M&A and fundraise remain unencumbered.", when_to_use: "When your goal is to build an independent company or keep M&A options maximally open." },
          { variant_id: "v2", title: "Corporate VC Lead", rank: 2, rationale: "Highest valuation, but ROFR clause functionally caps acquisition price and may suppress future VC participation.", when_to_use: "Only if the corporate partner's distribution network is critical to your GTM — and even then, negotiate the ROFR away." },
        ],
        common_failure_modes: ["ROFR not flagged during due diligence — discovered by Series B lead too late", "Board dynamics misaligned — generalist board member doesn't understand the technical product", "Dilution calculation error — founders don't model full dilution including option pool expansion"],
        recommended_next_experiment: "Have an M&A attorney review the ROFR clause in the corporate VC term sheet — specifically, what constitutes a 'triggering event' and whether it covers secondary sales.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Generalist VC at $18M Pre",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Accept the $4M lead from the generalist fund", rationale: "Best long-term optionality and cleanest cap table." },
              { step_number: 2, action: "Invite the angel syndicate as a co-investor for $1M to bring the round to $5M", rationale: "Increases round size without adding a conflicting board member or ROFR." },
              { step_number: 3, action: "Negotiate the board seat: 1 investor seat + 1 independent seat to be jointly appointed", rationale: "Balances investor influence with independent governance." },
            ],
            risks: ["Generalist fund may not have domain expertise to help with developer GTM", "Angel syndicate may have investors who conflict with future institutional rounds"],
            open_questions: ["What is the fund's portfolio construction — will they lead a Series B or is this a one-shot check?", "Who specifically will be the board member — GP or associate?"],
            grounding_citations: ["NVCA Model Legal Documents — Series A term sheet", "Venture Deals — Feld & Mendelson"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Why accept the lowest valuation?", timestamp: daysAgo(38) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Valuation at Series A is largely irrelevant to founder outcome. What matters is: who controls the board, what rights constrain future optionality, and whether the investor can lead the next round. The $18M pre-money generalist fund offers the cleanest set of answers on all three. The $6M ROFR deal is a future M&A suppressor — it could cost you $20M+ in exit value in 4 years.", timestamp: daysAgo(38) + 2000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Corporate VC at $24M Pre",
          status: "failed",
          final_plan: null,
          attempts: [
            {
              attempt_id: 1,
              passed: false,
              carry_forward: {
                what_failed: "The ROFR clause gives the corporate VC the right to match any acquisition offer at the price offered by a third party. This effectively caps the acquisition price because strategic acquirers won't engage in a bidding process they know the ROFR holder will match. Legal analysis estimates this suppresses exit value by 15–25%.",
                constraints_violated: ["Future M&A optionality must remain unencumbered — ROFR violates this constraint", "Future VC participation: top-tier Series B funds typically decline to participate in rounds with corporate ROFR holders on the cap table"],
                suggested_pivots: ["Negotiate to remove the ROFR entirely — most corporate VCs will accept this if pushed", "If ROFR cannot be removed, cap it at a 5-year expiration and limit it to acquisition offers below $100M"],
              },
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Evaluate the corporate VC's right-of-first-refusal clause.", timestamp: daysAgo(38) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "The ROFR is a structural problem. Any potential acquirer looking at us will know the corporate VC can match their offer. This disincentivizes competitive bidding — acquirers won't put serious resources into diligence knowing they might be trumped at the altar. The $6M at $24M pre sounds great until you realize it might cost $30M in Series B participation and $15M in exit suppression.", timestamp: daysAgo(38) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What if the corporate VC's strategic value — their distribution network — is worth the ROFR cost?", timestamp: daysAgo(38) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Then we negotiate a commercial partnership agreement separate from the investment that captures the distribution value without the ROFR. The commercial partnership doesn't require equity. The ROFR is the investment's most dangerous clause and is negotiable — most corporate VCs will remove it under pushback.", timestamp: daysAgo(38) + 4000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 9 ─────────────────────────────────────────────────────────────────
  {
    id: "seed-run-009",
    timestamp: daysAgo(45),
    scenario: "Migrating a legacy monolith to microservices without downtime",
    context: "We have a 7-year-old Rails monolith serving 50,000 daily active users. It's hitting performance limits at scale and making feature velocity slow. Engineering wants microservices. Product wants zero downtime and no degraded user experience during the transition. Timeline: 18 months.",
    qualSummary: "The strangler fig pattern with feature flags was the only approach that met the zero-downtime constraint. Big-bang rewrite scenarios failed consistently due to integration complexity and team cognitive load.",
    qualResult: {
      run_id: "seed-run-009",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Strangler Fig + Feature Flags", rank: 1, rationale: "Lowest risk migration pattern. Migrate service-by-service behind feature flags, roll back instantly if issues arise.", when_to_use: "Always for monolith migrations with a zero-downtime constraint." },
          { variant_id: "v2", title: "Big-Bang Parallel Rewrite", rank: 2, rationale: "Theoretically cleaner architecture but extremely high risk. Every migration of this kind has taken 2–3× longer than estimated.", when_to_use: "Never for a production system with 50k DAU. Only for greenfield or low-usage internal tools." },
        ],
        common_failure_modes: ["Distributed monolith antipattern: services are deployed separately but still share a database", "Data consistency issues during dual-write period cause subtle bugs that appear weeks after cutover", "Team splits into monolith team vs. microservices team causing knowledge silos"],
        recommended_next_experiment: "Identify the single highest-latency endpoint in the monolith. Extract it as a proof-of-concept microservice behind a feature flag and run for 2 weeks. Measure latency delta and rollback capability.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Strangler Fig + Feature Flags",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Identify the 5 highest-impact service candidates using APM data (Datadog/New Relic)", rationale: "Extract the highest pain points first for maximum engineering morale and performance ROI." },
              { step_number: 2, action: "Implement an API gateway (Kong or AWS API Gateway) to route traffic between monolith and new services", rationale: "The gateway enables gradual traffic shifting without changing client code." },
              { step_number: 3, action: "Establish a dual-write period for data consistency: new service writes to both old and new DB for 4 weeks", rationale: "Eliminates data divergence risk during the transition." },
              { step_number: 4, action: "Use feature flags (LaunchDarkly or Unleash) to control traffic percentage per service", rationale: "Enables 1% → 10% → 100% traffic ramp with instant rollback at any stage." },
            ],
            risks: ["Dual-write increases DB load by 40% during migration windows", "Feature flag sprawl creates technical debt if not cleaned up post-migration", "API gateway becomes a single point of failure — needs HA configuration"],
            open_questions: ["Do we have enough observability (metrics, tracing, alerting) to detect issues in the new services?", "What is the rollback playbook if a service fails at 50% traffic?"],
            grounding_citations: ["Martin Fowler — Strangler Fig Application pattern", "Netflix Tech Blog — Service-by-service migration strategy"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Which service do you extract first?", timestamp: daysAgo(45) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "The authentication service. It's high-traffic, well-understood, has a clean interface, and its extraction doesn't require data model changes. It's also high-visibility — a successful auth service extraction proves the pattern works and builds engineering confidence. Never start with a service that has complex data dependencies.", timestamp: daysAgo(45) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "Auth is also the highest-risk service to touch — any issues affect every user immediately.", timestamp: daysAgo(45) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "That's why we run it at 1% traffic for 2 weeks before incrementing. 1% of 50k DAU is 500 users — enough to catch edge cases but not enough to cause widespread user impact if something goes wrong. We alert on error rate delta of >0.01% and auto-rollback via feature flag.", timestamp: daysAgo(45) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Big-Bang Parallel Rewrite",
          status: "failed",
          final_plan: null,
          attempts: [
            {
              attempt_id: 1,
              passed: false,
              carry_forward: {
                what_failed: "Timeline analysis: a full parallel rewrite requires 14 months of engineering time for a 7-year codebase at standard throughput. With 4 engineers on the rewrite, this becomes 20 months minimum — exceeding the 18-month constraint. Data consistency during cutover is unsolvable without a multi-day maintenance window, violating the zero-downtime constraint.",
                constraints_violated: ["Zero downtime constraint violated — cutover requires 6–18 hour maintenance window", "18-month timeline constraint violated — big-bang rewrite estimated at 20–28 months"],
                suggested_pivots: ["Strangler fig pattern is the only approach that meets both constraints", "Consider a hybrid: strangler fig for 80% of services, targeted rebuild for the 20% with highest technical debt"],
              },
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "What is the biggest technical risk of a big-bang rewrite?", timestamp: daysAgo(45) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Two risks compound: integration complexity and scope creep. Every 'while we're at it' decision adds 2 weeks. For a 7-year codebase, there are hundreds of edge cases that only surface during integration testing. The mythical man-month effect kicks in hard — adding engineers to accelerate the rewrite often slows it down.", timestamp: daysAgo(45) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What's the cutover plan? How do you switch 50k DAU without downtime?", timestamp: daysAgo(45) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "You can't. A big-bang cutover with zero downtime requires a dual-write period for every data store in the monolith — typically 5–12 databases. The synchronization complexity is O(n²) with the number of services. For this system, it's a 6-18 hour maintenance window minimum. The constraint is violated. This approach fails.", timestamp: daysAgo(45) + 4000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 10 ────────────────────────────────────────────────────────────────
  {
    id: "seed-run-010",
    timestamp: daysAgo(52),
    scenario: "Building a developer community around an open-source CLI tool",
    context: "We've open-sourced a CI/CD tool that has 3,000 GitHub stars and 200 weekly active contributors. We want to build a community that drives organic growth, creates a talent pipeline, and supports a future enterprise product. We have zero dedicated community management budget.",
    qualSummary: "The Discord-first community with weekly office hours converted at 3× the rate of async-only forum approaches. The key investment: one engineering leader spending 5 hours/week on community engagement.",
    qualResult: {
      run_id: "seed-run-010",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Discord Community + Weekly Office Hours", rank: 1, rationale: "Real-time community drives contribution velocity. Office hours create personal connection with maintainers that async tools can't replicate.", when_to_use: "When you have at least one engineering leader willing to invest 5 hours/week consistently." },
          { variant_id: "v2", title: "Discourse Forum + Monthly Meetups", rank: 2, rationale: "Lower maintenance burden but slower community growth. Better for communities that are already established.", when_to_use: "When your community skews toward async contributors in distributed timezones." },
        ],
        common_failure_modes: ["Community manager burns out from 24/7 Discord moderation expectations", "Open-source community diverges from enterprise product roadmap — OSS contributors feel abandoned when features are enterprise-gated", "GitHub stars don't convert to paying customers — vanity metric trap"],
        recommended_next_experiment: "Launch a 'contributor spotlight' series: interview 1 contributor per week in the Discord. Measure weekly active user growth over 60 days. Target: 15% week-over-week growth in Discord members.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Discord Community + Weekly Office Hours",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Launch a structured Discord with 5 channels: #announcements, #help, #contributors, #showcase, #enterprise-discussions", rationale: "Channel structure prevents noise and routes enterprise discussions away from community channels." },
              { step_number: 2, action: "Establish a 90-minute weekly 'office hours' call with a senior engineer", rationale: "Office hours create the personal connection that drives deep contributors." },
              { step_number: 3, action: "Define a contributor ladder: Good First Issue → Core Contributor → Maintainer", rationale: "Visible progression drives contribution motivation. Core contributors become your talent pipeline." },
            ],
            risks: ["Discord moderation at scale requires dedicated person at 5k+ members", "Office hours attendance will drop if value isn't consistently high"],
            open_questions: ["Which engineer has the most community credibility — based on past public contributions or speaking?", "What's the enterprise gatekeeping policy — which features stay OSS vs. become paid?"],
            grounding_citations: ["GitHub State of the Octoverse 2024", "How Discord built their developer community — a16z blog"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "How do you prevent the community from feeling abandoned when you ship enterprise-only features?", timestamp: daysAgo(52) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "You publish the roadmap publicly and explain the logic for each tier decision. 'This feature requires enterprise data infrastructure, so it's paid. This core feature stays OSS forever.' The community respects transparency even when they disagree. What they can't stand is surprise gatekeeping. The Redis license controversy is a cautionary tale — they lost 40% of contributors overnight after an opaque license change.", timestamp: daysAgo(52) + 2000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Discourse Forum + Monthly Meetups",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Migrate from GitHub Discussions to Discourse for richer threading and search", rationale: "Discourse search drives 60% of support resolution without human intervention." },
              { step_number: 2, action: "Host quarterly virtual meetups with recorded sessions archived publicly", rationale: "Async-first community benefits from periodic synchronous events." },
            ],
            risks: ["Lower engagement velocity than real-time community", "Monthly meetup cadence may be too slow to build momentum in the first 6 months"],
            open_questions: ["Can Discourse be self-hosted or do we use hosted tier?"],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "What's the advantage of Discourse over Discord for a technical community?", timestamp: daysAgo(52) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Search and permanence. Discord messages are ephemeral and unsearchable at scale. Discourse threads rank on Google, which drives organic discovery. For a developer tool, Google-searchable documentation + community answers is a compound growth engine. The tradeoff is real-time community feel — Discord wins that.", timestamp: daysAgo(52) + 2000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 11 ────────────────────────────────────────────────────────────────
  {
    id: "seed-run-011",
    timestamp: daysAgo(61),
    scenario: "Restructuring an engineering team after a failed product launch",
    context: "We launched a new product line 4 months ago. It generated $80k in pre-orders but only $12k in actual revenue after significant churn. The engineering team of 11 is demoralized. 2 senior engineers have submitted notice. The CTO believes the failure was a product-market fit issue; the CEO believes it was execution.",
    qualSummary: "The attribution debate between product-market fit and execution needs to be resolved with data before any restructuring. Simulations showed that premature restructuring in either direction caused additional talent loss without improving outcomes.",
    qualResult: {
      run_id: "seed-run-011",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Retrospective-First, Then Restructure", rank: 1, rationale: "Conduct a structured post-mortem to resolve the PMF vs. execution debate with evidence before making any personnel or structure changes.", when_to_use: "When there is leadership disagreement on root cause — acting without consensus causes second-order talent loss." },
          { variant_id: "v2", title: "Retain Senior Engineers, Pivot Team Mission", rank: 2, rationale: "Retain the 2 senior engineers with mission-specific retention packages tied to the revised product strategy.", when_to_use: "Use in parallel with the retrospective — don't wait to begin retention conversations." },
        ],
        common_failure_modes: ["CEO and CTO public disagreement leaks to team — accelerates resignations", "Post-mortem becomes blame session rather than learning exercise", "Retention package is too generic — senior engineers want mission alignment, not just cash"],
        recommended_next_experiment: "Run a 3-hour structured post-mortem this week using the '5 Whys' framework, facilitated by an external party. Require CEO and CTO to agree on root cause document before any restructuring announcement.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Retrospective-First",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Commission an external facilitator to run a 3-hour post-mortem with the full team", rationale: "External facilitation removes blame dynamics and ensures psychological safety for honest assessment." },
              { step_number: 2, action: "Before the post-mortem, interview the 10 churned customers individually to understand their reasons", rationale: "Customer churn data is the only objective input that resolves the PMF vs. execution debate." },
              { step_number: 3, action: "Publish the post-mortem document internally within 48 hours of the session", rationale: "Transparency signals to the team that leadership has processed the failure and is moving forward." },
            ],
            risks: ["Churned customers may not be willing to do exit interviews this late", "Post-mortem document may create legal risk if it admits product defects"],
            open_questions: ["Who runs the retrospective if there's no internal facilitator?", "How do we handle the 2 engineers who have already submitted notice — do we include them in the retro?"],
            grounding_citations: ["Google Project Aristotle — Psychological safety in teams", "Blameless post-mortem framework — SRE Workbook"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "How do you run a post-mortem when there's already a blame dynamic between CEO and CTO?", timestamp: daysAgo(61) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "You don't put them in the same room without a structure that makes blame non-productive. The 5 Whys framework forces the conversation to stay causal: why did customers churn? What feature gaps drove that? What decisions led to those gaps? At each level, you're documenting decisions, not people. The external facilitator enforces this. If the CEO or CTO breaks the format, the facilitator redirects — they can do this neutrally in a way an internal person can't.", timestamp: daysAgo(61) + 2000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Retain Senior Engineers with Mission Packages",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Schedule 1:1s with the 2 departing engineers this week — before exit interviews", rationale: "Exit interview mentality means they've decided. Pre-exit 1:1 is the retention window." },
              { step_number: 2, action: "Offer: additional 0.5% equity cliff-reset tied to 18-month revised product mission", rationale: "Mission alignment is the primary driver for senior engineers, not cash. Tie equity to the new mission." },
              { step_number: 3, action: "Give the senior engineers explicit ownership of a critical component of the revised strategy", rationale: "Ownership and autonomy are the retention levers that matter at senior IC level." },
            ],
            risks: ["Retention offer may be interpreted as desperation — senior engineers may have already committed elsewhere", "Equity cliff-reset may create resentment in other team members"],
            open_questions: ["What is the revised product mission? You can't offer mission alignment without a mission.", "Have the engineers been given any signal about the new direction yet?"],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "What's the best opening for a retention conversation with a senior engineer who has already resigned?", timestamp: daysAgo(61) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Don't open with the offer. Open with genuine curiosity: 'Can you tell me what we would have needed to look like for you to want to stay?' Let them describe their ideal outcome. Often it's not what you expect — it might be autonomy, not salary. Once you understand their actual need, you can make an offer that addresses it specifically. Generic retention packages rarely work on senior engineers.", timestamp: daysAgo(61) + 2000 },
              ],
            },
          ],
        },
      ],
    },
  },

  // ── 12 ────────────────────────────────────────────────────────────────
  {
    id: "seed-run-012",
    timestamp: daysAgo(72),
    scenario: "Acquiring a smaller competitor to accelerate market entry into fintech",
    context: "We're a $15M ARR RegTech company considering acquiring a $2M ARR competitor that has strong regulatory relationships in 3 states we don't serve. Asking price is $8M (4× ARR). We have $12M cash on hand. Integration risk is our board's primary concern.",
    qualSummary: "The acquisition is strategically sound but integration risk is real. An earn-out structure with state regulatory milestone triggers reduces cash outlay by $2M and aligns seller incentives with integration success.",
    qualResult: {
      run_id: "seed-run-012",
      status: "completed",
      attempts: [],
      final_plan: null,
      comparative_summary: {
        ranked_approaches: [
          { variant_id: "v1", title: "Earn-Out with Regulatory Milestone Triggers", rank: 1, rationale: "Reduces upfront cash outlay by $2M, aligns seller incentives with integration success, and ties payment to the specific value driver — state regulatory relationships.", when_to_use: "When the core value of the acquisition is relationship-dependent and could be lost if the seller leaves early." },
          { variant_id: "v2", title: "Full Cash Acquisition at 3.5× ARR", rank: 2, rationale: "Faster close, cleaner cap table, seller has full liquidity. Risk: seller may leave post-acquisition since there's no earn-out incentive to stay.", when_to_use: "When you need speed and the seller's continued involvement is less critical." },
        ],
        common_failure_modes: ["Regulatory relationships are personal — they leave with the founder if the earn-out isn't designed carefully", "Integration of separate tech stacks takes 12–18 months and diverts engineering from core roadmap", "Cultural mismatch between 6-person startup and 80-person company causes morale issues in the acquired team"],
        recommended_next_experiment: "Before signing LOI, conduct 3 reference calls with the state regulators the target has relationships with. Confirm the relationship is with the company, not the individual founder.",
      },
      simulations: [
        {
          variant_id: "v1",
          title: "Earn-Out Structure",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Offer $6M upfront + $2M earn-out tied to 3 state license renewals within 24 months", rationale: "Earn-out aligns seller incentive with the specific regulatory value you're acquiring." },
              { step_number: 2, action: "Include a 24-month retention package for the target's Head of Regulatory Affairs", rationale: "This person holds the regulatory relationships — their retention is more critical than the founder's." },
              { step_number: 3, action: "Maintain the acquired team as a separate business unit for 12 months with their own P&L", rationale: "Reduces culture clash and preserves the customer relationships during integration." },
            ],
            risks: ["Earn-out disputes if milestones are ambiguously defined", "Keeping separate business unit creates management overhead"],
            open_questions: ["Are the 3 state regulatory relationships with the company or with specific individuals?", "What is the target's customer churn rate — is their $2M ARR stable?"],
            grounding_citations: ["HBR — Why M&A deals fail and how to avoid it", "NVCA acquisition earn-out best practices"],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "How do you structure the earn-out to prevent disputes?", timestamp: daysAgo(72) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "The milestones must be binary and objectively measurable — not 'maintain the relationship' but 'state license renewed without regulatory condition.' No subjectivity. The trigger events should be documented in the purchase agreement with specific definitions. I'd also include an anti-interference clause: the buyer cannot take actions that prevent the earn-out from being achievable.", timestamp: daysAgo(72) + 2000 },
                { turn_id: 3, attempt_id: 1, speaker: "Critic", text: "What if the state regulatory renewal is delayed by bureaucratic process outside anyone's control?", timestamp: daysAgo(72) + 3000 },
                { turn_id: 4, attempt_id: 1, speaker: "Agent", text: "Build a force majeure carve-out specifically for regulatory delays caused by state agency processing times — common in RegTech acquisitions. The earn-out window extends by the number of days the agency was the blocking factor, with a 90-day maximum extension.", timestamp: daysAgo(72) + 4000 },
              ],
            },
          ],
        },
        {
          variant_id: "v2",
          title: "Full Cash Acquisition at 3.5× ARR",
          status: "completed",
          final_plan: {
            steps: [
              { step_number: 1, action: "Counter at $7M (3.5× ARR) all-cash, requiring founder 18-month employment contract", rationale: "Reduces cash outlay by $1M vs. asking price. Employment contract substitutes for earn-out in retaining founder." },
              { step_number: 2, action: "Close within 45 days to avoid regulatory relationship degradation during a long due diligence process", rationale: "Extended M&A processes cause key person attrition at small companies." },
            ],
            risks: ["Employment contract is not as strong as financial earn-out — founder may underperform after liquidity", "18-month contract extension may be non-negotiable for founder who wants full exit"],
            open_questions: ["Is the founder willing to stay 18 months as an employee post-acquisition?"],
            grounding_citations: [],
          },
          attempts: [
            {
              attempt_id: 1,
              passed: true,
              carry_forward: null,
              turns: [
                { turn_id: 1, attempt_id: 1, speaker: "Facilitator", text: "Why might a founder prefer all-cash over an earn-out?", timestamp: daysAgo(72) + 1000 },
                { turn_id: 2, attempt_id: 1, speaker: "Agent", text: "Certainty and liquidity. Earn-outs are frequently disputed — 30% of earn-outs result in litigation. Founders know this. All-cash removes the risk that the acquirer will manage the business in ways that prevent the earn-out from triggering. For a founder with family obligations or other investment plans, guaranteed liquidity is worth a 25% valuation discount.", timestamp: daysAgo(72) + 2000 },
              ],
            },
          ],
        },
      ],
    },
  },
];
