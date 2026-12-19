// plan.schema.mjs — the CANONICAL schema for yaml/<build>.yaml execution plans.
//
// This Zod schema is the SINGLE SOURCE OF TRUTH for the structure + invariants of a build
// plan. Human-readable skill guidance may mirror THIS; when prose and schema disagree, this file
// wins (it is machine-checkable, the prose is not). Yamler validates authored/refined plans against
// this before review; `build-conductor` validates any approved plan on load, regardless of author.
//
// The plan is DATA (YAML), not code — durable, diffable, safely LLM-mutable. This schema is
// the ENFORCEMENT layer over that data: a fixed core (never rename these fields) + an
// `extensions` escape hatch for build-specific data.
//
// Run: node validate-plan.mjs <path-to-yaml>   (see README.md; needs `npm install` once)

import { z } from 'zod';

// ── Enumerations (the status vocabularies the loop reads/writes) ──────────────
export const BuildStatus = z.enum(['not_started', 'in_progress', 'blocked', 'done']);
// `descoped` = DELIBERATELY not being done, decision recorded. A TERMINAL state, like done: it
// closes the item rather than parking it. Added 2026-07-30 because two real plans were using a
// wrong-but-nearest value to say exactly this — findwork-direction-tiering P6.T2 sat at `blocked`
// when its premise had been REFUTED by ground truth and superseded, and findwork-discovery-funnel
// P6 sat at `not_started` when it had been descoped at a gate that explicitly sanctions descoping.
// Neither was blocked and neither was pending, so any closure check had to nag forever about work
// nobody intended to do. Put the REASON in the status comment or the gate; the enum only records
// that the decision was made.
export const PhaseStatus = z.enum(['not_started', 'in_progress', 'review', 'qa', 'done', 'blocked', 'descoped']);
export const TaskStatus = z.enum(['todo', 'in_progress', 'review', 'qa', 'done', 'blocked', 'descoped']);

/** Terminal states — an item here is CLOSED and never blocks its parent from closing. */
export const TERMINAL_ITEM_STATES = new Set(['done', 'descoped']);
export const ReviewStatus = z.enum(['pending', 'pass', 'changes_requested']);
export const QaStatus = z.enum(['pending', 'pass', 'fail']);

// owner = who executes: the coordinator, or a worker at a model tier (opus/sonnet/haiku).
export const Owner = z
  .string()
  .regex(/^(coordinator|worker:(opus|sonnet|haiku))$/, "owner must be 'coordinator' or 'worker:opus|sonnet|haiku'");

const TaskId = z.string().regex(/^P\d+\.T\d+[a-z]?$/, "task id must look like 'P1.T2'");

// ── Document kind ─────────────────────────────────────────────────────────────
// `yaml/` holds a few documents that are NOT build plans and never were — a compiled cross-build
// board, a stripped archive. Validating those against PlanSchema produced a stack of confident
// "violations" for files that were never meant to satisfy it, which trains people to ignore the
// validator. `kind:` lets a document SAY what it is, in the file, instead of the tool guessing
// from a filename or from which required fields happen to be missing.
//
// Absent `kind:` means `build_plan`, so every plan written before this existed keeps validating
// unchanged. An UNRECOGNISED kind returns null rather than defaulting — a typo like `kind: bord`
// must not exempt a real plan from validation.
export const DOC_KINDS = new Set(['build_plan', 'board', 'archive']);
export const DocKind = z.enum(['build_plan', 'board', 'archive']);

/** @returns {'build_plan'|'board'|'archive'|null} the doc's kind, or null if it states an unknown one. */
export function readKind(doc) {
  const k = doc?.kind;
  if (k === undefined || k === null) return 'build_plan';
  return DOC_KINDS.has(String(k)) ? String(k) : null;
}

