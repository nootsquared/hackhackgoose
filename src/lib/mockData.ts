export interface Action {
  week: number;
  type: string;
  params: Record<string, unknown>;
}

export interface BranchPlan {
  branch_id: string;
  reasoning: string;
  action_schedule: Action[];
}

export interface TickSnapshot {
  branch_id: string;
  tick: number;
  our_rating: number;
  our_rank: number;
  review_count: number;
}

export interface EvalResult {
  branch_id: string;
  passed: boolean;
  score: number;
  bottleneck: string;
  what_worked: string[];
}

export interface RunResult {
  run_id: string;
  goal: string;
  passed: boolean;
  winning_branch_id: string | null;
  winning_strategy: string[];
  branches_run: number;
  all_evals: EvalResult[];
}

// ── Branch plans ──────────────────────────────────────────────────────────────

export const BRANCH_PLANS: Record<string, BranchPlan> = {
  A: {
    branch_id: "A",
    reasoning:
      "Aggressive early marketing to drive review volume through raw exposure.",
    action_schedule: [
      {
        week: 1,
        type: "marketing_push",
        params: { budget: 3000, channel: "instagram" },
      },
      { week: 5, type: "menu_change", params: { items_added: 4 } },
      {
        week: 10,
        type: "marketing_push",
        params: { budget: 2500, channel: "google_ads" },
      },
      {
        week: 15,
        type: "event",
        params: { type: "tasting_night", attendees: 60 },
      },
      {
        week: 20,
        type: "marketing_push",
        params: { budget: 1500, channel: "yelp_ads" },
      },
    ],
  },
  B: {
    branch_id: "B",
    reasoning:
      "Value pricing to increase visit frequency, then amplify with marketing.",
    action_schedule: [
      {
        week: 1,
        type: "pricing_shift",
        params: { direction: "down", pct: 12 },
      },
      {
        week: 4,
        type: "marketing_push",
        params: { budget: 2000, channel: "instagram" },
      },
      {
        week: 8,
        type: "event",
        params: { type: "popup_collab", attendees: 80 },
      },
      {
        week: 13,
        type: "marketing_push",
        params: { budget: 2500, channel: "google_ads" },
      },
      {
        week: 18,
        type: "loyalty_program",
        params: { reward: "stamp_card", threshold: 8 },
      },
    ],
  },
  C: {
    branch_id: "C",
    reasoning:
      "Loyalty-first compounding — build a returning base before marketing.",
    action_schedule: [
      {
        week: 1,
        type: "loyalty_program",
        params: { reward: "points_app", threshold: 5 },
      },
      {
        week: 4,
        type: "staff_training",
        params: { focus: "hospitality", hours: 16 },
      },
      {
        week: 8,
        type: "event",
        params: { type: "community_morning", attendees: 100 },
      },
      {
        week: 14,
        type: "marketing_push",
        params: { budget: 2500, channel: "google_ads" },
      },
      {
        week: 20,
        type: "event",
        params: { type: "anniversary", attendees: 150 },
      },
    ],
  },
  D: {
    branch_id: "D",
    reasoning:
      "Event + loyalty from day 1, staff training as quality anchor, marketing timed at loyalty inflection point.",
    action_schedule: [
      {
        week: 1,
        type: "event",
        params: { type: "grand_opening_redux", attendees: 120 },
      },
      {
        week: 2,
        type: "loyalty_program",
        params: { reward: "points_app", threshold: 5 },
      },
      {
        week: 4,
        type: "staff_training",
        params: { focus: "consistency", hours: 24 },
      },
      {
        week: 7,
        type: "marketing_push",
        params: { budget: 2000, channel: "instagram" },
      },
      {
        week: 10,
        type: "menu_change",
        params: { items_added: 4, premium: true },
      },
      {
        week: 13,
        type: "partnership",
        params: { partner: "local_coffee_roaster", reach: 2000 },
      },
      {
        week: 16,
        type: "marketing_push",
        params: { budget: 3000, channel: "google_ads" },
      },
      {
        week: 19,
        type: "event",
        params: { type: "seasonal_popup", attendees: 180 },
      },
      { week: 21, type: "hours_change", params: { change: "extend_morning" } },
      {
        week: 23,
        type: "marketing_push",
        params: { budget: 2500, channel: "yelp_ads" },
      },
    ],
  },
};

// ── Snapshots ─────────────────────────────────────────────────────────────────

