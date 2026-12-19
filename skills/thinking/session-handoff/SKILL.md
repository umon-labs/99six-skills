---
name: session-handoff
description: "Create a comprehensive handoff document at the end of a long or context-constrained session so the user can clear the conversation and resume in a fresh Claude session without losing state. Use when the user explicitly asks for a \"handoff\", \"continuation doc\", \"kick-off prompt for next session\", \"wrap up so I can clear the convo\", or when context usage is high (>75%) and the user wants to pause cleanly. Produces a markdown file in the project's gitignored `.handoffs/` folder plus a copy-paste-ready kick-off prompt, and ALWAYS opens that file automatically when it is done. Every handoff opens with a MANDATORY plain-language TL;DR (the \"brainrot recap\") that explains in casual human words what got done, what's still shaky, and any NEW concepts/terms introduced this session — and every handoff carries a MANDATORY descriptive session title (never a bare \"Handoff + date\"). When the handoff leaves work to execute, the handoff delivers TWO kick-off blocks built from ONE agent roster, each AT MOST THREE SENTENCES: A = a `/goal` block for walking away (typed after `/effort ultracode` for standing mode; the condition is turn 1's directive AND the stop test a Haiku evaluator re-judges from the transcript after every turn, so it carries a provable `done when:` clause, a stop at the next human gate, the fan-out asked for in words, never a TODO list, and never the word ultracode, which is inert inside a slash command) and B = a plain `ultracode` block for staying to steer one fan-out that ends in front of the user; both name the outcome, how many agents to launch and why, parallel vs serial, and the tiers (Opus 5.5 = the high-thinking coordinator, Opus = judgment workers, Sonnet/Haiku = the real execution); when nothing is queued, it's a plain two-sentence orientation prompt. Both reference binding global rules and the load-bearing skills (/qa, /one-shot-debugger, /sync, etc.). NOT a general status report — specifically the structured handoff format with state checks, priority-tiered open items, and resume instructions."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Session Handoff

> Goal: end a session in a state where the user can paste ONE prompt into a fresh Claude session and resume work without re-discovering anything.

## When to invoke

- User explicitly asks for a "handoff", "continuation document", "kick-off prompt", "wrap up so I can clear the convo", or similar.
- Context usage >75% AND there is meaningful in-flight work that next session must continue.
- A multi-step plan was started this session but not fully validated, and the user needs to pause.

Do NOT invoke for short sessions, fully-completed tasks, or pure Q&A — those don't need handoff. The signal is: "we have unfinished business that requires structured carry-over."

## The deliverable

A single markdown file in the project's **`.handoffs/`** folder. Filename pattern: `.handoffs/HANDOFF_YYYY-MM-DD_HHMM_<session-slug>.md` — ALWAYS include the `HHMM` time (get it from `date "+%Y-%m-%d_%H%M"`) so multiple handoffs on the same day never collide or look identical, and ALWAYS append a short kebab session-title slug (e.g. `HANDOFF_2026-06-18_1432_session-handoff-capture.md`) for at-a-glance "which conversation is this". The slug is MANDATORY, not "if known": if no session title exists, DERIVE one from the session's dominant work — there is always one (e.g. a session that built salary filters and a retention cron → `salary-filters-retention-cron`). A slug-less filename is a defect. (Date-only filenames with an `_N` suffix were the old way and were ambiguous: you could not tell which conversation a same-day handoff belonged to.) Create the `.handoffs/` folder if it does not exist, and ensure it is listed in the project's `.gitignore` so handoffs never clutter git or the repo tree.

The file contains 10 sections, in this exact order:

1. **Title + handoff-from date & time + descriptive session title (MANDATORY)** — the H1 reads e.g. `# Session Handoff · Salary filters + retention cron · 2026-06-18 14:32`. The descriptive title is NOT optional and mirrors the filename slug. A bare `# Session Handoff · 2026-06-18` tells the user nothing when scanning `.handoffs/` — every handoff must be identifiable by its title alone.
2. **⚡ TL;DR — the brainrot recap** (spec in its own section below) — MANDATORY, always first content after the title
3. **What this session did** (table: area | file(s) | what)
4. **What is NOT yet validated** (the gap between "code applied" and "verified working")
5. **Memory/infrastructure updates** (if any — e.g., new global rules, schema migrations, env var changes)
6. **Open items by priority** (P1 = validate this session's work, P2 = known follow-ups, P3 = bigger picture)
7. **State-check commands** (concrete bash commands the next session should run first thing to confirm where things stand)
8. **Files touched (cumulative)** — full list of paths
9. **/one-shot-debugger journal carry-over** (if any debugging was in flight — phase-state and what's left)
10. **KICK-OFF PROMPTS** — actionable mode: two boxed blocks, A (`/goal`, walk away) then B (`ultracode`, you steer); informational mode: one box. Visually separated so the user copies the right one

## The TL;DR — brainrot recap (mandatory, always section 2)

The rest of the handoff is written for the NEXT CLAUDE SESSION. The TL;DR is written for the USER — a human catching up cold, possibly days later, before deciding whether to even resume. It sits right under the H1, marked `## ⚡ TL;DR`, and reads like a friend texting a recap: plain words, short lines, zero report-speak. Max ~10-12 lines.

It must answer three things, fast:

1. **What got done** — in human words, not commit messages. "We built the thing that marks applications dead when the job posting disappears" beats "Implemented vacancy lifecycle migration 157".
2. **What's still shaky** — what is NOT proven working yet, in one or two lines. Never let the TL;DR read as "all green" when section "NOT yet validated" isn't empty.
3. **What happens next** — the one-line version of P1.

**New-concepts rule:** if the session introduced ANY concept, term, codename, tool, pattern, or moving part the user didn't have before this session (a new provider, a new DB lifecycle, an invented name like "ghost jobs", a new workflow), add a **"new stuff this session:"** mini-list inside the TL;DR that defines each one in ONE plain sentence. Assume the user reads the TL;DR at 8am without opening a single file — every name in it must be self-explanatory or explained on the spot.

Example of the register (structure, not literal content):

```
## ⚡ TL;DR

ok so basically:

- built the **vacancy expiry checker** — a cron that marks your job applications
  as "posting gone" when the original vacancy 404s. tests green, committed.
- the retention pruner got a dry-run mode. code done, NOT deployed yet.
- nothing has run against real data — that's the first job next session.

**new stuff this session:**
- **"vacancy lifecycle"** = new DB columns tracking whether the posting behind an
  application still exists (live → expired → gone).
- **Jobicy** = a remote-jobs API we added as a new job-feed provider.

next up: deploy the cron, watch one real run, then ship to the team.
```

Style rules for the TL;DR: bold the load-bearing nouns so they pop when skimming; expand every codename; no file paths (those live in the tables below); no hedging filler. Casual register is the point — but casual ≠ vague. Every line still has to be factually exact.

## The kick-off prompts — structure

Since 2026-09-07 an actionable handoff delivers **TWO kick-off blocks built from ONE agent roster**, each **at most three sentences**:

```
                 ┌─ A · /goal block ─────────────────────────────────────────────┐
  one roster ──► │  walk away. typed AFTER `/effort ultracode`. Haiku evaluator   │
  (step 4)       │  drives the turns until DONE or the next human gate.          │
                 └───────────────────────────────────────────────────────────────┘
                 ┌─ B · ultracode block ─────────────────────────────────────────┐
             ──► │  you stay and steer. ONE fan-out per paste. ends in front of  │
                 │  Al. the word `ultracode` is the per-turn switch.             │
                 └───────────────────────────────────────────────────────────────┘
```

Al's rule, in his words: "concise agent-driven prompts, at most 3 sentences; always the goal, how many agents and why, parallel or not, Fable 5.1 for the high thinking, Opus is less, the rest for the real things" (Al 2026-09-28: Fable is no longer used — Opus 5.5 is the coordinator now) — then, after the `/goal` investigation below: "update the skill to deliver both a prompt with goal and an ultracode prompt". The long orient-first TODO checklist that used to live here is retired — the ORDER of work lives in the handoff's §6 open items and (for builds) in `yaml/<build>.yaml`; the kick-offs point the coordinator at them and tell it who to launch.

### How the two switches actually work (RAN 2026-09-07, Claude Code 2.1.263 — re-check if this drifts)

```
 plain typed message with "ultracode" in it
   └─► keyword scan on the raw typed text → an attachment on THAT ONE MESSAGE
       ("opting this turn into multi-agent orchestration") → Workflow tool this turn only
 /goal <condition>
   └─► slash-command path: the attachment scan is SKIPPED (it only runs for input not starting with "/")
       the condition is injected as a META message ("A session-scoped Stop hook is now active…")
       after EVERY turn a Haiku evaluator reads the TRANSCRIPT ONLY: not yet met / met / impossible
       subagents still running → that turn's evaluation is skipped, check-in after 30 min
       no tool use for several turns → the loop stops, control returns to Al, goal stays set
 /effort ultracode
   └─► session state ultracode=true + xhigh effort → STANDING "Ultracode is on" reminder
       on every plain turn (full first, then sparse). This is what survives a /goal loop.
```

Evidence: every ultracode attachment in Al's transcripts sits on a plain message (round 4 twice, the 6-agent hero run) and none on a `/goal` line; headless `-p` never attaches at all; the binary's attachment loader gates on the input not starting with `/`, the `/goal` handler returns its condition as a meta message, and `/effort` lists `ultracode` as "xhigh effort + dynamic workflows". Consequences: **the word `ultracode` inside a `/goal` condition is inert** — never rely on it; the per-turn keyword covers ONE turn, so a `/goal` loop needs the standing mode from `/effort ultracode`; and the fan-out is asked for IN WORDS inside the condition ("run this through the Workflow tool: Launch N agents…"), which the Workflow tool accepts as an explicit ask. Other `/goal` facts: the condition caps at **4,000 characters**; `/goal` alone shows status, `/goal clear` removes it, `/clear` removes it, resume restores it; a good condition has ONE measurable end state, a STATED CHECK whose output lands in the transcript, the CONSTRAINTS that must hold, and a STOP CLAUSE. Goal turns run unattended only in auto mode. The 2026-09-07 ident handoff broke all of it at once (a 4370-char TODO checklist as the condition, refused by the cap, no provable DONE, no stop clause) — that is the "goal prompt is ass" Al reacted to. Sibling emitters that already do it right: `promptelings` (`done when:`), `build-overnight`.

It has **two modes** — pick based on whether the handoff leaves real work for the next session to EXECUTE:

- **Actionable mode** — open execution work (P1/P2 items the next session must DO). Deliver BOTH blocks, A then B, from the same roster. A is the default (`handoff-fresh` clipboards it); B is there for the session where Al stays. **Sub-case — nothing provable:** if no clause of A's DONE can be shown in the transcript (pure exploration, taste calls), deliver B only and say why in one line above it — a condition Haiku cannot judge just oscillates.
- **Informational mode** — a context snapshot with nothing queued (shipped, or pure investigation). One two-sentence block, no `/goal`, no `ultracode`, no agents. Do NOT fabricate work, agents or a DONE clause.

### Block A — `/goal` (walk away) — the three sentences

> **Binding (Al, 2026-11-15): the `/goal` condition says the literal words `done when:`**, followed by what must be TRUE at the end, said as an outcome: "done when it is clear how the app works on the first screen", "done when a sign-up cannot be lost", "done when the build is safe to put on a phone". Al: "not so concrete … more like done when this is clear, or safe, etc. cause otherwise its going to really be overly specific". Give the success criteria, not the steps (the idea credited to Andrej Karpathy: state what success looks like and let the agent loop until it is verified). So: one to three outcome clauses, each one checkable, with NO list of commands, files or exact outputs inside it; how to prove each clause is the agent's job, and it shows that proof in the transcript before it stops. A `done when:` that reads like a test script, or one nobody could check ("looks good"), is a defect. The same wording goes into any goal prompt this skill's siblings emit (`promptelings`, `build-overnight`, `handoff-fresh`).

```
 S1  GOAL + ORIENT   /goal <outcome> reaches <gate>: orient by reading <handoff> (+ yaml plan, resume
     + DONE          from `next`) and running its state-checks, done when: <observable end state>
                     proven by <command + expected output in the transcript>, then STOP for Al's OK
                     on <gate> or after <N> turns.
 S2  AGENTS          Run it through the Workflow tool: Launch <N> agents: <k> in parallel because
                     <disjoint files, no shared output>, <m> serial because <B consumes A's output>;
                     Opus 5.5 coordinates and verifies, Opus <judgment items>, Sonnet/Haiku <execution>.
 S3  RULES           Binding: <global rules by name>; <session guardrails>; decide, show, ship.
```

**S1** opens `/goal ` (no `ultracode` — inert there). The goal is the OUTCOME, then the orient pointer (handoff path, yaml `next`, state-checks), then the **`done when:` clause written for the Haiku evaluator**: an end state Claude's own output can DEMONSTRATE — a command that exits 0 with its output pasted, a file that exists with its size printed, a screenshot READ and judged in the transcript, a page opened. "The hero looks right" is not a condition. Close with the **stop clause**: the next HUMAN GATE ("then STOP for Al's OK on the draft") and a turn cap ("or after 40 turns"). A goal never runs PAST a human gate — carry it up to the first one; §6 lists the `/goal` line for each later stretch (the full render after the draft OK, the deploy after QA).

**S2** opens "Run it through the Workflow tool: Launch <N> agents" — the fan-out asked for in words, the count as a digit (step 6 greps for it), one clause per agent or group naming the item it owns, parallel vs serial stated with the reason, and the tiers named. The evaluator SKIPS turns while subagents run, so parallel fan-out is fine; it only defers judgment.

**S3** names the binding global rules from `~/.claude/CLAUDE.md` (QUALITY, LOGS, TDD, GITNEXUS, EVIDENCE, ONE-SHOT-DEBUGGER, DOCUMENTATION, NO DARK CODE, NEVER DELETE WITHOUT BACKUP — drop the ones that cannot apply), then the session guardrails (protected files, "another session owns X", "headless only", "no git"), and closes with "decide, show, ship." Constraints here double as the evaluator's must-not-change list.

### Block B — `ultracode` (you steer) — the three sentences

```
 S1  THIS TURN       ultracode: <outcome for THIS stretch>: orient by reading <handoff> (+ yaml plan,
                     resume from `next`) and running its state-checks, then <what lands in front of
                     Al: the two strongest tiles, the probe opened, the report> and stop for his call.
 S2  AGENTS          Launch <N> agents: <the subset this stretch needs, same reasons/tiers as A>;
                     shape: <pipeline / judge panel / adversarial verify / loop-until-dry>.
 S3  RULES           Binding: <global rules by name>; <session guardrails>.
```

**S1** opens with the bare word `ultracode` (the keyword scan needs it in the typed text) and covers ONE turn's worth: the first stretch of the same work, ending in something Al looks at. No DONE, no turn cap — the turn ending IS the gate. **S2** is the roster subset this stretch needs, plus the verification shape from the workflow reference (adversarial refuters for findings, a judge panel for choices, loop-until-dry for discovery). **S3** as in A, minus "decide, show, ship" — Al is in the room.

### The roster (shared by both blocks)

- **Count** = one worker per independent open item that needs hands, plus one reviewer per code-shipping worker (or one gate reviewer for the set). The coordinator is the session itself and is NOT counted. If you cannot say WHY an agent exists, it does not get launched. State the number as a digit.
- **Parallel or serial** = parallel when the items touch disjoint files/areas and neither consumes the other's output; serial when one does. Say which agents are which — "in parallel where possible" is not an answer.
- **Model tiers** (global CLAUDE.md § ORCHESTRATION; the `Agent` tool's `model` option takes `fable`/`opus`/`sonnet`/`haiku`):
  - **Opus 5.5** = the high-thinking seat: coordinates, plans, judges, reads the evidence itself (tiles, frames, diffs, logs), adversarially re-runs every green report, synthesizes. Never grinds execution.
  - **Opus** = one notch down: judgment-heavy worker tasks — extractions, refactors, cross-file features, core logic with tests.
  - **Sonnet** = the real work: standard patches, reviews, research, browser QA.
  - **Haiku** = the real work, mechanical: renames, lookups, tripwires, encodes, exports.

Skill names (`/qa`, `/one-shot-debugger`, `/sync`) still belong in the blocks when they are load-bearing — inside S1's DONE clause or S2's agent clauses, not in a checklist.

**Hard limits:** ≤ 3 sentences per block; A ≤ 4000 characters (the `/goal` cap — hard), B has no cap but keep both ≤ 1800. Avoid "e.g." and "..." inside a block — the sentence counter in step 6 reads `.` + whitespace as a sentence end.

> **Compatibility (do not break):** `handoff-fresh` extracts block A from the `KICK-OFF PROMPT A` box to the `KICK-OFF PROMPT B` box, and block B from its box to end of file, dropping everything through each box's first `---` rule; an informational handoff keeps a single `KICK-OFF PROMPT` box. Bodies are RAW (not fenced). Block A opens `/goal `, block B opens `ultracode `, informational opens "Context handoff from a previous session". If you change any header or opening, update `handoff-fresh` too.

### Actionable template (replace `<>` placeholders — three sentences per block, no more)

```
╔══════════════════════════════════════════════════════════════════╗
║        KICK-OFF PROMPT A · /goal · walk away                     ║
╚══════════════════════════════════════════════════════════════════╝

In the new session type `/effort ultracode` first (standing mode: xhigh effort + workflows on every turn), then paste:

---

/goal <one-line OUTCOME> reaches <the next human gate>: orient first by reading .handoffs/HANDOFF_<date>_<HHMM>_<slug>.md<, and yaml/<build>.yaml (resume from `next`)> and running its state-check commands, done when: <observable end state> proven by <command exits 0 with output pasted / file exists with size printed / screenshot read and judged in the transcript / page open at <url>>, then STOP for Al's OK on <gate> or after <N> turns. Run it through the Workflow tool: Launch <N> agents: <k> in parallel because <they touch disjoint files> (<tier: item>, <tier: item>), then <m> serial because <each consumes the previous output> (<tier: item> → <tier reviewer: suite + mutations> → <tier: item>); Opus 5.5 coordinates, reads the evidence itself and adversarially re-runs every green report, Opus takes <the judgment items>, Sonnet/Haiku take <the real execution: patches, reviews, QA, encodes>. Binding: QUALITY, LOGS, TDD, <GITNEXUS,> EVIDENCE (RAN vs READ), ONE-SHOT-DEBUGGER, NO DARK CODE, NEVER DELETE WITHOUT BACKUP; <session guardrails: protected files, other-session ownership, headless-only, no git>; <Al gives no more guidance,> decide, show, ship.

╔══════════════════════════════════════════════════════════════════╗
║        KICK-OFF PROMPT B · ultracode · you steer                 ║
╚══════════════════════════════════════════════════════════════════╝

Paste when you are staying in the loop — one fan-out per paste, it ends in front of you:

---

ultracode: <outcome for THIS stretch>: orient first by reading .handoffs/HANDOFF_<date>_<HHMM>_<slug>.md<, and yaml/<build>.yaml (resume from `next`)> and running its state-check commands, then <what lands in front of Al: the two strongest tiles, the probe opened in the browser, the report> and stop for his call. Launch <N> agents: <k> in parallel because <disjoint files> (<tier: item>, <tier: item>), then <m> serial because <it judges their output> (<tier reviewer: refute X>); shape: <pipeline / judge panel / adversarial verify / loop-until-dry>; Opus 5.5 coordinates and reads the evidence itself, Opus <judgment items>, Sonnet/Haiku <execution>. Binding: QUALITY, LOGS, TDD, <GITNEXUS,> EVIDENCE (RAN vs READ), ONE-SHOT-DEBUGGER, NO DARK CODE, NEVER DELETE WITHOUT BACKUP; <session guardrails>.
```

### Worked example (real — 2026-09-07, 99six ident round 5)

Block A, the goal up to the first human gate:

```
/goal round 5 of the 99six master ident ("the fountain resolves into the mark") reaches its first human gate: orient first by reading .handoffs/HANDOFF_2026-09-07_2150_ident-round5-cascade-to-mark.md and yaml/ident-animation.yaml (resume from `next`, P6.T2) and running the state-check commands, done when: the cheap cut probe studio/renders/ident_probe/round5-cut/cut.webm exists (size printed) AND the quarter-res draft loop is rendered with ident_checks exiting 0 on its frames (output pasted) AND its eight witness frames are read and judged in the transcript AND the page is open at http://localhost:5310/?hero=ident&draft=1, then STOP for Al's OK on the draft (the full render is the next goal, listed in §6) or after 40 turns. Run it through the Workflow tool: Launch 5 agents: 2 in parallel because they share no files (build-planner authoring yaml/site-launch.yaml from the handoff's P0 survey, Opus worker building the cheap cut animation first), then 3 serial because each consumes the previous output (Opus clock v2 with TDD → Sonnet reviewer running the suite plus mutations → Opus build v2 with checks 1-12); Opus 5.5 coordinates, reads every probe tile and witness frame itself and re-runs every green report, Sonnet/Haiku take the encode, hits export and short Playwright QA calls. Binding: QUALITY, LOGS, TDD, EVIDENCE, ONE-SHOT-DEBUGGER, NO DARK CODE, NEVER DELETE WITHOUT BACKUP; Blender headless only, never write studio/99six-studio.blend, studio/variants/final.blend or stream.blend, the fountain stays the default hero, nothing glows, no git; Al gives no more guidance, so decide, show, ship.
```

Block B, the first stretch with Al in the room:

```
ultracode: get round 5 of the 99six master ident ("the fountain resolves into the mark") to its first look: orient first by reading .handoffs/HANDOFF_2026-09-07_2150_ident-round5-cascade-to-mark.md and yaml/ident-animation.yaml (resume from `next`, P6.T2) and running the state-check commands, then bring back the two strongest probe tiles or mockups and the cheap cut probe studio/renders/ident_probe/round5-cut/cut.webm opened in the browser, and stop for Al's call before the clock. Launch 3 agents: 2 in parallel because they share no files (build-planner authoring yaml/site-launch.yaml from the handoff's P0 survey, Opus worker building the cheap cut animation with the volume and manifold asserts), then 1 serial because it judges their output (Sonnet reviewer refuting the cut probe: solid discs, janky rims, boolean no-ops); shape: adversarial verify; Opus 5.5 coordinates and reads every tile, mockup and frame itself, Sonnet/Haiku take the encode and the browser open. Binding: QUALITY, LOGS, TDD, EVIDENCE, ONE-SHOT-DEBUGGER, NO DARK CODE, NEVER DELETE WITHOUT BACKUP; Blender headless only, never write studio/99six-studio.blend, studio/variants/final.blend or stream.blend, nothing glows, no git.
```

Both three sentences (measure with the step-6 check); A's every DONE clause is something the transcript can show and it stops at the gate; B is one turn's fan-out that ends in front of Al; the §6 entry after A's gate reads `/goal the full round-5 render ships: done when: ident_render_all.sh 48 3 completes, ident_checks exits 0, the loop is encoded and --export-hits written, HERO_REPORT round 5 exists and http://localhost:5310/?hero=ident is open, or stop after 40 turns` — same S2/S3.

### Informational template (nothing queued to execute — two sentences, one block)

```
╔══════════════════════════════════════════════════════════════════╗
║                    KICK-OFF PROMPT                               ║
╚══════════════════════════════════════════════════════════════════╝

Paste this into the new Claude session:

---

Context handoff from a previous session: read .handoffs/HANDOFF_<date>_<HHMM>_<slug>.md first for the full state, nothing is queued to execute, and if you do resume work confirm state with its §<n> state-check commands before touching anything. Binding rules from ~/.claude/CLAUDE.md auto-apply: QUALITY, LOGS, TDD, GITNEXUS, ONE-SHOT-DEBUGGER, DOCUMENTATION, NO DARK CODE, NEVER DELETE.
```

## YAML execution plan (multi-phase orchestrated builds)

When the handoff hands off a **multi-phase orchestrated build** (a feature/refactor that will run the orchestrate → implement → review → qa loop across several phases), the TODO must NOT live only in this markdown or in Claude's memory — it must be backed by a **tracked YAML execution plan file** at `yaml/<build>.yaml` (schema + discipline in the `orchestrate` skill). The markdown handoff is the human-facing orientation + brainrot recap; the YAML plan is the machine-checkable **source of truth** for phase/task status. This is what makes "we got bamboozled and never actually finished, and nothing recorded it" impossible — phase status lives in git, not in a cleared conversation.

Rules:
- If the queued work is multi-phase and no plan file exists yet, **GENERATE it as part of the handoff** (goal, phases, tasks, dependencies, per-task review/qa gates, `next`) and `git add` it so it's TRACKED.
- The handoff body **references the plan file by path** — it does NOT duplicate the full task list into markdown (the YAML is canonical; the markdown's "open items" can summarize, but the plan drives execution).
- Each kick-off block's FIRST orient instruction reads the plan file, and block A's `/goal` condition (after `/effort ultracode`) or block B's `ultracode` opening plus S2's roster IS the ORCHESTRATION LOOP call; the fresh session **resumes from the plan's `next`** and updates task status in the file as it goes.
- **Bidirectional pointer + handoff TRAIL (auto-refresh, never replace):** the handoff names its plan file, and the plan records the handoff CUMULATIVELY via two fields: `handoff:` = the LATEST doc (string — what a resuming conductor reads first), and `handoff_history:` = the full trail, NEWEST FIRST. On EVERY handoff bound to a plan: (1) set `handoff:` to the new doc path, (2) PREPEND the same path to `handoff_history:` (create the list on first use, seeding it with any pre-existing `handoff:` value so no pointer is lost). Never drop earlier entries — a build 3 sessions deep keeps all 3 docs stacked on top of each other, so the tracked yaml carries its whole session lineage. The `date_time_slug` filenames alone read as a build timeline even where the gitignored `.handoffs/` files are absent (other machines, cleanups).
- **Multi-project awareness:** before writing the handoff, scan `yaml/*.yaml` for other ACTIVE builds (`status` != `done`). If one shares files/areas/stations/endpoints with this session's work, note it in the handoff AND in the plan's `cross_impact:` — the next session may be a different Claude instance on a different branch/worktree, and it must coordinate, not collide.
- Single-fix, quick, or investigation-only handoffs do NOT need a YAML plan — this is only for multi-phase orchestrated builds.

## Workflow

1. **Survey the session.** Mentally walk the conversation: what was investigated, what was decided, what code was written, what was committed/pushed, what was tested, what is unresolved.

2. **Identify the open items.** For each:
   - Is this validated end-to-end? If no → P1.
   - Is this a known gap I created or noticed but didn't fix? → P2.
   - Is this a bigger structural concern that should not be lost? → P3.

3. **Pick the state-check commands.** What 1-3 bash commands would a fresh session run to confirm the working state matches what the handoff says? Usually `git status`, `git log -5`, `python3 -m py_compile X`, or a domain-specific verification.

4. **Decide the kick-off mode, then derive the agent roster.** First: does the handoff leave work to EXECUTE next session? If yes → **actionable mode** (TWO blocks from ONE roster: A `/goal` for walking away, B `ultracode` for steering; three sentences each; B alone only when nothing in A's DONE can be proven in the transcript). If it's a done/shipped or investigation-only snapshot → **informational mode** (two sentences, no `/goal`, no `ultracode`). In actionable mode build the roster ONCE before writing either block, from the P1/P2 items:
   - every open item that needs hands → one worker, tiered (Opus = judgment / Sonnet = standard / Haiku = mechanical)
   - one reviewer per code-shipping worker, or one gate reviewer for the set (Sonnet unless the review needs judgment)
   - group them: parallel = disjoint files and no shared output; serial = consumes an earlier result
   - N = the roster's length; the coordinator (Opus 5.5, the session itself) is not in it
   Then note the load-bearing skills the coordinator must fire and where they go in the sentences:
   - In-flight bug → `/one-shot-debugger` (Phase 5 Validate) in S1's finish line
   - Code applied but not committed → `/qa` then commit
   - Ready to deploy → `/qa` then `/sync` or `/pr`
   - Fresh feature work → `/feature-dev` or `/gsd-plan-phase`

5. **Write the file.** Use the section order above. Keep the kick-off prompt visually delimited so the user copies the right block. Stamp it with date **and time** — run `date "+%Y-%m-%d_%H%M"` to get the timestamp — plus the MANDATORY descriptive session title (derive one from the session's dominant work if none exists), in BOTH the filename and the H1 title, so multiple same-day handoffs never look identical. Write the **TL;DR last, place it first**: draft sections 3-10, then distill them into the brainrot recap — that way the TL;DR summarizes what the handoff actually says instead of what you remember. Write it to `.handoffs/` (create the folder if it does not exist). Ensure `.handoffs/` is listed in the project's `.gitignore` — append it if missing — so handoffs never clutter git or the repo tree.

6. **Verify both kick-off blocks (mandatory gate).** Extract them exactly the way `handoff-fresh` does and check the limits — this is what stops a `/goal`-refused, unjudgeable or agent-less kick-off from becoming the only surviving record:

   ```bash
   HANDOFF_FILE=".handoffs/<the file you just wrote>"
   A=$(awk '/KICK-OFF PROMPT A/{f=1} f&&/KICK-OFF PROMPT B/{exit} f' "$HANDOFF_FILE" | sed '1,/^---$/d' | sed '/^╔/,$d')
   B=$(awk '/KICK-OFF PROMPT B/{f=1} f' "$HANDOFF_FILE" | sed '1,/^---$/d')
   for blk in A B; do
     if [ "$blk" = A ]; then BODY="$A"; else BODY="$B"; fi
     echo "== block $blk"
     printf '%s\n' "$BODY" | grep -m1 -v '^$' | cut -c1-10                 # A → "/goal ", B → "ultracode:"
     printf '%s\n' "$BODY" | wc -c                                         # A ≤ 4000 HARD (the /goal cap); both aim ≤ 1800
     printf '%s\n' "$BODY" | grep -oE '[.!?]([[:space:]]|$)' | wc -l       # ≤ 3 each
     printf '%s\n' "$BODY" | grep -ciE 'launch [0-9]+ agents?'             # 1 each
     printf '%s\n' "$BODY" | grep -cE 'Opus 5\.5'                         # 1 each
   done
   printf '%s\n' "$A" | grep -ciE 'done when:'                                  # A → 1 (the evaluator's stop test)
   printf '%s\n' "$A" | grep -ciE 'stop (for|at|after)'                    # A → ≥ 1 (human gate and/or turn cap)
   printf '%s\n' "$A" | grep -ci 'ultracode'                               # A → 0 (inert inside /goal; standing mode comes from /effort ultracode)
   printf '%s\n' "$A" | grep -ci 'workflow tool'                           # A → 1 (the fan-out asked for in words)
   ```

   Any miss → rewrite the block and re-run. Paste the numbers in your closing message (RAN, not READ).

7. **OPEN the handoff. Always, without being asked.** The moment the file is written, run:

   ```bash
   open "<pad naar het handoff-bestand>"
   ```

   Not optional, not "if the user wants it". Al asked for this on 2026-08-19: a handoff
   he has to go find is a handoff he reads later, and "later" is after the context is
   already cleared. Opening it puts the document in front of him while the session that
   produced it is still on screen, so he can spot a wrong TL;DR *before* it becomes the
   only surviving record.

   Open the file itself — not the folder, not a preview in the terminal. If `open`
   fails (headless, no default app), say so in one line and print the absolute path
   instead; never silently skip it.

8. **Tell the user the handoff exists.** Brief message: filename + how to use (paste the kick-off section into new session). Don't re-summarize the whole handoff content — that's redundant since they have it as a file.

## Style notes

- **Be specific about file paths**: `sales_dashboard/api/eindafrekening_api.py`, not "the API file". Next session reads paths literally.
- **Use tables** for "what was done" and "files touched". Easier to scan than prose.
- **Quote the git status output** in state-check section so user can compare easily.
- **Don't editorialize the work.** "Atomic generate flow applied" is enough. "Atomic generate flow brilliantly designed and beautifully applied" is noise.
- **Reference binding rules by NAME** (QUALITY, LOGS, TDD, etc.) so the next session recognizes them from `~/.claude/CLAUDE.md`.

## Anti-patterns

- ❌ A bare `# Session Handoff · <date>` H1 or a slug-less filename — the descriptive session title is mandatory in BOTH; derive one if none exists
- ❌ Skipping the ⚡ TL;DR, or writing it in report-speak ("Implemented migration 157 per spec") instead of the brainrot register — it's for the human, not the next Claude
- ❌ A TL;DR that name-drops a new concept/codename without its one-sentence plain explanation
- ❌ A TL;DR that reads "all green" while the "NOT yet validated" section is non-empty
- ❌ Writing the handoff to the project root or into `docs/` — it goes in `.handoffs/` (gitignored) so it never clutters the repo
- ❌ Listing only what's done without a "not yet validated" gap — fresh session would assume green
- ❌ A kick-off that says "continue where we left off" — S1 names the OUTCOME and the finish line, S2 names the roster
- ❌ Only one kick-off block in an actionable handoff, block A opening with anything but `/goal `, block B with anything but `ultracode` — or either block used in an informational handoff (agents and a DONE fabricated for work that does not exist)
- ❌ The word `ultracode` inside the `/goal` condition, or relying on it — it is INERT there (RAN 2026-09-07: the keyword scan is skipped for slash-command input); standing mode comes from `/effort ultracode`, and the fan-out is asked for in words ("run it through the Workflow tool")
- ❌ Blocks A and B with different rosters for the same stretch — B may be the SUBSET for one turn, never a different plan
- ❌ A `/goal` condition with no `done when:` the transcript can show ("the hero looks right", "code is clean") or no stop clause — Haiku cannot judge taste, and a goal without a gate blows straight past the point where Al wanted to look (the 2026-09-07 "goal prompt is ass")
- ❌ A goal that runs PAST a human gate — carry the goal up to the first gate; §6 lists the `/goal` line for each later stretch
- ❌ A kick-off longer than three sentences, or one carrying a TODO checklist — the order lives in §6 / the yaml plan; the kick-off points at them (the 2026-09-07 checklist kick-off hit 4370 chars and `/goal` refused it)
- ❌ "Launch some agents" / "parallelise where possible" — S2 states a digit, a reason per agent, and which are parallel vs serial
- ❌ No model tiers, or Opus 5.5 assigned to grunt work — Opus 5.5 is the high-thinking seat, Opus one notch down, Sonnet/Haiku do the real execution
- ❌ Duplicating content between the handoff and the kick-off (kick-off should REFERENCE the handoff file)
- ❌ Forgetting the load-bearing skill invocations (`/qa`, `/one-shot-debugger`, etc.) — they go inside S1/S2, not in a list
- ❌ Burying the kick-off prompt in the middle of the doc — it must be visually delimited at the end
- ❌ Writing a handoff for trivial sessions where the user could just remember the next step
- ❌ Overwriting a plan's `handoff:` pointer without PREPENDING the previous value to `handoff_history:` — replacing the pointer erases the build's session trail

## What good output looks like

A handoff document is good when the user can:

0. Read the ⚡ TL;DR alone and know what happened, what's shaky, what's next — including any new concepts — without opening a single file
1. Close the current session without anxiety about losing state
2. Open a fresh session, paste the kick-off prompt
3. The new session reads the handoff file as its first action
4. The new session is in standing ultracode mode (`/effort ultracode`, block A) or got the per-turn keyword (block B), launches exactly the agents S2 named (count, tiers, parallel/serial), and under A the `/goal` evaluator can read the DONE clause off the transcript and stop at the human gate Al asked for
5. Binding global rules are honored from turn 1 in the new session
6. Within 2-3 turns, the new session has caught up and is delivering value

If any of those break, the handoff was incomplete.