// The ONLY legal non-id value for `next:` — a build with nothing left to do. Case-insensitive
// because authors will not remember; whitespace-trimmed for the same reason. Deliberately ONE
// WORD: prose must still fail, or the field stops being machine-readable at all.
const NEXT_NONE = /^none$/i;
export const isNextNone = (next) => typeof next === 'string' && NEXT_NONE.test(next.trim());

// ── Task ──────────────────────────────────────────────────────────────────────
export const Task = z
  .object({
    id: TaskId,
    title: z.string().min(1),
    status: TaskStatus,
    dependencies: z.array(TaskId).default([]),
    owner: Owner,
    // Al's ruling 2026-08-25: een plan dat WAT zegt maar niet WIE en MET WELKE SKILLS is
    // een half plan. De conductor verzint anders per taak de bezetting, en de skills die
    // de bindende disciplines dragen worden uit het hoofd aangeroepen in plaats van uit
    // het plan — precies waar ze onder druk overgeslagen worden.
    agents: z.array(z.object({
      role: z.string().min(1, 'agents[].role is REQUIRED (implement | review | qa | research | migrate)'),
      agent: z.string().min(1, 'agents[].agent is REQUIRED (tier of naam van de agent)'),
    }).strict()).min(1, 'agents is REQUIRED and must name at least one participant'),
    skills: z.array(z.string().min(1))
      .min(1, 'skills is REQUIRED and non-empty — de skills die deze taak MOET aanroepen'),
    acceptance: z.string().min(1, 'acceptance is REQUIRED and must be a testable definition of done'),
    review: ReviewStatus.default('pending'),
    qa: QaStatus.default('pending'),
    notes: z.string().optional(),
  })
  // The load-bearing invariant: a task is `done` ONLY after review:pass AND qa:pass.
  .refine((t) => t.status !== 'done' || (t.review === 'pass' && t.qa === 'pass'), {
    message: "a 'done' task MUST have review:pass AND qa:pass",
    path: ['status'],
  });

// ── Phase ─────────────────────────────────────────────────────────────────────
/**
 * One agent's declared claim on part of this build.
 *
 * WHAT THIS IS FOR. Before 2026-08-22 the only occupancy signal was a prose `CONDUCTOR ACTIVE`
 * line in `log:`. That answers "is somebody on this build" and cannot answer either of the two
 * questions a colliding agent actually has: WHICH FILES are claimed, and WHO DO I CALL. So a
 * second agent had to read every plan, interpret prose, and fall back to mtime forensics. This
 * makes the claim greppable by path and addressable by name.
 *
 * ⚠️ THIS IS NOT A PROOF OF LIFE, AND MUST NEVER BE TREATED AS ONE. A shared usage limit orphans
 * many leases at once, and a killed session never gets to withdraw its claim. `surface` is the
 * arbiter: take the MAX mtime across those paths and judge liveness on that. This block only tells
 * you who to talk to if they turn out to be alive.
 *
 * THERE IS DELIBERATELY NO `heartbeat` FIELD. A heartbeat is one more thing that lies after an
 * involuntary kill, and it would compete with mtime for the same job. One arbiter, and it is the
 * filesystem.
 *
 * `agent` IS BEST-EFFORT. Session names churn — measured 2026-08-22, a peer session's name changed
 * inside sixty seconds. Resolve it with ListAgents before trusting it; if it no longer resolves,
 * fall back to writing a collision flag into this plan's `log:`, which is the channel a conductor
 * reads on resume regardless of who is awake.
 */
export const ActiveWork = z
  .object({
    // Task id being worked (`P1.T2`), or a short label for work with no task of its own
    // (`survey`, `spec`, `review`) — a spec-phase effort still occupies files.
    task: z.string().min(1),
    // The SendMessage address. Best-effort; see the docblock.
    agent: z.string().min(1),
    // Short stable-ish session ref (the bracketed id ListAgents prints), so a churned name can
    // still be matched back to a session.
    session: z.string().optional(),
    claimed_at: z.string().min(1),
    // THE FILES OR DIRECTORIES CLAIMED. Required, and required to be non-empty: a claim that
    // names no surface cannot be checked by anyone and is worse than no claim, because it reads
    // as diligence while telling a colliding agent nothing.
    surface: z.array(z.string().min(1)).min(1, 'a claim must name the files it covers'),
    // One line: what is being done to that surface. Lets a peer judge whether it actually
    // conflicts, instead of backing off from any overlap.
    intent: z.string().min(1),
  })
  .strict();

