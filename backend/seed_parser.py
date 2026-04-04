import json
import os
import anthropic
from dotenv import load_dotenv
from schemas import InitialConditions

load_dotenv()

SYSTEM_PROMPT = """You are a data extraction assistant. You will receive a natural-language description
of a local business market (a "seed"). Your job is to extract all quantitative and qualitative facts
from the seed and return ONLY valid JSON that matches the following schema — no prose, no markdown,
no code fences, no explanation.

Schema fields:
- our_starting_rating: float — our current star rating
- our_starting_reviews: int — number of reviews we currently have
- our_starting_rank: int — our estimated rank among competitors (1 = best)
- competitor_count: int — total number of competitors in the market
- top_competitor_rating: float — highest competitor star rating
- top_competitor_reviews: int — review count of the top competitor
- avg_competitor_rating: float — average star rating across all competitors
- market_size_descriptor: str — brief phrase describing market size (e.g. "large urban market")
- starting_budget: float — our starting budget in dollars
- location_descriptor: str — brief description of our location
- top_competitor_name: str — name of the top competitor if mentioned
- second_competitor_name: str — name of the second competitor if mentioned
- second_competitor_rating: float — rating of the second competitor if mentioned
- second_competitor_reviews: int — review count of the second competitor if mentioned
- avg_competitor_reviews: int — estimated average reviews per competitor
- foot_traffic_descriptor: str — description of local foot traffic
- demographic_descriptor: str — description of local customer demographic
- price_level: float — estimated price level 1.0–4.0 (1=cheap, 4=luxury); infer from context
- estimated_weekly_visitors: int — reasonable estimate of weekly foot-traffic visitors past our location
- notes: str — any other relevant observations from the seed

Infer reasonable values for anything not explicitly stated. Return ONLY the JSON object."""


def parse_seed(seed: str) -> InitialConditions:
    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    message = client.messages.create(
        model="claude-sonnet-4-5",
        max_tokens=1024,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": f"SEED:\n{seed}"}],
    )

    raw = message.content[0].text.strip()

    # Strip markdown fences if present
    if raw.startswith("```"):
        lines = raw.split("\n")
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        raw = "\n".join(lines).strip()

    # Find JSON object boundaries
    start = raw.find("{")
    end = raw.rfind("}") + 1
    if start == -1 or end == 0:
        raise ValueError(f"No JSON object found in response: {raw[:200]}")
    raw = raw[start:end]

    data = json.loads(raw)
    conditions = InitialConditions(**data)

    print("=== Extracted InitialConditions ===")
    for field, value in conditions.model_dump().items():
        if value is not None:
            print(f"  {field}: {value}")
    print("===================================")

    return conditions


if __name__ == "__main__":
    from input import SEED

    result = parse_seed(SEED)
    print("\nParsed InitialConditions object:")
    print(result.model_dump_json(indent=2))