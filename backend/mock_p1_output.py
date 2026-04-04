"""
Mock output from Person 1 (orchestrator.py + branch_planner.py).
Use this file to develop and test Person 2 code independently.

Usage:
    from mock_p1_output import MOCK_INITIAL_CONDITIONS, MOCK_WORLD_CONFIG, MOCK_BRANCH_PLAN_A
"""

from schemas import Action, ActionDef, BranchPlan, InitialConditions, WorldConfig

# --- seed_parser.py output (shared infrastructure, included for convenience) ---

MOCK_INITIAL_CONDITIONS = InitialConditions(
    our_starting_rating=3.2,
    our_starting_reviews=4,
    our_starting_rank=78,
    competitor_count=80,
    top_competitor_rating=4.7,
    top_competitor_reviews=620,
    avg_competitor_rating=3.8,
    market_size_descriptor="large urban market",
    starting_budget=15000.0,
    location_descriptor="East Austin high foot-traffic area",
    top_competitor_name="Easy Tiger",
    second_competitor_name="Batch Craft Beer & Kolaches",
    second_competitor_rating=4.5,
    second_competitor_reviews=480,
    avg_competitor_reviews=120,
    foot_traffic_descriptor="high on weekends, moderate on weekdays",
    demographic_descriptor="younger, tech-adjacent, social-media-responsive",
    price_level=2.0,
    estimated_weekly_visitors=1200,
    notes="Neighborhood responds well to events, unique menu items, and social media presence.",
)


# --- orchestrator.py output ---

MOCK_WORLD_CONFIG = WorldConfig(
    tick_unit="week",
    max_ticks=26,
    num_agents=80,
    agent_types=[
        "local_regular",
        "tourist",
        "food_blogger",
        "deal_seeker",
        "neighborhood_newcomer",
    ],
    action_vocab=[
        ActionDef(
            type="marketing_push",
            description="Run targeted paid or organic social media ads to drive foot traffic and review volume.",
            param_schema={
                "budget": {"type": "float", "description": "Dollars spent on this push"},
                "channel": {"type": "str", "description": "Platform: instagram | tiktok | google | flyers"},
                "duration_weeks": {"type": "int", "description": "How many weeks the campaign runs"},
            },
        ),
        ActionDef(
            type="menu_change",
            description="Introduce new or seasonal menu items to improve perceived quality and uniqueness.",
            param_schema={
                "items_added": {"type": "int", "description": "Number of new items added"},
                "quality_boost": {"type": "float", "description": "Fractional boost to rating target (e.g. 0.1 = +0.1 stars potential)"},
            },
        ),
        ActionDef(
            type="loyalty_program",
            description="Launch a stamp-card or points program to increase repeat visit frequency.",
            param_schema={
                "discount_pct": {"type": "float", "description": "Reward discount as a fraction (e.g. 0.10 = 10% off)"},
                "threshold_visits": {"type": "int", "description": "Visits required to earn reward"},
            },
        ),
        ActionDef(
            type="event",
            description="Host an in-store or community event to drive foot traffic and social buzz.",
            param_schema={
                "attendance_estimate": {"type": "int", "description": "Expected headcount"},
                "pr_boost": {"type": "float", "description": "Fractional boost to visit rate that week (e.g. 0.2 = +20%)"},
            },
        ),
        ActionDef(
            type="staff_training",
            description="Invest in service quality training to reduce negative reviews and improve average rating.",
            param_schema={
                "quality_boost": {"type": "float", "description": "Persistent fractional boost to rating target"},
            },
        ),
        ActionDef(
            type="partnership",
            description="Co-market with a complementary local business to reach new customer segments.",
            param_schema={
                "partner_reach": {"type": "int", "description": "Estimated new customers exposed"},
                "duration_weeks": {"type": "int", "description": "Length of partnership campaign"},
            },
        ),
        ActionDef(
            type="pricing_shift",
            description="Adjust price level up or down to affect visit volume and perceived value.",
            param_schema={
                "delta": {"type": "float", "description": "Change in price_level (positive = higher, negative = lower)"},
            },
        ),
    ],
    success_criteria={
        "our_rating": ">= 4.7",
        "our_rank": "<= 1",
    },
    seed_summary=(
        "A newly opened East Austin bakery at 3.2 stars with only 4 reviews competes in a market "
        "of ~80 bakeries led by Easy Tiger at 4.7 stars and 620 reviews. "
        "The goal is to reach the #1 rated bakery in Austin within 26 weeks on a $15,000 budget."
    ),
)


# --- branch_planner.py output (Branch A — first attempt) ---

MOCK_BRANCH_PLAN_A = BranchPlan(
    branch_id="A",
    parent_branch_id=None,
    reasoning=(
        "Hypothesis: an aggressive early marketing push on Instagram combined with a standout "
        "menu addition in weeks 1–3 drives enough review velocity to compound the rating above "
        "4.3 by week 10. A mid-run loyalty program converts first-time visitors into regulars, "
        "and a second marketing push at week 18 closes the gap to 4.7 by week 26."
    ),
    action_schedule=[
        Action(week=1,  type="marketing_push",  params={"budget": 2000.0, "channel": "instagram", "duration_weeks": 3}),
        Action(week=2,  type="menu_change",      params={"items_added": 2, "quality_boost": 0.12}),
        Action(week=5,  type="event",            params={"attendance_estimate": 90, "pr_boost": 0.20}),
        Action(week=7,  type="staff_training",   params={"quality_boost": 0.08}),
        Action(week=9,  type="loyalty_program",  params={"discount_pct": 0.10, "threshold_visits": 5}),
        Action(week=14, type="partnership",      params={"partner_reach": 400, "duration_weeks": 3}),
        Action(week=18, type="marketing_push",   params={"budget": 1500.0, "channel": "tiktok", "duration_weeks": 2}),
        Action(week=22, type="event",            params={"attendance_estimate": 120, "pr_boost": 0.15}),
    ],
)


if __name__ == "__main__":
    print("=== MOCK_INITIAL_CONDITIONS ===")
    print(MOCK_INITIAL_CONDITIONS.model_dump_json(indent=2))

    print("\n=== MOCK_WORLD_CONFIG ===")
    print(MOCK_WORLD_CONFIG.model_dump_json(indent=2))

    print("\n=== MOCK_BRANCH_PLAN_A ===")
    print(MOCK_BRANCH_PLAN_A.model_dump_json(indent=2))