export const Phase = z.object({
  id: z.string().regex(/^P\d+$/, "phase id must look like 'P1'"),
  title: z.string().min(1),
  status: PhaseStatus,
  gate: z.string().min(1, 'every phase needs a real gate (what must be true to close it)'),
  coordinator: z.string().min(1, 'coordinator is REQUIRED — wie deze fase dispatcht en de gate omzet'),
  gate_reviewer: z.string().min(1, 'gate_reviewer is REQUIRED — de onafhankelijke controle op de gate'),
  tasks: z.array(Task).min(1, 'a phase needs at least one task'),
}).refine((ph) => ph.coordinator !== ph.gate_reviewer, {
  message: 'gate_reviewer moet iemand anders zijn dan coordinator — een uitvoerder die zijn '
         + 'eigen gate verifieert is precies de fout die deze regel moet voorkomen',
  path: ['gate_reviewer'],
});

// ── The plan ────────────────────────────────────────────────────────────────────
export const PlanSchema = z
  .object({
    // Provenance / identity (REQUIRED core)
    schema_version: z.number().int().positive().default(1), // optional in old plans; planner writes it going forward
    // What sort of document this is. Absent = build_plan, so pre-existing plans are unaffected.
    // Non-plan docs in yaml/ (boards, archives) declare themselves and are skipped by the CLI
    // rather than reported as a pile of violations they were never meant to satisfy.
    kind: DocKind.default('build_plan'),
    project: z.string().min(1),
    goal: z.string().min(1),
    status: BuildStatus,
    // Either a real task id, or the literal `none` for a build with nothing left to do.
    // Checked in superRefine. `none` exists because requiring an id UNCONDITIONALLY left a
    // finished build no legal way to say "nothing next", so authors invented prose in a
    // machine-read field (`next: DONE`, `next: "— BUILD COMPLETE (...)"` — three plans, three
    // different inventions, same missing value). See NEXT_NONE below.
    next: z.string(),

    // Coordination + routing (optional core)
    branch: z.string().optional(),
    handoff: z.string().optional(), // the LATEST handoff doc bound to this build (bidirectional pointer)
    // Full handoff trail, NEWEST FIRST — the session-handoff skill PREPENDS on every handoff
    // (its "bidirectional pointer + handoff TRAIL" rule, added 2026-07-16). Core, not an
    // extension: it pairs with `handoff` above so a plan carries its whole session lineage.
    handoff_history: z.array(z.string()).optional(),
    methodology: z.array(z.string()).optional(),
    dependencies: z.array(z.string()).default([]), // other yaml/*.yaml this build depends on
    impacts: z.array(z.string()).default([]), // other yaml/*.yaml this build affects
    blocked: z.array(z.any()).default([]),

    // Context (optional core) — BLESSED from the resume-editor.yaml precedent so top-level
    // reusable/missing are conformant, not drift.
    reusable: z.array(z.string()).optional(),
    missing: z.array(z.string()).optional(),

    // The work (REQUIRED core)
    phases: z.array(Phase).min(1, 'a plan needs at least one phase'),

    // Live occupancy (optional core) — who is on this build right now, and which files they hold.
    // Core rather than an extension for the same reason `handoff_history` is: every parser and
    // every conductor needs to read it, and a build-specific shape would defeat the point.
    // Absent means "nobody has declared a claim", which is NOT the same as "nobody is working" —
    // check mtimes before concluding a build is free.
    active_work: z.array(ActiveWork).optional(),

    // Progress trail (optional core)
    completed: z.array(z.string()).optional(),
    log: z.array(z.string()).optional(),
    created: z.string().optional(),

    // Build-specific escape hatch — anything NOT in the core lives here (never invent new
    // top-level fields; add them under extensions so every parser still handles the plan).
    extensions: z.record(z.string(), z.any()).optional(),
  })
  .strict() // reject unknown top-level keys — that is the anti-drift guarantee
  .superRefine((plan, ctx) => {
    const ids = new Set(plan.phases.flatMap((p) => p.tasks.map((t) => t.id)));
    if (plan.next && !isNextNone(plan.next) && !ids.has(plan.next)) {
      ctx.addIssue({
        code: 'custom',
        path: ['next'],
        message: `next '${plan.next}' is neither a task id in any phase nor the literal 'none'`,
      });
    }
    // Duplicate task ids across the whole plan would make `next`/dependencies ambiguous.
    const seen = new Set();
    for (const p of plan.phases) {
      for (const t of p.tasks) {
        if (seen.has(t.id)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['phases'], message: `duplicate task id '${t.id}'` });
        }
        seen.add(t.id);
      }
    }

    // ── Follow-up ledger invariant (the anti-"skipped bug" backstop, 2026-07-17) ──
    // A build cannot claim `status: done` while a HIGH-risk follow-up is still OPEN.
    // Follow-ups live under extensions.followups (free-form by design). Each one MAY carry a
    // machine-readable `state:` field — one of open | in_triage | resolved | deferred |
    // wont_fix — DISTINCT from its free-text `status:` narrative. We check the ENUM, never the
    // prose (keyword-sniffing a narrative gives false passes: any status that merely mentions
    // "fixed"/"resolved" would read closed). At `status: done`, every HIGH-risk follow-up must
    // have state ∈ {resolved, deferred, wont_fix}; a HIGH follow-up with state open/in_triage —
    // or with NO `state:` field at all — fails validation. This is the exact backstop for the
    // failure that motivated it: a bug reported INTO the plan mid-build (Al's presets report)
    // was triaged + fixed, but its FU was never reconciled to a terminal state, so it read as
    // skipped though the work shipped. The `log:` records the EVENT; `state:` records the STATE;
    // this check makes STATE machine-verified before a build may call itself done.
    const TERMINAL_STATES = new Set(['resolved', 'deferred', 'wont_fix']);
    const KNOWN_STATES = new Set(['open', 'in_triage', 'resolved', 'deferred', 'wont_fix']);
    const fus = Array.isArray(plan.extensions?.followups) ? plan.extensions.followups : [];
    for (const fu of fus) {
      const state = fu?.state;
      if (state !== undefined && !KNOWN_STATES.has(String(state))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['extensions', 'followups'],
          message: `follow-up '${fu?.id || '(unnamed)'}' has unknown state '${state}' (expected one of ${[...KNOWN_STATES].join(', ')})`,
        });
      }
    }
    if (plan.status === 'done') {
      for (const fu of fus) {
        if (String(fu?.risk || '').toLowerCase() !== 'high') continue;
        if (!TERMINAL_STATES.has(String(fu?.state))) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['extensions', 'followups'],
            message: `build is 'done' but HIGH-risk follow-up '${fu?.id || '(unnamed)'}' is not in a terminal state (state='${fu?.state ?? '(missing)'}'). Set state: resolved|deferred|wont_fix (and write the reason into its status) before flipping the plan done.`,
          });
        }
      }
    }
  });

