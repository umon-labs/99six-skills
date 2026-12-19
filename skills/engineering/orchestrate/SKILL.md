---
name: orchestrate
description: "The ORCHESTRATION LOOP itself (steps 1-7, ORIENT through OUTAGE FALLBACK) plus its execution machinery — worker-brief skeleton, reviewer-brief skeleton, runtime plan discipline, and structured report formats for coordinator-led multi-fix/multi-file implementation work. Invoke when entering the orchestration loop (any multi-item implementation where a coordinator dispatches worker subagents), when writing a brief for a worker/reviewer agent, or when the user says \"orchestrate\", \"run the loop\", \"dispatch workers\". Global CLAUDE.md keeps only the binding TRIGGER (which task shapes must run the loop) and the model tiers; the loop steps live here."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Orchestrate — Loop Machinery

Binding trigger: global CLAUDE.md § ORCHESTRATION (which task shapes must run this loop, and the
model tiers). THIS skill owns the execution loop and its worker/reviewer machinery. Yamler owns standard plan authoring. The canonical `plan-schema/plan.schema.mjs` owns legal YAML shape.

## The loop (per fix/feature — binding for multi-item implementation work)

1. **ORIENT**: read handoff, run state-checks, refresh GitNexus, impact-check every target symbol
   BEFORE dispatch.
2. **BRIEF**: each worker gets a SELF-CONTAINED brief — exact file:line, the root-cause fix design
   (decided by the coordinator, not left to the worker), validation it must return, skills to run,
   hard scope limits ("touch ONLY X"), stop-on-surprise clause, structured report format. Brief
   quality = worker quality. Skeletons below.
3. **ADVERSARIAL VERIFY**: the coordinator re-runs the tests and re-reads the diff itself. Never
   accept a worker's green report at face value. (This caught a ships-to-every-user UTC bug the
   worker's own tests couldn't see — 2026-07-10.)
4. **REVIEW GATE**: separate reviewer agent per diff, scoped to exactly that diff. REQUEST_CHANGES
   goes BACK to the worker as a precise change request — the coordinator only hand-applies fixes
   that are trivial or fully spec'd.
5. **COMMIT**: detect_changes first, one commit per fix, stage only own hunks, never push unasked.
6. **AGENT HYGIENE**: workers that idle without reporting get pinged via SendMessage for the
   structured report; the coordinator verifies directly in parallel instead of waiting.
7. **OUTAGE FALLBACK**: if agent quota dies mid-flight, the coordinator may finish fully-specified
   rework rounds solo — noting the deviation — rather than stall.

**Step 3 is the one that pays.** Steps 2 and 4 are process; step 3 is where defects actually die.
A worker's green report and a reviewer's APPROVE are both claims, not evidence — re-run the thing.
Corollary learned 2026-07-30: a reviewer measuring a dev server is measuring whatever landed a
second ago, not the commit it was handed. If you commit mid-review, TELL the reviewer, or its
numbers will silently disagree with themselves.

## The plan is a tracked YAML

Multi-phase work uses ONE tracked `yaml/<build>.yaml` per build (never a shared master). It is the persistent state — it survives `/clear`, resets, and `/session-handoff`. Never track progress in chat memory. Commit plan updates with the code they track.

**Plan boundary:** execution begins from an approved, schema-valid `yaml/<build>.yaml`. The standard authoring path is Yamler; the optional `build-planner` agent may provide a fresh isolated planning context and then use Yamler. A human reviews the plan before execution. `build-conductor` executes from `next` and writes runtime state back. Orchestrate does not care who authored the plan.

**Lifecycle:** `todo →(/implement) in_progress →(/review) review →(/one-shot-debugger on fail) →(/review) →(/qa) qa → done`. `/no-dark-code` throughout. A task is `done` only at `review: pass` + `qa: pass`; a phase closes only when its `gate` holds.