function makeSnapshots(
  id: string,
  finalRating: number,
  seed: number,
): TickSnapshot[] {
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
  const snaps: TickSnapshot[] = [];
  let rating = 3.2;
  let reviews = 4;
  for (let t = 1; t <= 24; t++) {
    const target = 3.2 + (finalRating - 3.2) * Math.pow(t / 24, 0.7);
    rating = Math.min(
      5,
      Math.round(
        (rating + (target - rating) * 0.35 + (rand() - 0.5) * 0.02) * 100,
      ) / 100,
    );
    reviews += Math.round(40 + rand() * 30);
    snaps.push({
      branch_id: id,
      tick: t,
      our_rating: rating,
      our_rank: rating >= 4.7 ? 1 : rating >= 4.4 ? 2 : 3,
      review_count: reviews,
    });
  }
  return snaps;
}

export const SNAPSHOTS: Record<string, TickSnapshot[]> = {
  A: makeSnapshots("A", 3.82, 1001),
  B: makeSnapshots("B", 4.18, 2002),
  C: makeSnapshots("C", 4.47, 3003),
  D: makeSnapshots("D", 4.81, 4004),
};

// ── Evals ─────────────────────────────────────────────────────────────────────

export const EVALS: Record<string, EvalResult> = {
  A: {
    branch_id: "A",
    passed: false,
    score: 0.41,
    bottleneck:
      "Marketing spend drove traffic but review conversion too low. Rating stalled at 3.6.",
    what_worked: [
      "Instagram CTR was highest of any channel",
      "Menu change in week 5 nudged rating +0.08",
    ],
  },
  B: {
    branch_id: "B",
    passed: false,
    score: 0.58,
    bottleneck:
      "Competitor countered pricing shift with promotion, neutralizing volume advantage.",
    what_worked: [
      "Week 8 popup event drove highest single-week review count",
      "Price reduction increased visit frequency ~22%",
    ],
  },
  C: {
    branch_id: "C",
    passed: false,
    score: 0.71,
    bottleneck:
      "Loyalty compounding too slow — rewards required 8 visits before review incentive activated.",
    what_worked: [
      "Staff training produced a persistent +0.12★ quality floor",
      "Week 20 event was highest single-week revenue driver",
    ],
  },
  D: {
    branch_id: "D",
    passed: true,
    score: 0.94,
    bottleneck: "None — all criteria met by week 22.",
    what_worked: [
      "Week 1 event seeded 47 reviews immediately",
      "Loyalty + staff training created self-reinforcing quality loop",
      "Week 16 marketing hit peak loyalty base — 3×  conversion vs Branch A",
    ],
  },
};

// ── RunResult ─────────────────────────────────────────────────────────────────

export const MOCK_RUN_RESULT: RunResult = {
  run_id: "run_7f3a2b",
  goal: "Become the #1 rated bakery in Austin within 6 months",
  passed: true,
  winning_branch_id: "D",
  winning_strategy: [
    "Wk 01 — Grand opening event (120 attendees) to seed review base",
    "Wk 02 — Launch points loyalty program (threshold: 5 visits)",
    "Wk 04 — Staff training: consistency & hospitality (24 hrs)",
    "Wk 07 — Instagram marketing push ($2,000)",
    "Wk 10 — Menu refresh: 4 premium items",
    "Wk 13 — Partnership with local coffee roaster (~2,000 reach)",
    "Wk 16 — Google Ads push ($3,000) at loyalty inflection point",
    "Wk 19 — Seasonal pop-up event (180 attendees)",
    "Wk 21 — Extend morning hours",
    "Wk 23 — Final Yelp Ads push ($2,500)",
    "Result: 4.81★ · Rank #1 · 412 reviews",
  ],
  branches_run: 4,
  all_evals: [EVALS.A, EVALS.B, EVALS.C, EVALS.D],
};

// ── Status feed ───────────────────────────────────────────────────────────────

export const MOCK_STATUS_FEED: string[] = [
  "Parsing seed data...",
  "  → rating: 3.2★  reviews: 4  budget: $15,000  competitors: 80",
  "Building world config...",
  "  → tick_unit: week  max_ticks: 24  success: rating ≥ 4.7, rank ≤ 1",
  "Planning branch A — aggressive marketing hypothesis",
  "Running branch A (24 ticks)...",
  "  ✗ Branch A failed — score 0.41 — bottleneck: low review conversion",
  "Planning branch B — value pricing hypothesis",
  "Running branch B (24 ticks)...",
  "  ✗ Branch B failed — score 0.58 — bottleneck: competitor counter-campaign",
  "Planning branch C — loyalty compounding hypothesis",
  "Running branch C (24 ticks)...",
  "  ✗ Branch C failed — score 0.71 — bottleneck: loyalty too slow to compound",
  "Planning branch D — event + loyalty + timed marketing push",
  "Running branch D (24 ticks)...",
  "  ✓ Branch D passed — score 0.94 — 4.81★ · Rank #1 · 412 reviews",
  "Strategy locked.",
];