// ── LAYER 2: state consistency (does the plan agree with ITSELF?) ─────────────
//
// DELIBERATELY NOT part of PlanSchema, and the separation is load-bearing.
//
// `build-conductor` refuses to execute a plan that fails validation. Rollup drift — a phase left
// at `not_started` while every task under it is `done`, a header still saying `in_progress` after
// the last phase closed — is stale BOOKKEEPING, not a malformed plan. The conductor can execute
// such a plan perfectly well, and the conductor is precisely who should FIX it. Folding these
// rules into PlanSchema would therefore halt every live session whose plan had drifted (measured
// 2026-07-30: 12 of 31 umon plans), which is a worse failure than the drift.
//
// So: Layer 1 answers "is this a well-formed plan?" and stays a hard error. Layer 2 answers "does
// it agree with itself?" and is advisory — the CLI reports it with a distinct exit code (3), and
// `--strict` promotes it for anyone who wants it fatal (a pre-commit hook, say).
//
// WHY THESE SEVEN: each corresponds to an observed real drift, not a hypothetical.
//   C2 — skill-intelligence-enrichment-loop read `in_progress`/`next: P4.T3` for four days after
//        its P4 gate was MET and its commits were pushed. The old validator passed it silently.
//   C4 — findwork-vacancy-enrichment had every task under P1/P2/P3 at `done` with evidence while
//        the PHASE rollup still said `planned`, so the build read 1/4 when it was 4/4.
//   C5 — eight `done` plans still pointed `next:` at a real task, so each looked resumable.
//
// A phase at review/qa/blocked with all tasks done is the DESIGNED way to say "code complete,
// gate held" (skill-depth-verification P3 holds for Al's visual OK). C4 must not punish that, or
// the check would penalise the honest state and push people to lie instead.