**Binding disciplines:**
- READ the plan before each task (`next`), WRITE status after. YAML wins over chat on conflict. On resume (new session/instance/handoff) the FIRST action is to read the plan — no re-derivation from memory.
- **Verification separation:** the executor never attests its own completion. Its ceiling is `qa` + a `GATE CANDIDATE` log line with evidence. Only the coordinator (or a fresh solo pass) flips `done`, after independently re-running tests and reproducing the flow in a FRESH cold session. Drain your inbox before any completion claim. A QA error explained away without a root-cause pass is an OPEN finding in the yaml, never "benign".
- **Conductor lease:** append `CONDUCTOR ACTIVE <ts> — taking <next>` BEFORE the first dispatch; the last write on ANY stop is `CONDUCTOR SIGN-OFF <ts>: <landed / owed / uncommitted>` — including an involuntary quota/context kill. An unmatched ACTIVE = build OCCUPIED.
- **Launch gate (before dispatching onto any build):** check (a) an unmatched ACTIVE in the log, (b) mtimes on core files. Any hit = presumed live writer → blocking AskUserQuestion raised BEFORE the dispatch, never flagged after. **mtime is the arbiter of live-vs-dead, not the lease text** — read the NEWEST log line, match ACTIVE↔SIGN-OFF. A shared usage-limit orphans MANY leases at once: clustered cold mtimes = the whole fleet died, not all live.
- **Declare your surface in `active_work:` before you touch it, and read everyone else's first.** The lease in `log:` answers "is somebody on this build" and cannot answer the two questions a colliding agent actually has: WHICH FILES are held, and WHO DO I CALL. `active_work:` is a structured, greppable, addressable claim: `{task, agent, session, claimed_at, surface[], intent}`. Before editing anything, `grep -l "<path>" yaml/*.yaml` and read any claim that names it. **`surface` is required and must be non-empty** — a claim that names no files reads as diligence while telling a peer nothing it can check.
- **`active_work` is NOT proof of life. `surface` mtimes are.** A shared usage limit orphans many claims at once and a killed session never withdraws its own. Take the MAX mtime across the claimed paths; fresh = live writer, so message the `agent` and wait. Cold mtimes + a standing claim = orphaned, and you may take it — say so out loud, then rewrite the claim to yourself. Never silently delete someone else's. There is deliberately **no `heartbeat` field**: it would be one more thing that lies after an involuntary kill, competing with the filesystem for the same job. One arbiter, and it is mtime.
- **Provenance stamp on everything a plan produces.** Every file a task creates, and every file it substantially rewrites, carries in its module docblock: `@build yaml/<build>.yaml · <task id> · <date>` and a `@why` line naming the DECISION, not the behaviour (what was chosen, and what was rejected on what evidence). This is the one comment class that cannot rot — it is historical, not derived, unlike a count or an "only caller" claim that goes stale the moment its input moves. It makes the lookup bidirectional: the plan already says what to build, this tells a reader six months later why the file exists and where the rejected alternatives are written down. That is precisely the second of `/no-dark-code`'s three questions ("why does it exist") answered by a pointer instead of by oral history. `backend/services/unfilledStarts.js` in umon is the exemplar of the `@why` half; it just predates the task link.
- **Every phase names its coordinator; every task names its agents AND its skills.** Al's ruling,
  2026-08-25. A plan that says WHAT to build but not WHO builds it and WITH WHICH SKILLS is
  half a plan: the conductor re-invents the staffing per task, and the skills that carry the
  binding disciplines (`/implement`, `/no-dark-code`, `/qa`, `/one-shot-debugger`) get engaged
  from memory instead of from the plan — which is exactly where they get skipped under pressure.
  Three fields, all REQUIRED and all non-empty:
  - `phases[].coordinator` — the agent that dispatches, adversarially verifies, and flips the gate.
  - `phases[].gate_reviewer` — the independent check. **Never the same agent as `coordinator`**;
    an executor that verifies its own gate is the failure this whole section exists to prevent.
  - `tasks[].agents[]` — `{role, agent}` per participant. A task with an implementer and no
    reviewer is a task whose review will be improvised.
  - `tasks[].skills[]` — the skills that task MUST engage, by name. This is a contract, not a
    suggestion: a task that lands without having run its named skills is not `done`.
  `validate-plan.mjs` rejects a plan missing any of them, and flags `coordinator == gate_reviewer`.
  Match the tier to the judgment required (Opus = judgment-heavy, Sonnet = standard, Haiku =
  mechanical) — the tiers live in global CLAUDE.md § ORCHESTRATION.
