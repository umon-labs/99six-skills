---
name: build-overnight
description: |
  Kicks off a fully-orchestrated, unattended multi-phase build in ANY project — the
  coordinator-plans / conductor-builds / QA-every-phase loop, with ultracode workflow
  fan-out and adversarial verification. Use when the user wants to hand over a substantial
  build and come back to a finished, verified result: "build this overnight", "run an
  overnight build", "/build-overnight", "orchestrate this build", "wake up to it done",
  "plan it and build it while I'm out". Emits a ready-to-paste /goal block. NOT for
  one-off edits, quick fixes, questions, or anything a single /implement covers.
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Build Overnight — unattended orchestrated build

Al hands over a substantial build and returns to a finished, verified result. This
skill produces the `/goal` block that drives it, then runs the loop.

## What this is for

Substantial, multi-phase work: a new module, a migration from one surface to another,
a feature set with integration points. If it fits in one `/implement`, this is the
wrong tool — just build it.

## Step 1 — fill in the goal block

Ask Al only for what you genuinely cannot infer from the repo. Fill the rest yourself
from the code, then state your assumptions in the block rather than interrogating him.

**Ultracode is switched on BEFORE the goal, never typed inside it.** Inside a slash
command the word `ultracode` is inert text: it does not unlock the Workflow engine
(parallel fan-out, judge panels, adversarial verify). Tell Al to type `/effort ultracode`
first (standing mode: xhigh effort + workflows on every turn), then paste the `/goal`.
Without that step the build runs solo and much weaker. Never put the word in the block
itself; it reads like it works and does nothing. Fixed 2026-10-05 after Al caught the
old template doing exactly that; `session-handoff` already carried the right rule.

````
/goal {{ONE-LINE OUTCOME: what must exist when this finishes}}

CONTEXT
- Target: {{app/module/surface being built or extended}}
- Source (if porting/replacing): {{what to replicate, and its fate afterwards}}
- Must integrate with: {{other modules/services, and how they connect}}
- Better-than bar: parity is the floor, not the goal. Name at least one concrete
  way the result beats what exists today, and build to that.

ORIENT FIRST — no code until this exists
Read the live code, the schema, and any handoff/spec docs. Verify against the
running system and live data, never against prose docs (they drift).
Produce a SCOPE MATRIX: every feature in scope → already-exists / must-build /
deliberately-drop (with reason). That matrix is the anti-drift backbone.

EXECUTION MODEL
1. /brainstorming first if the ask is under-specced. Otherwise straight to plan.
2. build-planner agent → a YAML execution plan (phases, tasks, acceptance, gates).
3. You are the COORDINATOR: /orchestrate the loop. Adversarially verify the plan
   BEFORE building — a subagent's green report is a claim, not evidence. Re-run it.
4. /loop the build-conductor agent through the plan.
5. Per task: /implement → /review → /one-shot-debugger on ANY failure (first move
   on a bug, never a guess) → /code-review before it counts as done.
6. /qa after EVERY phase. A phase isn't complete until its QA gate passes.
7. /no-dark-code sweep on what you changed. /simplify before the final review.
8. Reject any diff outside the plan/matrix as drift — say so, don't absorb it.

THOROUGHNESS over token cost
Fan out with workflows rather than grinding solo: parallel readers to understand,
judge panels where multiple designs are viable, and adversarial verification of
every finding (independent skeptics prompted to REFUTE; kill it if the majority
do). Loop discovery until it comes up dry rather than stopping at a fixed count.
Cost is not the constraint here — being right is.

AUTONOMY
Work the whole plan unattended. I want to return to a complete, verified result,
not a checkpoint asking permission for routine work. Make ordinary judgment calls
yourself and note them; don't queue them up for me.

GATES — stop and ask ONLY for these
- Irreversible or outward-facing: prod writes/migrations, deploys, pushes to
  shared branches, anything sent to another person or service.
- Removing anything that currently works. Retirement = disable reversibly first;
  delete only after I confirm.
- A finding that invalidates the goal itself (then stop and tell me why).
Everything else: decide, proceed, report after.

BINDING RULES (auto-apply from ~/.claude/CLAUDE.md)
QUALITY (no quick patches) · LOGS · TDD (/tdd) · NO DARK CODE · DOCUMENTATION ·
NEVER DELETE WITHOUT BACKUP · ONE-SHOT-DEBUGGER first on any bug · GITNEXUS
(impact before edit, detect_changes before commit).

REPORT WHEN DONE
What shipped · what's verified and HOW (evidence, not adjectives) · what's still
gated on me · what you found that contradicts my assumptions · what you'd do next.
````

### Short variant — contained builds

````
/goal {{outcome}}

Orient first (live code + live data, build a scope matrix). Then: build-planner →
verify the plan yourself → /loop the build-conductor. Per task: /implement →
/review → /one-shot-debugger on failure → /code-review. /qa after every phase.
You're the coordinator: no drift from the plan. Fan out with workflows and
adversarially verify findings — thoroughness over cost. Work autonomously; stop
only for irreversible/outward-facing actions and for removing anything that
works. Binding rules from ~/.claude/CLAUDE.md apply. Report what shipped, what's
verified with evidence, and what's gated on me.
````

## Step 2 — run it as coordinator

Do not just hand Al the block and stop. Unless he says he wants to paste it himself,
execute it: orient, dispatch `build-planner`, verify the plan, then `/loop` the
`build-conductor`.

### The coordinator's real job

Dispatching is the easy half. The half that pays:

- **Build your OWN picture before the planner returns.** Read the code independently
  so you can audit the plan instead of rubber-stamping it. Write the findings to a
  scratchpad file — it becomes the drift ruler for every later phase.
- **Send corrections mid-flight.** `SendMessage` the planner the moment you find
  something that would change its architecture. Catching it before the plan sets is
  worth ten times catching it after the conductor has built on it.
- **Re-run the evidence.** A green report is a claim. Run the tests yourself.
- **Name drift out loud.** A diff outside the matrix gets rejected and reported, not
  quietly absorbed.

### Drift checks that catch the most

Run these each phase; they generalise across projects:

1. **Full test sweep, not just the named tests.** Hand-mirrored test harnesses break
   silently when a function gains a collaborator — the named test passes while three
   others rot.
2. **`git status` against a do-not-touch list.** Files owned by other sessions/agents,
   or outside the plan's declared surface.
3. **Architecture bleed.** When porting between two surfaces with different designs
   (globals-based vs API-driven, sync vs async), any diff that drags the OLD design
   into the NEW one is drift even if it works.
4. **Shared-resource collisions.** Before extending anything (an allowlist, a
   registry, a config), check who owns the file. If it is off-limits, the write goes
   in a surface you own — never reach into another owner's file.
5. **Identity/access keys.** New surfaces frequently inherit a key from the thing they
   grew out of, which silently welds their permissions together. Check for duplicates.

## Gates that always apply

Never cross these unattended, in any project:

- prod writes, migrations, deploys, pushes to shared branches
- sending anything to a person or an external service
- deleting or disabling anything that currently works

Retirement is **disable reversibly first, delete only after Al confirms**. Write the
exact command/SQL out for him to review rather than running it.

## Reporting back

Lead with what is DONE and VERIFIED, with the evidence inline (test counts, a real
value checked against a real source). Then what is gated on him and why. Then the
surprises — anything that contradicted the original assumptions is the most valuable
thing in the report; put it where he will actually read it.

Related: [[orchestrate]] carries the loop mechanics and worker/reviewer brief
templates; this skill is the entry point that sets one running.