/** Phase states that legitimately mean "tasks are done, the phase is not closed yet". */
const PHASE_GATE_HELD = new Set(['review', 'qa', 'blocked']);
/** Phase states that legitimately coexist with all-tasks-terminal. */
const PHASE_TASKS_DONE_OK = new Set(['done', 'descoped', ...PHASE_GATE_HELD]);

/** An item (phase or task) is closed if it is done OR deliberately descoped. */
const isClosed = (item) => TERMINAL_ITEM_STATES.has(item?.status);

// ── Evidence for declared skills ──────────────────────────────────────────────
// Al's ruling, 2026-08-26: `tasks[].skills[]` made the plan SAY which skills a task must engage,
// but nothing made it TRUE. A conductor could read the list, skip every one of them, and flip the
// task to `done`. The rule enforced writing-it-down, not doing-it.
//
// So a `done` task must carry, per declared skill, a trace in `notes:`:
//
//     [skill:tdd] rood-eerst in tests/js/test_foo.js, daarna groen
//     ^^^^^^^^^^^ machine-readable marker   ^^^^^^^^^^^^^^^^^^^^^ the citation
//
// ⚠️ AND THE TRACE MUST CITE SOMETHING THE AGENT COULD NOT HAVE CONJURED. The same agent that
// writes `done` writes the notes, so "/one-shot-debugger gedraaid" proves only that it typed
// that sentence — the expected value is produced BY the thing under test, which is a tautological
// gate. A path or a commit sha is different in kind: it can be STATTED. A bare number cannot,
// which is why "99 toetsen groen" is deliberately NOT accepted as a citation — it is exactly as
// cheap to type as "gedaan".

/** The marker a trace must carry, for a given skill. Greppable on purpose. */
export const skillTraceMarker = (skill) => `[skill:${skill}]`;