- **A named skill needs a TRACE before the task is `done`.** Al's ruling, 2026-08-26, closing the
  hole the field above left open: the schema forced skills to be WRITTEN DOWN, not RUN. A conductor
  could read the list, skip every one, and flip `done`. So each `done` task carries one line per
  declared skill in `notes:`:

  ```
  [skill:tdd] rood-eerst in tests/js/test_designschuld.js, 12 mutaties alle gevangen
  [skill:evidence-mode] 14 basislijngetallen gereproduceerd op 9d5b968
  ```

  ⚠️ **The trace must cite a PATH or a COMMIT SHA — something that can be statted.** The agent that
  writes `done` also writes the notes, so "`/one-shot-debugger` gedraaid" proves only that it typed
  that: the expected value is produced BY the thing under test, which is a tautological gate. A bare
  count is no better — "99 toetsen groen" is exactly as cheap to type as "gedaan", so it is
  deliberately rejected. Branch names and globs count as citations but are never existence-checked
  (a validator that is confidently wrong about correct input teaches people to ignore it).

  **This is a LAYER-2 finding (exit 3), not structural.** Measured across yaml/ on 2026-08-26:
  250 tasks, 32 `done`, ZERO traces. Structural would have bricked 32 finished tasks and stopped
  three live sessions' conductors over bookkeeping that predates the rule. **Run the PHASE GATE
  with `--strict`** and it becomes fatal at the one moment that counts.

  Corollary the rule forces, and it is a good one: **a conditional skill does not belong in
  `skills[]`.** `one-shot-debugger` on a task that merely *might* fail can never leave a trace when
  nothing breaks. It belongs in `agents[]` as `{role: debug-on-fail, agent: one-shot-debugger}`.
- ⛔ **Two skills that keep getting named and are always wrong in a plan.** `qa` is not the QA gate
  — it opens a conversational bug-reporting session and files GitHub issues; what plans mean by
  "qa" is `verification-before-completion`. And `sync` commits AND PUSHES; on any repo where a push
  is a deploy, a skill must never do that as a side effect. Measured 2026-08-26: `qa` was on twelve
  tasks of one plan and `sync` on the one task that retires a CSS layer.
- **Atomic commits:** each agent commits its own work per task with **explicit pathspec** (never `git add -A` on a shared tree), no push unless asked.
- **Skill outputs linked, never orphaned:** tie `/brainstorming`, `/writing-plans`, and research files back to the plan (`extensions.artifacts`, or absorbed into `acceptance`).
- **GitNexus MCP before edits/commits:** `impact({target, direction:"upstream"})` before touching a symbol, `detect_changes()` before committing. Stale index → re-read the code (`npx gitnexus analyze --force` — plain `analyze` no-ops in umon).

## Runtime plan contract (human mirror — canonical schema wins)

