"""
CLI entry point for the qualitative simulation pipeline.

Usage:
  python qualitative_main.py --seed "Your situation description here"
  python qualitative_main.py --file path/to/seed.txt
  QUAL_USE_DEV_FIXTURE=1 python qualitative_main.py   # DEV ONLY: anonymous fixture

Environment (set in backend/.env):
  ANTHROPIC_API_KEY   — required
  ANTHROPIC_MODEL     — optional, defaults to claude-haiku-4-5
  QUAL_USE_DEV_FIXTURE — set to 1 to use a generic anonymous dev seed (DEV ONLY)
"""

import argparse
import json
import os
import sys

_BACKEND = os.path.dirname(os.path.abspath(__file__))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from dotenv import load_dotenv

load_dotenv()

# DEV ONLY fixture — a minimal generic anonymous seed for pipeline testing.
# Never used in production. Only active when QUAL_USE_DEV_FIXTURE=1.
_DEV_FIXTURE_SEED = (
    "Party A needs to get approval from Party B to move forward with a proposed initiative. "
    "Party B has concerns about feasibility and timeline. "
    "Party A believes the initiative is valuable and well-scoped. "
    "The goal is for Party A to receive a clear approval or a clear list of requirements to address."
)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the qualitative simulation pipeline.")
    parser.add_argument("--seed", type=str, help="Free-text seed describing the scenario.")
    parser.add_argument("--file", type=str, help="Path to a text file containing the seed.")
    parser.add_argument("--hints", type=str, help="JSON string of structured hints (optional).")
    args = parser.parse_args()

    # Determine seed source
    use_fixture = os.environ.get("QUAL_USE_DEV_FIXTURE", "0") == "1"

    if use_fixture:
        print("[DEV ONLY] Using anonymous dev fixture seed.")
        raw_text = _DEV_FIXTURE_SEED
        structured_hints = None
    elif args.file:
        with open(args.file) as fh:
            raw_text = fh.read().strip()
        structured_hints = json.loads(args.hints) if args.hints else None
    elif args.seed:
        raw_text = args.seed
        structured_hints = json.loads(args.hints) if args.hints else None
    else:
        print("Error: provide --seed, --file, or set QUAL_USE_DEV_FIXTURE=1", file=sys.stderr)
        sys.exit(1)

    from qualitative.attempt_orchestrator import run as orchestrate_run
    from qualitative.schemas import ScenarioInput

    scenario_input = ScenarioInput(raw_text=raw_text, structured_hints=structured_hints)
    event_queue: list = []

    print("=" * 60)
    print("  QUALITATIVE SIMULATION")
    print("=" * 60)

    result = orchestrate_run(
        scenario_input=scenario_input,
        event_queue=event_queue,
    )

    # Print events
    for event in event_queue:
        kind = event.event
        if kind == "turn":
            print(f"\n[Turn {event.turn_id} | Attempt {event.attempt_id}]  {event.speaker}:")
            print(f"  {event.text}")
        elif kind == "stage":
            print(f"\n>>> {event.stage.upper()}: {event.message}")
        elif kind == "monitor":
            status = "REACHED" if event.reached else "not yet"
            print(f"\n[Monitor] Goal {status} (confidence={event.confidence:.2f}): {event.reason}")
        elif kind == "attempt_failed":
            print(f"\n[!] Attempt {event.attempt_id} failed: {event.what_failed}")
        elif kind == "synthesis":
            print(f"\n>>> SYNTHESIS: {event.message}")
        elif kind == "complete":
            print(f"\n>>> COMPLETE (run_id={event.run_id})")

    # Print final plan
    print("\n" + "=" * 60)
    if result.final_plan:
        print("  FINAL PLAN")
        print("=" * 60)
        for step in result.final_plan.steps:
            print(f"\n  Step {step.step_number}: {step.action}")
            print(f"    Why: {step.rationale}")
        if result.final_plan.risks:
            print("\n  Risks:")
            for r in result.final_plan.risks:
                print(f"    - {r}")
        if result.final_plan.open_questions:
            print("\n  Open questions:")
            for q in result.final_plan.open_questions:
                print(f"    - {q}")
    else:
        print("  No successful plan reached after all attempts.")
    print("=" * 60)


if __name__ == "__main__":
    main()