// A path-ish token: at least one slash, no whitespace. Stops at punctuation, so a trailing comma
// or full stop is not swallowed into the filename.
const CITED_PATH_RE = /[\w.@~-]+(?:\/[\w.@~-]+)+/g;
// An abbreviated-or-full git object name.
//
// ⚠️ THE NAIVE VERSION OF THIS WAS THE BARE-NUMBER ESCAPE COMING BACK THROUGH THE SIDE DOOR.
// `\b[0-9a-f]{7,40}\b` matches ANY run of 7+ digits, and a date in yyyymmdd is exactly 8 — so
// "afgerond op 20260826" counted as a citation while "99 toetsen groen" did not, for no
// principled reason, and a date is the single most common bare number in a notes: field. A
// second shape turned up while checking that: "defaced" is an ordinary English word built only
// from hex letters. (Reported by a peer session, 2026-08-26; the second shape found verifying it.)
//
// This branch has no downstream guard — a cited PATH gets existence-checked, a cited sha never
// does — so a false positive here is never caught later. Hence two ways to qualify:
//   MIXED     at least one a-f AND at least one digit → kills dates AND English words
//   ANNOUNCED "commit abc1234" / "sha abc1234" / "#abc1234" → keeps the ~3.7% of short shas that
//             happen to be all-decimal, which the MIXED rule alone would silently reject
const SHA_BODY = '[0-9a-f]{7,40}';
const CITED_SHA_MIXED_RE = new RegExp(`\\b(?=[0-9a-f]*[a-f])(?=[0-9a-f]*[0-9])${SHA_BODY}\\b`);
const CITED_SHA_ANNOUNCED_RE = new RegExp(`(?:\\b(?:commit|sha|rev|revision)\\s+|#)${SHA_BODY}\\b`, 'i');
const CITED_SHA_RE = { test: (s) => CITED_SHA_MIXED_RE.test(s) || CITED_SHA_ANNOUNCED_RE.test(s) };

/**
 * Pull the skill traces out of a notes blob.
 *
 * Scans for markers and takes everything up to the NEXT marker as that skill's evidence —
 * deliberately NOT line-based, because `notes: >-` is a FOLDED scalar: YAML collapses the
 * author's line breaks into spaces, so several traces written on separate lines arrive here as
 * one long line. A line-based reader would see only the first.
 *
 * @param {unknown} notes
 * @returns {Map<string,string>} skill -> the evidence text that followed its marker
 */
export function skillTraces(notes) {
  const out = new Map();
  if (typeof notes !== 'string') return out;
  const re = /\[skill:([^\]\s]+)\]/g;
  const hits = [];
  for (let m = re.exec(notes); m; m = re.exec(notes)) {
    hits.push({ skill: m[1], end: re.lastIndex, start: m.index });
  }
  for (let i = 0; i < hits.length; i += 1) {
    const stop = i + 1 < hits.length ? hits[i + 1].start : notes.length;
    out.set(hits[i].skill, notes.slice(hits[i].end, stop).trim());
  }
  return out;
}

/** Everything path-shaped a trace cites. Used for the "did it cite ANYTHING" half. */
const citedPaths = (evidence) => (evidence.match(CITED_PATH_RE) ?? []);

/**
 * The subset of cited paths that it is FAIR to check for existence.
 *
 * ⚠️ Not every slash is a file. `origin/dev`, `feat/login-daklijn` and `worker:opus` are perfectly
 * good things to cite and will never exist on disk; `tests/js/*.js` is a glob, not a path. Checking
 * those would produce confident findings about correct traces, which is how a validator teaches
 * people to ignore it. So the existence half is deliberately narrow: it only judges tokens that
 * carry a file extension and no glob character. A branch name still counts as a CITATION — it is
 * external and checkable by hand — it just is not something this layer claims to verify.
 */
const checkablePaths = (evidence) =>
  citedPaths(evidence).filter((p) => /\.\w{1,6}$/.test(p) && !/[*?]/.test(p));

/**
 * Check a plan's internal state agreement. Tolerates malformed input on purpose: it is useful to
 * run this on a plan that ALSO fails structural validation (that is the common case for a drifted
 * plan), so it must never throw on a missing array or an off-enum string.
 *
 * @param {object} plan - a plan object, parsed or raw
 * @param {object} [opts]
 * @param {(path: string) => boolean} [opts.resolvePath] - does this cited path exist? Supplied by
 *   the CLI, which has a filesystem; omitted by unit tests and by any pure caller. WITHOUT it the
 *   existence half simply does not run — this module never touches the disk on its own.
 * @returns {Array<{code: string, where: string, message: string}>} findings, empty if coherent
 */