```yaml
# yaml/<build>.yaml — persistent execution state. Read before each task, write status after.
schema_version: 1
project: <build-id>                   # unique; other builds reference this file by name
goal: <one-line end objective>
branch: <target branch>
handoff: .handoffs/HANDOFF_<...>.md   # latest handoff bound to this build (bidirectional)
handoff_history: []                   # full trail, NEWEST FIRST (session-handoff prepends)
dependencies: []                      # [other-build.yaml] builds THIS depends on
impacts: []                           # [other-build.yaml] builds THIS affects — mirror into THEIR yaml
methodology: [orchestrate, implement, review, one-shot-debugger, review, qa, no-dark-code]
kind: build_plan                      # optional — build_plan (default) | board | archive
status: in_progress                   # not_started | in_progress | blocked | done
next: P1.T2                           # the next actionable task id, or `none` when the build is done
blocked: []                           # [{id, why, blocking_build?}] — REQUIRED when status: blocked
phases:
  - id: P1
    title: <phase name>
    status: in_progress               # not_started | in_progress | review | qa | done | blocked | descoped
    gate: <what must be true to close>
    coordinator: <agent that owns THIS phase — dispatches, verifies, flips the gate>
    gate_reviewer: <agent that independently checks the gate; NEVER the coordinator>
    tasks:
      - id: P1.T1
        title: <task>
        status: done                  # todo | in_progress | review | qa | done | blocked | descoped
        dependencies: []              # task ids that must finish first
        owner: <coordinator | worker:opus | worker:sonnet | worker:haiku>
        agents:                       # REQUIRED, non-empty — WHO does this task
          - role: implement           # implement | review | qa | research | migrate
            agent: worker:sonnet      # tier, or a named agent/subagent_type
        skills: [implement, no-dark-code]   # REQUIRED, non-empty — skills this task MUST engage
        acceptance: <testable definition of done>
        review: pass                  # pending | pass | changes_requested
        qa: pass                      # pending | pass | fail
        notes: <decisions, blockers, commit shas>
reusable: []                          # optional — what EXISTS to reuse (from the GitNexus pass)
missing: []                           # optional — what is genuinely NEW (the real work surface)
completed: [P1.T1]                    # task ids as they finish (quick scan)
active_work: []                       # optional — live occupancy. WHO holds WHICH FILES, and how to reach them.
  # - task: P1.T2                      #   task id, or a label like `survey` / `spec` for work with no task
  #   agent: <SendMessage name>        #   best-effort address; ListAgents it before trusting, names churn
  #   session: <short ref>             #   optional, survives a name change
  #   claimed_at: <iso ts>
  #   surface: [<paths>]               #   REQUIRED, non-empty. mtimes on THESE decide live-vs-dead.
  #   intent: <one line>               #   so a peer can judge whether it really conflicts
log:                                  # append-only checkpoint trail
  - "P1.T1 done — <what landed> (<commit>)"
extensions:                           # build-specific data — core fields above are fixed
  artifacts: []                       # [{path, produced_by, how_to_use}] — never orphan a skill output
```

**Validate:** `node ~/.claude/skills/orchestrate/plan-schema/validate-plan.mjs yaml/<build>.yaml`. The Zod source of truth is `plan-schema/plan.schema.mjs`; `.strict()` rejects unknown top-level keys (anti-drift — build-specific data goes under `extensions:`). Yamler validates when authoring/refining; `build-conductor` validates on load. Orchestrate consumes the validated contract and owns execution discipline, not initial plan authorship.

**Board + drift:** `validate-plan.mjs yaml/ --board` validates EVERY plan and prints one screen (status · phase rollup · next · drift). Run it when resuming cold — it is cheaper than reading eleven plans, and it is how "a plan that contradicts itself" gets caught. **Two layers, two exit codes:** `1` = malformed (a conductor refuses); `3` = well-formed but self-contradicting — stale bookkeeping a conductor should FIX, not refuse over. `--strict` makes the second fatal.

