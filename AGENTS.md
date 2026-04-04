# AGENTS.md — Simulation Hackathon Build Guide

> 3 people. No UI. No duck mode.
> Only two files are hardcoded: `input.py` (goal + seed text). Everything else is derived.
> **Everyone does INITIAL RUN together first, then split.**

---

## THE ONLY HARDCODED FILES

```
input.py       — GOAL string and SEED string. That is all.
```

Every other value in the system — starting conditions, agent counts, action types, 
success criteria, tick count, initial ratings — is derived by the LLM reading the 
SEED and outputting structured data. Nothing else is hardcoded anywhere.

---

## WHAT WE ARE BUILDING

A system that:
1. Reads GOAL + SEED from `input.py`
2. LLM reads SEED and extracts structured initial conditions → `InitialConditions`
3. LLM reads GOAL + SEED and defines the simulation world → `WorldConfig`
4. LLM plans a branch strategy → `BranchPlan`
5. Simulation runs using WorldConfig + InitialConditions + BranchPlan — pure math
6. LLM evaluates the result → `EvalResult`
7. If failed — mutates plan and retries from step 4
8. When passed — prints winning strategy to terminal

---

## SYSTEM FLOW

```
input.py  (GOAL string + SEED string — only hardcoded values)
    ↓
[INIT] seed_parser.py      LLM call → InitialConditions  (parsed from SEED)
    ↓
[P1] orchestrator.py       LLM call #1 → WorldConfig     (uses GOAL + SEED)
    ↓
[P1] branch_planner.py     LLM call #2 → BranchPlan      ←──────────────┐
    ↓                                                                      │
[P2] simulation/runner.py  pure math → list[TickSnapshot]                 │
         uses WorldConfig + InitialConditions + BranchPlan                │
    ↓                                                                      │
[P2] evaluator.py          LLM call #3 → EvalResult                      │
    ↓                                                                      │
[P3] main.py               pass? → print result                           │
                            fail? → mutate + replan ──────────────────────┘
    ↓
SQLite (db.py) written throughout
```

---

## FILE OWNERSHIP

```
input.py                      INITIAL RUN — only hardcoded file
seed_parser.py                INITIAL RUN — parses SEED into InitialConditions
schemas.py                    INITIAL RUN — never edited after
db.py                         INITIAL RUN — never edited after
requirements.txt              INITIAL RUN — never edited after

orchestrator.py               PERSON 1
branch_planner.py             PERSON 1
prompts/orchestrator.txt      PERSON 1
prompts/branch_planner.txt    PERSON 1

simulation/config_builder.py  PERSON 2
simulation/substeps.py        PERSON 2
simulation/runner.py          PERSON 2
evaluator.py                  PERSON 2
prompts/evaluator.txt         PERSON 2

main.py                       PERSON 3
```

---

## GIT BRANCHES

```
main        shared infrastructure only
llm-brain   Person 1
sim-engine  Person 2
loop        Person 3
```

Merge order: P2 → P1 → P3

---

## DATA SCHEMAS (schemas.py)

Tell Claude to generate `schemas.py` with these Pydantic models:

- **InitialConditions** — all values extracted from SEED by LLM. Includes: `our_starting_rating: float`, `our_starting_reviews: int`, `our_starting_rank: int`, `competitor_count: int`, `top_competitor_rating: float`, `top_competitor_reviews: int`, `avg_competitor_rating: float`, `market_size_descriptor: str`, `starting_budget: float`, `location_descriptor: str`, `any additional fields the LLM finds relevant in the seed`
- **ActionDef** — `type: str`, `description: str`, `param_schema: dict`
- **WorldConfig** — `tick_unit: str`, `max_ticks: int`, `num_agents: int`, `agent_types: list[str]`, `action_vocab: list[ActionDef]`, `success_criteria: dict`, `seed_summary: str`
- **Action** — `week: int`, `type: str`, `params: dict`
- **BranchPlan** — `branch_id: str`, `parent_branch_id: Optional[str]`, `reasoning: str`, `action_schedule: list[Action]`
- **TickSnapshot** — `branch_id: str`, `tick: int`, `our_rating: float`, `our_rank: int`, `review_count: int`, `revenue: float`, `action_fired: Optional[str]`, `competitor_top_rating: float`, `agent_visits_this_tick: int`
- **EvalResult** — `branch_id: str`, `passed: bool`, `score: float`, `bottleneck: str`, `what_worked: list[str]`, `suggested_mutations: dict`, `next_branch_hint: str`
- **RunResult** — `run_id: str`, `goal: str`, `passed: bool`, `winning_branch_id: Optional[str]`, `winning_strategy: list[str]`, `branches_run: int`, `all_evals: list[EvalResult]`

