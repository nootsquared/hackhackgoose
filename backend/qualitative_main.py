"""
CLI entry point for the qualitative simulation pipeline.

Usage:
  python qualitative_main.py --seed "Your situation description here"
  python qualitative_main.py --file path/to/seed.txt
  QUAL_USE_DEV_FIXTURE=1 python qualitative_main.py   # DEV ONLY: anonymous fixture

Environment (set in backend/.env):
  ANTHROPIC_API_KEY    — required
  ANTHROPIC_MODEL      — optional, defaults to claude-haiku-4-5
  QUAL_USE_DEV_FIXTURE — set to 1 to use a generic anonymous dev seed (DEV ONLY)
"""

import argparse
import json
import os
import sys
import threading
import time

_BACKEND = os.path.dirname(os.path.abspath(__file__))
if _BACKEND not in sys.path:
    sys.path.insert(0, _BACKEND)

from dotenv import load_dotenv

load_dotenv()

_DEV_FIXTURE_SEED = (
    "Party A needs to get approval from Party B to move forward with a proposed initiative. "
    "Party B has concerns about feasibility and timeline. "
    "Party A believes the initiative is valuable and well-scoped. "
    "The goal is for Party A to receive a clear approval or a clear list of requirements to address."
)

_SEP = "=" * 60
_LINE = "-" * 60


def _print_event(event) -> None:
    """Print a single event immediately to stdout."""
    kind = event.event
    vid = getattr(event, "variant_id", None)
    prefix = f"[{vid}] " if vid else ""

    if kind == "turn":
        print(f"  {prefix}{event.speaker}: {event.text}", flush=True)
    elif kind == "stage":
        if event.stage == "variant_start":
            print(f"\n{_SEP}", flush=True)
            print(f"  VARIANT: {event.message}", flush=True)
            print(_SEP, flush=True)
        elif event.stage == "variant_complete":
            print(f"\n  -- {event.message}", flush=True)
        elif event.stage in ("compile", "variants_ready", "comparative_synthesis"):
            print(f"\n>>> {event.message}", flush=True)
        elif event.stage == "dialogue_start":
            print(f"\n  {prefix}{event.message}", flush=True)
        elif event.stage not in ("monitor",):
            print(f"  [{event.stage}] {prefix}{event.message}", flush=True)
    elif kind == "monitor":
        status = "REACHED" if event.reached else "not yet"
        print(f"  [goal {status} | conf={event.confidence:.2f}] {event.reason}", flush=True)
    elif kind == "attempt_failed":
        print(f"\n  [!] {prefix}Attempt {event.attempt_id} failed: {event.what_failed}", flush=True)
    elif kind == "synthesis":
        print(f"\n  >>> {prefix}{event.message}", flush=True)
    elif kind == "complete":
        print(f"\n>>> RUN COMPLETE (run_id={event.run_id})", flush=True)


def _print_variant_results(result) -> None:
    print(f"\n{_SEP}", flush=True)
    print("  SIMULATION RESULTS", flush=True)
    print(_SEP, flush=True)

    for sim in result.simulations:
        status_tag = "SUCCESS" if sim.status == "completed" else "FAILED"
        print(f"\n  [{status_tag}] {sim.title} ({sim.variant_id})", flush=True)
        if sim.final_plan:
            for step in sim.final_plan.steps:
                print(f"    {step.step_number}. {step.action}", flush=True)
                print(f"       Why: {step.rationale}", flush=True)
            if sim.final_plan.risks:
                print("    Risks:", flush=True)
                for r in sim.final_plan.risks:
                    print(f"      - {r}", flush=True)
        else:
            final = sim.attempts[-1] if sim.attempts else None
            if final and final.carry_forward:
                print(f"    What failed: {final.carry_forward.what_failed}", flush=True)


def _print_comparative_summary(result) -> None:
    cs = result.comparative_summary
    if not cs:
        return

    print(f"\n{_SEP}", flush=True)
    print("  COMPARATIVE RANKING", flush=True)
    print(_SEP, flush=True)
    for ra in cs.ranked_approaches:
        print(f"\n  #{ra.rank} {ra.title}", flush=True)
        print(f"    {ra.rationale}", flush=True)
        print(f"    When to use: {ra.when_to_use}", flush=True)

    if cs.common_failure_modes:
        print("\n  Common failure modes across all variants:", flush=True)
        for fm in cs.common_failure_modes:
            print(f"    - {fm}", flush=True)

    print(f"\n  Recommended next step: {cs.recommended_next_experiment}", flush=True)
    print(_SEP, flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the qualitative simulation pipeline.")
    parser.add_argument("--seed", type=str, help="Free-text seed describing the scenario.")
    parser.add_argument("--file", type=str, help="Path to a text file containing the seed.")
    parser.add_argument("--hints", type=str, help="JSON string of structured hints (optional).")
    args = parser.parse_args()

    use_fixture = os.environ.get("QUAL_USE_DEV_FIXTURE", "0") == "1"

    if use_fixture:
        print("[DEV ONLY] Using anonymous dev fixture seed.", flush=True)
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
    result_holder: dict = {"result": None, "done": False, "error": None}

    print(_SEP, flush=True)
    print("  QUALITATIVE MULTI-VARIANT SIMULATION", flush=True)
    print(_SEP, flush=True)

    # Run the orchestrator in a background thread so the main thread
    # can print events as they arrive instead of waiting for everything to finish.
    def worker():
        try:
            result_holder["result"] = orchestrate_run(
                scenario_input=scenario_input,
                event_queue=event_queue,
            )
        except Exception as exc:
            result_holder["error"] = exc
        finally:
            result_holder["done"] = True

    thread = threading.Thread(target=worker, daemon=True)
    thread.start()

    # Stream events to stdout as they land in the queue
    printed = 0
    while not result_holder["done"] or printed < len(event_queue):
        while printed < len(event_queue):
            _print_event(event_queue[printed])
            printed += 1
        time.sleep(0.05)

    if result_holder["error"]:
        print(f"\n[ERROR] {result_holder['error']}", file=sys.stderr, flush=True)
        sys.exit(1)

    result = result_holder["result"]
    _print_variant_results(result)
    _print_comparative_summary(result)


if __name__ == "__main__":
    main()