**Say "not doing this" with `descoped`, and "nothing next" with `next: none`.** Both exist because plans kept inventing values for them — `next: ""`/`DONE`/prose, and `blocked`/`not_started` for abandoned work — which blinded every tool that read those fields. Two states are deliberately NOT drift and must stay expressible: a phase at `review`/`qa`/`blocked` with all tasks done means "code complete, gate held" (e.g. for Al's visual OK), and a `blocked` build with a populated `blocked:` plus `next: none` means "stopped, and here is why". **Never fill `review:`/`qa:` to clear a warning** — absent means nobody recorded a verdict, and only an actual review can change that.

## Multi-build coordination

Many plans live in `yaml/` at once — different branches, worktrees, sessions. They are how instances stay aware WITHOUT chat memory.
- **Scan-before-execute:** before touching shared surfaces, `ls yaml/*.yaml`, read every `status != done`, honor declared `dependencies:`/`impacts:`, and check live claims/mtimes. Yamler owns scan-before-create for new plans; Orchestrate owns collision avoidance while executing them.
- **Cross-session CAN be pinged now, and this bullet used to say the opposite.** `ListAgents` lists peer sessions on this machine (and cloud ones) and `SendMessage` delivers to them by name — RAN 2026-08-22, nine peers listed and addressable. The old rule ("you cannot message another session") predates that capability and was steering every agent into silent back-off when a two-line message would have settled it. **Message the holder first; fall back to reading their yaml log + `git log` only when nobody answers or the name no longer resolves.**
- **A name is an address, not proof of life, and it expires fast.** Measured 2026-08-22: a peer session's name changed inside sixty seconds (`umon-cd` → gone, `umon-b6` appeared). Always `ListAgents` immediately before sending. If the name is gone, the message still has a destination: write the collision flag into the target build's `log:`, which a conductor reads on resume whether or not it was awake when you wrote it.
- **The yaml still outranks the mailbox for anything that must survive.** A message is read once by whoever is awake; the plan is read by whoever resumes. Anything a future conductor must know goes in the plan, message or no message.

## Worker-brief skeleton

Every dispatch (`Agent` tool, `model` per tier) gets ALL of these sections. A missing section = a worker guessing.

```
You are an execution worker for an orchestrator. Your final message is a report
consumed by the orchestrator (raw structured data, not user-facing prose).
<TASK VERB> with TDD. Do NOT commit, do NOT push, do NOT switch branches.

## Repo / branch
<absolute path> (already on <branch> — leave git alone except read-only diff/status).
<Warn about concurrent workers' files + Al's files (AGENTS.md/CLAUDE.md) — never touch.>

## The bug/feature (verified evidence)
<file:line, verified behavior, root cause. State what the ORCHESTRATOR verified
vs. what the worker must re-verify as it touches the code.>

## Root-cause fix (approved design — do this, not a spot-patch)
<The coordinator DECIDES the design; the worker implements it. Include:
edge semantics, invariants that must hold, what must stay byte-identical,
"if X and Y disagree → STOP and report, don't pick silently".>

## TDD (binding — failing test first, test stays)
<Exact test file path + repo conventions (name an existing exemplar file).
Required cases. Fail-first evidence required in the report.>

## Quality gates (propagate Al's binding rules by name)
QUALITY (root-cause, forbidden words: quick/minimal/for-now) · LOGS (warn on
present-but-garbage at parse boundaries) · NO DARK CODE (docstring/JSDoc contract
on every new fn, named constants) · PROVENANCE (`@build <yaml> · <task id> · <date>`
plus a `@why` naming the decision and what was rejected, in the docblock of every file
you create or substantially rewrite) · NEVER DELETE · stop-on-surprise: if ANYTHING
doesn't match this brief, STOP and report — do not improvise.
<Validation commands: node --check / py_compile / suites, incl. TZ-forced runs for dates.>

## Scope limits
Touch ONLY: <files>. NOT: <files other workers own + Al's files>. No git writes.

## Final report (structured)
1. VERDICT done/blocked  2. <domain-specific evidence tables>  3. Diff summary
4. Test evidence (fail-first output, pass output)  5. Anything unexpected
```

## Review happens TWICE, and both reviewers RUN THE TESTS

Al, 2026-07-30: *"we need a separate reviewer that launches at the end of each task and then at the end of a phase, that goes and runs tests."* Two levels, and the load-bearing word is **runs**.

| | dispatched by | scope | verdict feeds |
|---|---|---|---|
| **Task reviewer** | the conductor, at each task's `qa` | that ONE diff | the task's `review:` field |
| **Gate reviewer** | the COORDINATOR, at each `GATE CANDIDATE` | the whole phase's claims | whether the coordinator flips `done` |

**Why the gate one exists:** without it the phase gate has exactly one pair of eyes — the coordinator's. Measured on the axis-baseline build: the coordinator was wrong three times and the CONDUCTOR caught all three. An executor correcting its own verifier is the wrong direction, and it means nothing independent is checking the claim the gate makes.

**Never let the reviewed party dispatch its own gate reviewer.** The conductor dispatches task reviewers (its subagents are synchronous+unnamed, which is fine); the coordinator dispatches the gate reviewer.

### MUTATION IS EXCLUSIVE — one mutating agent per tree, ever

Learned the hard way 2026-07-30: adding a second review level meant TWO agents that both mutate. A gate reviewer and a task reviewer mutated the same file concurrently. No corruption, but only because one of them had improvised a before/after md5 check and voided its own run. Two agents mutating one tree is the same class as `vitest --changed` sweeping peers' files: **both return confident, unattributable numbers.**

- **`GATE CANDIDATE` means QUIESCED.** It is not "I think the phase is done" — it is *"every task-level activity INCLUDING task reviews has finished, and nothing of mine is mutating."* The conductor must not report GATE CANDIDATE with a reviewer still in flight. The coordinator must not dispatch the gate reviewer until that is confirmed.
- **The lease-holder owns the mutation window.** Anyone else who wants to mutate asks for it and waits.
- **Every mutating agent brackets its run**: record md5 before, mutate, `node --check`, run, restore from an OUT-OF-TREE copy, md5 after. **If the file changed under it, the result is VOID** — not "probably fine". Report the void; do not re-derive a number from a contaminated run.
- **The better fix, proven 2026-07-30 — give the reviewer a detached worktree.** I first wrote that this could not work because `node_modules` is gitignored, so a fresh worktree cannot run the suite. That was wrong, and the P2 gate reviewer disproved it by doing it twice in one session: `git worktree add --detach <path> <sha>` plus a **symlinked `node_modules`** runs the full suite, touches nobody else's files, and lets two reviewers execute concurrently. It also buys something serializing cannot — a reviewer can run the SAME suite at a pre-fix SHA to check a fail-first claim, which is otherwise impossible on a shared tree without `git stash` (never safe with live peers). Serialize only as the fallback.

**Both reviewers EXECUTE — they are not readers.** A reviewer that only reads a diff can tell you the code looks right; it cannot tell you the tests actually prove it. Every reviewer must, at minimum:
- **re-run the cited suites itself** and paste the real counts — a relayed number is not evidence;
- **re-run the killing mutation** (apply it, watch the named assertion die, restore from an OUT-OF-TREE copy, confirm md5) — this is the single highest-value check, because it is the only one that distinguishes a test that covers from a test that merely passes;
- **reproduce any cited number** against the live source (DB query, script run, `EXPLAIN`) rather than trusting the report;
- **hunt vacuous green** — a test that never reaches the state it claims to assert looks identical to behaviour that always holds.

## Reviewer-brief skeleton

**VISUAL WORK — the ship question comes first (added 2026-09-13, `design-craft` skill).** When the
work under review is something a visitor SEES (a component, an effect, a loop, a layout, a mock),
the brief opens with: *"Look at the side-by-side (ours beside the painting/reference, same size,
full resolution). Would you ship OURS on a paying client's site tomorrow? Yes or no, one sentence,
BEFORE any measurement. A NO is BLOCKING regardless of every number that follows."* Then the
measured checks. A reviewer who reports pixels without that sentence has not reviewed.