Rule: no file imports from another person's file. Everyone imports only from `schemas.py`.

---

## DATABASE SCHEMA (db.py)

Tell Claude to generate `db.py` with SQLite helpers:

- `init_db()` — creates tables: `branches` (branch_id, run_id, parent_branch_id, reasoning, action_schedule, status, score, eval_json) and `snapshots` (id, branch_id, tick, state_json)
- `save_branch(run_id, plan: BranchPlan)`
- `save_snapshot(snap: TickSnapshot)`
- `save_eval(result: EvalResult)` — updates branch row with score + eval JSON
- `get_all_evals(run_id) -> list[dict]`
- `get_snapshots(branch_id) -> list[dict]`

---

---

# INITIAL RUN

> Paste this into Claude. It will generate everything.

**Prompt to give Claude:**

> "We are setting up shared infrastructure for a hackathon simulation project. Generate the following files exactly as described. Do not write any hardcoded numeric values anywhere except inside input.py.
>
> **1. backend/input.py**
> Two variables only:
> - GOAL: a string — 'Become the #1 rated bakery in Austin within 6 months'
> - SEED: a multiline string describing the market in natural language — roughly 80 bakeries in Austin, top competitor at 4.7 stars with ~620 reviews, average bakery at 3.8 stars, our bakery newly opened with 3.2 stars and 4 reviews, located in East Austin high foot-traffic area, $15,000 starting budget, main competitors are Easy Tiger and Batch Craft Beer
> These are the ONLY hardcoded values in the entire system.
>
> **2. backend/schemas.py**
> Pydantic models as described in AGENTS.md: InitialConditions, ActionDef, WorldConfig, Action, BranchPlan, TickSnapshot, EvalResult, RunResult. InitialConditions must be flexible enough to capture whatever the LLM extracts from any seed — use Optional fields with defaults where appropriate.
>
> **3. backend/seed_parser.py**
> A function `parse_seed(seed: str) -> InitialConditions` that:
> - Sends the SEED string to claude-sonnet-4-5 with a system prompt instructing it to extract all quantitative and qualitative facts from the seed and return ONLY valid JSON matching the InitialConditions schema
> - The system prompt must tell the LLM: extract every numeric fact (ratings, review counts, budgets, competitor counts), infer reasonable values for anything not explicitly stated, return no prose
> - Parses the JSON response into InitialConditions
> - Prints extracted values to terminal
> - Has a __main__ block that imports SEED from input.py and prints the result
>
> **4. backend/db.py**
> SQLite helpers as described in AGENTS.md.
>
> **5. backend/requirements.txt**
> Contains: anthropic, pydantic, python-dotenv, torch, requests
>
> **6. Folder structure commands**
> Show the mkdir and touch commands to create all needed folders and empty files.
>
> **7. Verification script**
> A one-liner I can run to confirm setup works."