export function checkConsistency(plan, opts = {}) {
  const findings = [];
  const add = (code, where, message) => findings.push({ code, where, message });

  if (!plan || typeof plan !== 'object') return findings;
  const phases = Array.isArray(plan.phases) ? plan.phases : [];
  const tasksOf = (p) => (Array.isArray(p?.tasks) ? p.tasks : []);

  const buildDone = plan.status === 'done';
  // Three distinct states for `next`, because authors invented FIVE different ways to mean
  // "nothing left" across 31 plans (measured 2026-07-30): the literal `none`, an empty string with
  // the meaning parked in a trailing comment (6 plans), `DONE`, and two full prose sentences.
  // Blank and explicit-none are NOT the same finding: a blank field is merely implicit, while a
  // live task id on a finished build actively reads as resumable.
  const nextIsNone = isNextNone(plan.next);
  const nextIsBlank = typeof plan.next !== 'string' || plan.next.trim() === '';

  // ── Build ↔ phases ──────────────────────────────────────────────────────────
  const openPhases = phases.filter((p) => !isClosed(p));
  if (buildDone && openPhases.length > 0) {
    add(
      'build_done_phase_open',
      'status',
      `build says 'done' but ${openPhases.length} phase(s) are not: ${openPhases
        .map((p) => `${p?.id}=${p?.status}`)
        .join(', ')}. Either close the phases or reopen the build.`,
    );
  }
  if (!buildDone && phases.length > 0 && openPhases.length === 0) {
    add(
      'phases_all_done_build_open',
      'status',
      `every phase is 'done' but the build still says '${plan.status}'. If work really remains, ` +
        `hold the relevant PHASE at review/qa/blocked so the reason is visible; otherwise flip the build to 'done'.`,
    );
  }

  // ── Phase ↔ its tasks ───────────────────────────────────────────────────────
  for (const p of phases) {
    const tasks = tasksOf(p);
    if (tasks.length === 0) continue;
    const openTasks = tasks.filter((t) => !isClosed(t));

    if (p?.status === 'done' && openTasks.length > 0) {
      add(
        'phase_done_task_open',
        `phases.${p?.id}.status`,
        `phase ${p?.id} says 'done' but ${openTasks.length} task(s) are not: ${openTasks
          .map((t) => `${t?.id}=${t?.status}`)
          .join(', ')}.`,
      );
    }

    if (openTasks.length === 0 && !PHASE_TASKS_DONE_OK.has(p?.status)) {
      add(
        'phase_behind_tasks',
        `phases.${p?.id}.status`,
        `every task in ${p?.id} is 'done' but the phase still says '${p?.status}'. Flip it to 'done' ` +
          `if its gate holds, or to review/qa/blocked to record what is still owed.`,
      );
    }
  }

  // ── Build ↔ next ────────────────────────────────────────────────────────────
  if (buildDone && nextIsBlank) {
    add(
      'done_build_blank_next',
      'next',
      `build is 'done' but next is blank, so "nothing left" is implied rather than stated (often with the real meaning parked in a trailing comment). Set next: none.`,
    );
  } else if (buildDone && !nextIsNone) {
    add(
      'done_build_live_next',
      'next',
      `build is 'done' but next='${plan.next}' still points at a task, so the plan reads resumable. Set next: none.`,
    );
  }
  // A BLOCKED build legitimately has no next TASK — the next action belongs to a human or another
  // build, and `blocked:` is the field that says so. Demanding a task id here would push the author
  // straight back to inventing a value, which is the drift this whole layer exists to stop. But
  // `blocked` with an EMPTY `blocked:` list records a stop with no reason, which is worse than a
  // missing pointer: it is a dead end nobody can pick up. That gets its own, sharper finding.
  const isBlocked = plan.status === 'blocked';
  const blockedReasons = Array.isArray(plan.blocked) ? plan.blocked : [];
  if (isBlocked && blockedReasons.length === 0) {
    add(
      'blocked_without_reason',
      'blocked',
      `build says 'blocked' but 'blocked:' is empty, so nothing records WHAT is blocking it or who can unblock it. Add {id, why} — a stop with no reason cannot be picked up by anyone.`,
    );
  } else if (!buildDone && !isBlocked && (nextIsNone || nextIsBlank)) {
    add(
      'open_build_next_none',
      'next',
      `build says '${plan.status}' but next is ${nextIsBlank ? 'blank' : `'${plan.next}'`}, so nothing says where to resume. Point next at the next actionable task, close the build, or mark it 'blocked' with a reason in 'blocked:'.`,
    );
  }
  if (!nextIsNone && typeof plan.next === 'string') {
    const target = phases.flatMap(tasksOf).find((t) => t?.id === plan.next);
    if (target && target.status === 'done') {
      add(
        'next_points_at_done_task',
        'next',
        `next='${plan.next}' but that task is already 'done', so the resume pointer aims backwards. Advance it, or set next: none if nothing remains.`,
      );
    }
  }

  // ── Done task ↔ evidence for its declared skills ────────────────────────────
  // Fires ONLY at `done`. An open task has not claimed anything yet, and a `descoped` task was
  // never done — demanding evidence there would push authors to write fiction to clear a warning.
  //
  // These are LAYER-2 findings (exit 3), not structural (exit 1), and that is measured rather
  // than cautious: across all 13 plans in yaml/ on 2026-08-26 there were 250 tasks, 32 of them
  // `done`, and ZERO carrying a trace. Structural would have bricked 32 finished tasks and halted
  // three live sessions' conductors over bookkeeping that predates the rule. `--strict` promotes
  // it to fatal at the one moment that counts: the phase gate.
  const { resolvePath } = opts;
  for (const p of phases) {
    for (const t of tasksOf(p)) {
      if (t?.status !== 'done') continue;
      const skills = Array.isArray(t.skills) ? t.skills : [];
      if (skills.length === 0) continue;
      const where = `phases.${p?.id}.tasks.${t?.id}.notes`;
      const traces = skillTraces(t.notes);

      const untraced = skills.filter((s) => !traces.has(s));
      if (untraced.length) {
        add(
          'done_task_skill_untraced',
          where,
          `task ${t?.id} is 'done' and its plan commits it to ${untraced.length} skill(s) with no `
            + `trace in notes: ${untraced.join(', ')}. Add one line per skill — `
            + `"${skillTraceMarker(untraced[0])} <what it produced, citing a path or a commit>" — `
            + `or drop the skill from skills[] if it genuinely did not apply. `
            + `Naming a skill the task never ran is the gap this rule exists to close.`,
        );
      }

      for (const skill of skills) {
        const evidence = traces.get(skill);
        if (evidence === undefined) continue; // already reported as untraced
        const paths = citedPaths(evidence);
        if (paths.length === 0 && !CITED_SHA_RE.test(evidence)) {
          add(
            'skill_trace_uncited',
            where,
            `task ${t?.id}: the ${skillTraceMarker(skill)} trace reads "${evidence.slice(0, 60)}" `
              + `and cites nothing checkable. Name a file path or a commit sha — something that can `
              + `be statted. A sentence written by the same agent that wrote 'done' is a claim, not `
              + `evidence, and a bare count is as cheap to type as a sentence.`,
          );
        }
        if (!resolvePath) continue;
        for (const cited of checkablePaths(evidence)) {
          if (resolvePath(cited)) continue;
          add(
            'skill_trace_artifact_missing',
            where,
            `task ${t?.id}: the ${skillTraceMarker(skill)} trace cites '${cited}', which does not `
              + `exist. Either the path is wrong, or the artifact was never created and the trace `
              + `is describing work that did not happen.`,
          );
        }
      }
    }
  }

  return findings;
}

export default PlanSchema;