One reviewer per diff, scoped to exactly that diff — read-only ON FILES, but it MUST run tests. Use `feature-dev:code-reviewer`; add `pr-review-toolkit:silent-failure-hunter` when error handling IS the story.

```
Review ONE specific unstaged change before it gets committed. Repo: <path> (<branch>).

SCOPE — review ONLY: <exact files/diff command>. Do NOT review <other in-flight
files> — different task, out of scope.

CONTEXT: <what the fix does + why, 3-5 lines, incl. known intentional behavior changes>.

Review for (high-confidence findings only):
1. <correctness questions specific to this diff — name the traps to hand-check>
2. <cross-file/caller checks — "grep for other X">
3. Silent-failure lens: <what could become plausible-but-wrong without a log>
4. Test quality: could the new tests pass vacuously? (extraction regexes, fake DOMs)
5. Convention adherence.

RUN, do not just read (paste real output for each):
6. Re-run the cited suites yourself. Report YOUR counts, not the ones you were given.
7. Re-run the killing mutation: apply it, show the named assertion die, restore from an
   out-of-tree copy, confirm md5 identical + zero markers. If no mutation was named,
   that is itself a finding.
8. Reproduce any cited number against the live source (query/script/EXPLAIN).

Final message = structured verdict: APPROVE or REQUEST_CHANGES + numbered findings
with file:line and a one-line fix each. Change no FILES — but you must execute tests.
```