After generating:
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python -c "from schemas import WorldConfig; from db import init_db; init_db(); print('OK')"
python seed_parser.py   # should print extracted InitialConditions
```

Commit and split:
```bash
git add backend/
git commit -m "initial run: shared infrastructure"
git push
```

---

---

# PERSON 1 — LLM Brain

**Owns:** `orchestrator.py`, `branch_planner.py`, `prompts/orchestrator.txt`, `prompts/branch_planner.txt`

**Receives:** GOAL and SEED from input.py, InitialConditions from seed_parser.py

**Never touches:** anything in `simulation/`, `evaluator.py`, `main.py`, `db.py`

**Test independently:**
```bash
python orchestrator.py    # prints valid WorldConfig JSON
python branch_planner.py  # prints valid BranchPlan JSON
```

---

**Prompt to give Claude:**

> "I am Person 1 on a hackathon team building an agent simulation system. Generate my files as described. Use claude-sonnet-4-5. Load API key with python-dotenv. Import only from schemas.py. Do not hardcode any numeric values — all world parameters must come from the LLM reading the goal and seed.
>
> **prompts/orchestrator.txt** — system prompt instructing LLM to:
> - Read a goal string and seed string
> - Return ONLY valid JSON matching WorldConfig schema — no prose, no markdown, no code fences
> - Derive all values from the goal and seed: tick_unit and max_ticks from the timeframe in the goal, num_agents from the market size in the seed, action_vocab of 5-7 relevant types with descriptions and param_schema, success_criteria thresholds derived from what the goal requires relative to the seed's competitor landscape, seed_summary as a 2-sentence compression
> - Valid action types to choose from: marketing_push, menu_change, pricing_shift, loyalty_program, event, staff_training, partnership, hours_change
>
> **orchestrator.py** — function `build_world_config(goal: str, seed: str) -> WorldConfig`:
> - Loads prompt from file
> - Sends goal + seed to LLM
> - Parses JSON → WorldConfig
> - Prints summary to terminal
> - __main__ block imports GOAL, SEED from input.py and prints result
>
> **prompts/branch_planner.txt** — system prompt instructing LLM to:
> - Receive WorldConfig + InitialConditions + list of prior EvalResults + branch_id
> - Return ONLY valid JSON matching BranchPlan schema
> - First branch: best initial guess based on goal, seed, and starting conditions
> - Subsequent branches: study every prior bottleneck and what_worked — test a meaningfully different hypothesis, do not repeat prior plans
> - Spread actions across the timeline based on max_ticks — no piling into early weeks
> - reasoning must name the specific hypothesis being tested
>
> **branch_planner.py** — function `plan_branch(world_config: WorldConfig, initial_conditions: InitialConditions, branch_id: str, prior_evals: list[EvalResult]) -> BranchPlan`:
> - Loads prompt from file
> - Sends all inputs as JSON to LLM
> - Parses JSON → BranchPlan
> - Prints reasoning and action schedule to terminal
> - __main__ block calls seed_parser and orchestrator then plans branch A"

---

---

# PERSON 2 — Sim Engine + Evaluator

**Owns:** `simulation/config_builder.py`, `simulation/substeps.py`, `simulation/runner.py`, `evaluator.py`, `prompts/evaluator.txt`

**Receives:** WorldConfig, InitialConditions, BranchPlan — all valid, no need to validate

**Never touches:** `orchestrator.py`, `branch_planner.py`, `main.py`

**Test independently:**
```bash
python simulation/runner.py   # prints tick-by-tick output using hardcoded schema inputs
python evaluator.py           # prints valid EvalResult
```

Note: the __main__ blocks in runner.py and evaluator.py may use hardcoded schema objects for testing purposes only — but all values inside those objects must still come from realistic parsed values, not magic numbers.

---

**Prompt to give Claude:**

> "I am Person 2 on a hackathon team building an agent simulation system. Generate my files as described. No LLM calls inside simulation files. Import only from schemas.py. Do not hardcode any numeric values in simulation logic — all starting values must come from InitialConditions, all world parameters from WorldConfig.
>
> **simulation/config_builder.py** — function `build_sim_config(world_config: WorldConfig, initial_conditions: InitialConditions, plan: BranchPlan) -> dict`:
> - Builds action_schedule as dict[int, Action] keyed by week
> - Pulls all starting state values from InitialConditions fields (our_starting_rating, our_starting_reviews, top_competitor_rating, starting_budget, etc.)
> - Pulls simulation parameters from WorldConfig (num_agents, max_ticks)
> - Returns a plain dict with everything the runner needs — no Pydantic objects beyond this point
>
> **simulation/substeps.py** — function `run_tick(state: dict, tick: int, action_schedule: dict, branch_id: str) -> TickSnapshot`:
> - Applies the scheduled action for this tick if one exists — each action type modifies relevant state variables (boosts, loyalty, rating nudges, etc.)
> - All effect magnitudes must be derived from the action's params dict — nothing hardcoded
> - Decays temporary boosts each tick
> - Calculates visits as a function of state variables with randomness
> - Calculates new reviews as a fraction of visits with randomness
> - Drifts our_rating toward a target computed from current state using exponential moving average
> - Calculates revenue from visits and price level
> - Determines our_rank by comparing our_rating to competitor_top_rating from state
> - Returns a TickSnapshot
>
> **simulation/runner.py** — function `run_simulation(world_config: WorldConfig, initial_conditions: InitialConditions, plan: BranchPlan) -> list[TickSnapshot]`:
> - Calls build_sim_config to get config dict
> - Initializes state dict entirely from config — no hardcoded values
> - Loops tick 1 to max_ticks calling run_tick each iteration
> - Saves each snapshot via save_snapshot from db.py
> - Prints tick-by-tick metrics to terminal
> - Returns full list of TickSnapshots
> - __main__ block: construct a realistic WorldConfig and InitialConditions by calling seed_parser and orchestrator, then run
>
> **prompts/evaluator.txt** — system prompt instructing LLM to:
> - Receive goal, success_criteria, branch_plan, final_snapshot, and summary of key ticks
> - Return ONLY valid JSON matching EvalResult schema
> - passed = true only if all success_criteria conditions are satisfied by final_snapshot values
> - bottleneck must identify the specific mechanism and tick range that caused failure
> - suggested_mutations maps action types to concrete param changes
>
> **evaluator.py** — function `evaluate_branch(goal: str, world_config: WorldConfig, plan: BranchPlan, snapshots: list[TickSnapshot]) -> EvalResult`:
> - Summarizes snapshots at evenly spaced ticks to keep tokens low
> - Sends to LLM using claude-sonnet-4-5
> - Parses JSON → EvalResult
> - Prints score + bottleneck to terminal
> - __main__ block runs a full simulation then evaluates it"

---

---

# PERSON 3 — The Loop

**Owns:** `main.py`

**Receives:** valid outputs from all other functions — assumes correctness

**Can develop immediately** using stub functions. Stub each imported function to return a hardcoded valid schema object. Swap for real imports when P1 and P2 merge.

**Test independently:**
```bash
python main.py
```

---

**Prompt to give Claude:**

> "I am Person 3 on a hackathon team building an agent simulation system. Generate main.py as described. Import GOAL and SEED from input.py. Import all functions from the other modules. Do not hardcode any values.
>
> **main.py** must contain:
>
> A `run()` function that:
> - Calls init_db()
> - Generates a short random run_id
> - Calls parse_seed(SEED) → InitialConditions
> - Calls build_world_config(GOAL, SEED) → WorldConfig
> - Loops up to 6 branches (IDs: A through F):
>   - Calls plan_branch(world_config, initial_conditions, branch_id, prior_evals) → BranchPlan
>   - Calls save_branch(run_id, plan)
>   - Calls run_simulation(world_config, initial_conditions, plan) → list[TickSnapshot]
>   - Each snapshot is already saved inside runner.py — do not double-save
>   - Does a local pass check by evaluating success_criteria strings against final snapshot values
>   - Calls evaluate_branch(GOAL, world_config, plan, snapshots) → EvalResult
>   - Calls save_eval(result)
>   - If passed: record winner and break
>   - If failed: print bottleneck and next_branch_hint, continue
> - After loop: print winning strategy if found, otherwise print best branch by score
> - Returns RunResult
>
> Helper functions:
> - `check_success_locally(snapshot, success_criteria) -> bool` — evaluates criteria strings against snapshot values using eval()
> - `format_strategy(plan, snapshots) -> list[str]` — human-readable action lines plus final metrics
>
> Clear terminal output with dividers between sections.
>
> A __main__ block that calls run().
>
> Also provide a commented stub block containing fake implementations of parse_seed, build_world_config, plan_branch, run_simulation, and evaluate_branch that return valid schema objects — so I can test main.py before the other branches merge. All stub values should be plausible, not magic numbers."

---

---

# RUNNING THE FULL THING

After everyone merges:

```bash
cd backend
source venv/bin/activate
python main.py
```

To change the scenario — edit `input.py` only. The LLM will re-derive everything else.

Inspect the database:
```bash
sqlite3 simulation.db "SELECT branch_id, status, score FROM branches;"
sqlite3 simulation.db "SELECT tick, state_json FROM snapshots WHERE branch_id='A' LIMIT 5;"
```