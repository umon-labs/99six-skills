# build plan schema

The **canonical, machine-checkable schema** for `yaml/<build>.yaml` execution plans. The plan is stored as **YAML (data)** — durable, git-diffable, safely LLM-mutable — and
this directory is the **enforcement layer (Zod)** over that data. Skills may describe or mirror the plan, but `plan.schema.mjs` is the source of truth when they disagree. It is colocated under `orchestrate/` for compatibility, but is shared infrastructure: Yamler authors against it and Build Conductor validates against it.

## Two layers, and the split is load-bearing

| Layer | Question | Failure | Exit |
|---|---|---|---|
| **1. `PlanSchema`** (structural) | Is this a well-formed plan? | hard error | `1` |
| **2. `checkConsistency`** (state) | Does the plan agree with **itself**? | advisory finding | `3` |

`build-conductor` refuses to execute a plan that fails validation. Rollup drift — a phase left at
`not_started` over finished tasks, a header still `in_progress` after the last phase closed — is
stale **bookkeeping**, not a malformed plan: a conductor can execute such a plan fine, and it is the
right actor to fix it. Folding those rules into Layer 1 would halt every live session whose plan had
drifted (measured 2026-07-30: **12 of 31** umon plans), which is worse than the drift. So Layer 1 is
unchanged and Layer 2 is advisory — `--strict` promotes it for a cleanup pass or a pre-commit hook.

## Files
- `plan.schema.mjs` — the Zod `PlanSchema` (fixed core + `extensions` escape hatch + invariants like
  "a `done` task must have review:pass AND qa:pass"), plus `checkConsistency()` (Layer 2) and
  `readKind()`.
- `validate-plan.mjs` — CLI for both layers, plus `--board`.
- `plan.schema.test.mjs` — `node --test` (no extra deps). Covers both layers and pins the
  gate-held case, which is the one a careless tightening would break.

## Use
```bash
# once per machine (installs zod + yaml locally):
(cd ~/.claude/skills/orchestrate/plan-schema && npm install)

# validate one plan:
node ~/.claude/skills/orchestrate/plan-schema/validate-plan.mjs yaml/<build>.yaml

# validate every plan in a directory, and see the one-screen board:
node ~/.claude/skills/orchestrate/plan-schema/validate-plan.mjs yaml/ --board

# run the tests:
(cd ~/.claude/skills/orchestrate/plan-schema && node --test)
```

Flags: `--board` (status · phase rollup · next · drift, OPEN vs CLOSED) · `--strict` (consistency
findings become fatal) · `--quiet` (problems only).

## Vocabulary added 2026-07-30, and why

Each of these existed as a **workaround in real plans before it existed in the schema**. When a
concept is real but the enum lacks it, authors invent a value and every tool downstream goes blind.
Read that as the design rule: a value invented in three plans is a missing enum, not three mistakes.

- **`next: none`** — a finished build had NO legal way to say "nothing next" (`next` demanded a real
  task id, always). Five inventions were found across 31 plans: `""` with the meaning in a trailing
  comment (6 plans), `none`, `DONE`, and two full prose sentences. `resume-editor` even documented
  the workaround in place: *"Schema requires a task id, so this points at the LAST completed task."*
- **`descoped`** (phase + task status) — a TERMINAL "deliberately not doing this, decision recorded",
  distinct from `blocked` (waiting) and `not_started` (pending). Two plans carried the note
  *"schema has no 'deferred' enum"* in the very field they were misusing.
- **`kind: build_plan | board | archive`** — `yaml/` also holds a cross-build board and a stripped
  archive. Validating those as plans produced 11 confident violations for files never meant to
  satisfy the schema, which trains people to ignore the validator. Absent `kind:` = `build_plan`, so
  every pre-existing plan is unaffected; an UNKNOWN kind returns null rather than defaulting, so a
  typo cannot exempt a real plan from validation.

## Consistency findings (Layer 2)

`build_done_phase_open` · `phases_all_done_build_open` · `phase_done_task_open` ·
`phase_behind_tasks` · `done_build_live_next` · `done_build_blank_next` · `open_build_next_none` ·
`next_points_at_done_task` · `blocked_without_reason`

Two states are deliberately **not** flagged, because they are the honest way to say something and a
checker that punishes honesty just teaches people to lie:
- a phase at `review`/`qa`/`blocked` with all tasks done = "code complete, gate held" (e.g. held for
  Al's visual OK);
- a `blocked` build with a populated `blocked:` list and `next: none` = "stopped, and here is why".

- **Yamler** runs this whenever it authors or materially refines a plan.
- The optional **Build Planner** uses Yamler rather than defining a second plan format.
- **`build-conductor`** runs this on load — it is plan-source agnostic and refuses structurally malformed plans.

`node_modules` is gitignored and NOT synced; run `npm install` here once on any new machine.
Extend a plan ONLY under `extensions:` — the schema `.strict()`-rejects unknown top-level keys,
which is the anti-drift guarantee (same core shape on every build).