### Gate-reviewer brief (phase level — coordinator dispatches)

```
Verify a PHASE GATE before the coordinator flips it. Repo: <path> (<branch>). Phase <Pn>.

You are the ONLY independent check on this gate. The conductor cannot verify its own
phase, and the coordinator who briefed it is not independent of it either.

THE GATE CLAIMS (numbered, verbatim from the yaml): <...>
THE EVIDENCE OFFERED for each: <...>

For EACH numbered claim, return one of: SUPPORTED (with the output you produced yourself),
UNSUPPORTED (evidence does not establish it), or CONTRADICTED (something disproves it).
- Re-run every suite named. Paste YOUR counts.
- Re-run every killing mutation named. A mutation nobody re-ran is an untested test.
- Re-query every number cited against the live DB.
- Then attack it: what would have to be true for this gate to be WRONG, and is it?
- Name what the phase does NOT cover that a reader of the gate would assume it does.

Verdict: GATE HOLDS / GATE DOES NOT HOLD + numbered findings. Do not flip anything.
```

**Verdict handling:** REQUEST_CHANGES → send the worker a PRECISE change request (quote the finding, state the required fix, name the new fail-first proof needed). The coordinator hand-applies only trivial or fully-spec'd fixes.

## Report-format contract (what "done" must contain)

Reject reports missing any of: VERDICT · fail-first evidence (test output against pre-fix code — `git show HEAD:file` or stash-roundtrip) · pass evidence · diff summary confined to scope · an "anything unexpected" section (even if "none"). SKIPPED items need file:line evidence why they're not bugs — never silent drops.

## Coordinator reflexes

- **Adversarial verify every worker-green:** re-run the tests yourself, re-read the full diff, hand-check the one boundary the tests can't reach (DOM/DB/serialization). Inter-agent claims are inputs to verify, not facts to relay.
- **Idle-without-report is normal:** ping via SendMessage for the structured report AND verify directly in parallel — don't block.
- **Second instrument for any surprise:** a shocking number or a negative finding ("broken/absent/zero") gets a DIFFERENT kind of measurement before it becomes a claim or an alarm (DB vs DOM, git-diff vs test-run). Quote zsh globs (`--include="*.jsx"`) — an unquoted glob throws and reads identically to a real empty. Re-derive a denominator before trusting a percentage. Verify by running.
- **A comment is a claim** (docstrings included): grep every mechanism claim before trusting it; when you make a comment true, rewrite it in the SAME change.
- **Quota kill ≠ context stop:** a quota kill terminates mid-turn with no sign-off. On that notification the coordinator, for the dead conductor: `git status` its target files ACROSS ALL PHASES (fresh, at each re-dispatch), recover stranded work (verify green-on-tree + red-on-HEAD, commit with provenance), write its SIGN-OFF citing the reset, and do NOT re-dispatch into the exhausted window — do solo work (gate verification, specs, the learning pass) until reset.
- **Claim-before-act:** if you directly do an action you ALSO delegated, write a claim line into the yaml log FIRST — mailboxes deliver late/out-of-order → duplicate execution. The yaml is the only lock both sides reliably see; make delegated actions idempotent where possible.
- **Delegation topology (hard Claude Code constraint):** true parallelism lives ONLY at the lead (named background teammates). A conductor/worker spawns only SYNCHRONOUS UNNAMED subagents (`run_in_background:false`, no `name`) or does the work itself. Push genuinely-parallel slices UP to the lead.
- **Browser/E2E only where a layer unit tests can't see** (paint order, text extraction, DOM, persisted state). Pure state logic: a container test driving the real click → real updater suffices.
- **Policy decisions mid-loop** (contract wording, defaults with legal/business meaning) → AskUserQuestion with a recommendation; never bury them in a worker brief.
