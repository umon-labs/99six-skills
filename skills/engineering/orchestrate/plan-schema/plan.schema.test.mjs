// plan.schema.test.mjs — tests for the two ENFORCEMENT LAYERS over a build plan.
//
// Run: node --test    (from this directory; uses node's built-in runner, no new deps)
//
// WHY TWO LAYERS, and why the split is load-bearing:
//
//   Layer 1  PlanSchema (STRUCTURAL) — "is this a well-formed plan?"   → hard error, exit 1
//   Layer 2  checkConsistency (STATE) — "does it agree with itself?"   → finding,     exit 3
//
// build-conductor REFUSES to execute a plan that fails validation (README + skill contract).
// Rollup drift (a phase left at not_started while all its tasks are done) is stale BOOKKEEPING,
// not a malformed plan — the conductor can still execute it, and the conductor is precisely who
// should FIX it. Putting rollup rules in Layer 1 would halt every live session whose plan has
// drifted, i.e. most of them. So Layer 1 stays exactly as strict as it was and Layer 2 is
// advisory-by-default (`--strict` on the CLI promotes it).
//
// The one Layer-1 change is a LOOSENING: `next: none`. `next` used to require a real task id
// unconditionally, so a FINISHED build had no legal way to say "nothing next" — every author hit
// that wall and invented prose (`next: none`, `next: DONE`, `next: "— BUILD COMPLETE (...)"`,
// observed in three separate plans). Fixing that data without fixing the schema would re-breed it.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import PlanSchema, { checkConsistency, readKind, DOC_KINDS } from './plan.schema.mjs';

// ── Fixtures ──────────────────────────────────────────────────────────────────
// Built fresh per test (structuredClone) so a mutation in one test cannot leak into another.

// The OCCUPANCY fields, REQUIRED since Al's ruling of 2026-08-25 (rationale in plan.schema.mjs).
// Hoisted into constants for two reasons, both learned the hard way on 2026-08-26:
//   1. Adding them inline to every fixture buries the thing each test is actually about under
//      boilerplate. A fixture should read as "a plan", not "a plan plus four fields".
//   2. The four fields were added to the schema and NOT to these fixtures, which left 22 tests
//      red for a day without anyone noticing — the rule was validated against real plans, so it
//      looked finished, while the machine that proves the rule works was broken. With the values
//      in one place, the NEXT required field is one edit instead of one edit per fixture.
const CREW = { coordinator: 'build-conductor', gate_reviewer: 'gsd-verifier' };
const STAFF = { agents: [{ role: 'implement', agent: 'worker:sonnet' }], skills: ['implement'] };
// A DONE task must carry evidence per declared skill (Layer 2b, below). The fixture's finished
// tasks therefore carry a real-shaped trace: a fixture that trips the rule it is the baseline
// for is not a baseline. `codes(done()) === []` is the actual specification of "a clean plan",
// so it has to stay true as the definition of clean grows.
const DONE_NOTES = '[skill:implement] geland in components/fixture/thing.js';

const DONE_PLAN = {
  schema_version: 1,
  project: 'fixture-done',
  goal: 'a finished build',
  status: 'done',
  next: 'none',
  phases: [
    {
      id: 'P1',
      title: 'the only phase',
      status: 'done',
      gate: 'it closed',
      ...CREW,
      tasks: [
        { id: 'P1.T1', title: 'the only task', status: 'done', owner: 'coordinator', ...STAFF, acceptance: 'a', review: 'pass', qa: 'pass', notes: DONE_NOTES },
      ],
    },
  ],
};

const OPEN_PLAN = {
  schema_version: 1,
  project: 'fixture-open',
  goal: 'a running build',
  status: 'in_progress',
  next: 'P1.T2',
  phases: [
    {
      id: 'P1',
      title: 'phase one',
      status: 'in_progress',
      gate: 'both tasks land',
      ...CREW,
      tasks: [
        { id: 'P1.T1', title: 'done task', status: 'done', owner: 'coordinator', ...STAFF, acceptance: 'a', review: 'pass', qa: 'pass', notes: DONE_NOTES },
        { id: 'P1.T2', title: 'open task', status: 'todo', owner: 'worker:sonnet', ...STAFF, acceptance: 'a' },
      ],
    },
  ],
};

const done = () => structuredClone(DONE_PLAN);
const open = () => structuredClone(OPEN_PLAN);

/** Structural verdict only. Returns the array of issue paths (empty = valid). */
const structuralIssues = (plan) => {
  const r = PlanSchema.safeParse(plan);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

/** Consistency finding codes for a plan (parsed first, since checks run on parsed data). */
const codes = (plan) => checkConsistency(plan).map((f) => f.code);

// ── Layer 1: structural ───────────────────────────────────────────────────────

describe('Layer 1 — PlanSchema (structural)', () => {
  test('the two fixtures are structurally valid', () => {
    assert.deepEqual(structuralIssues(done()), []);
    assert.deepEqual(structuralIssues(open()), []);
  });

  test("next: 'none' is legal — the finished-build escape hatch that did not exist before", () => {
    assert.deepEqual(structuralIssues({ ...done(), next: 'none' }), []);
  });

  test("next: 'NONE' is legal too — authors will not remember the case", () => {
    assert.deepEqual(structuralIssues({ ...done(), next: 'NONE' }), []);
  });

  test('next: prose is still REJECTED — the hatch is one word, not free text', () => {
    // This is the exact drift observed in career-match-calibration and
    // intelligence-discovery-engine: a narrative smuggled into a machine-read field.
    const issues = structuralIssues({ ...done(), next: 'none — build complete, see al_open' });
    assert.equal(issues.length, 1);
    assert.match(issues[0], /^next: /);
  });

  test('next: an unknown task id is still REJECTED', () => {
    const issues = structuralIssues({ ...open(), next: 'P9.T9' });
    assert.equal(issues.length, 1);
    assert.match(issues[0], /neither a task id .* nor the literal 'none'/);
  });

  // Regressions — these already held and MUST keep holding.
  test("REGRESSION: a 'done' task still requires review:pass AND qa:pass", () => {
    const p = done();
    p.phases[0].tasks[0].qa = 'pending';
    assert.match(structuralIssues(p).join('\n'), /review:pass AND qa:pass/);
  });

  test('REGRESSION: an unknown top-level key is still rejected (.strict anti-drift)', () => {
    assert.match(structuralIssues({ ...done(), invented_field: 1 }).join('\n'), /Unrecognized key/);
  });

  test("REGRESSION: a phase status outside the enum is still rejected ('planned' is not a status)", () => {
    const p = open();
    p.phases[0].status = 'planned';
    assert.match(structuralIssues(p).join('\n'), /Invalid enum value/);
  });

  test('REGRESSION: a missing owner is still rejected', () => {
    const p = open();
    delete p.phases[0].tasks[1].owner;
    assert.match(structuralIssues(p).join('\n'), /owner/);
  });

  test("REGRESSION: a 'done' build with an OPEN high-risk follow-up is still rejected", () => {
    const p = done();
    p.extensions = { followups: [{ id: 'fu1', risk: 'high', state: 'open' }] };
    assert.match(structuralIssues(p).join('\n'), /HIGH-risk follow-up/);
  });
});

// ── Document kind ─────────────────────────────────────────────────────────────
// yaml/ holds two docs that are NOT build plans and never were: a compiled cross-build board
// (leftovers.yaml) and a stripped archive (findwork-instant-discovery.archive.yaml). Validating
// them against PlanSchema produced 11 confident "violations" for documents that were never
// supposed to satisfy it. An explicit `kind:` marker says so in the file, rather than the CLI
// guessing from a filename or from which required fields happen to be absent.

describe('document kind', () => {
  test('a plan with no kind: reads as a build_plan — every existing plan keeps working', () => {
    assert.equal(readKind(done()), 'build_plan');
    assert.deepEqual(structuralIssues(done()), []);
  });

  test('a build_plan may state its kind explicitly', () => {
    const p = { ...done(), kind: 'build_plan' };
    assert.equal(readKind(p), 'build_plan');
    assert.deepEqual(structuralIssues(p), []);
  });

  test('board and archive are recognised kinds', () => {
    assert.equal(readKind({ kind: 'board', project: 'leftovers' }), 'board');
    assert.equal(readKind({ kind: 'archive', archived_log: [] }), 'archive');
    assert.deepEqual([...DOC_KINDS].sort(), ['archive', 'board', 'build_plan']);
  });

  test('an unrecognised kind is NOT silently treated as a plan', () => {
    // Otherwise a typo (`kind: bord`) would exempt a real plan from all validation.
    assert.equal(readKind({ kind: 'bord' }), null);
  });

  test('a made-up kind on an otherwise valid plan fails structurally', () => {
    assert.match(structuralIssues({ ...done(), kind: 'bord' }).join('\n'), /kind/);
  });
});

// ── active_work: the occupancy claim ──────────────────────────────────────────
//
// These lock the one property that makes the block worth having: a claim MUST name the files it
// covers. A claim with no surface reads as diligence to a human skimming the plan while telling a
// colliding agent nothing it can check, which is worse than no claim at all.

describe('active_work — the occupancy claim', () => {
  const claim = (over = {}) => ({
    task: 'P1.T2',
    agent: 'umon-deck-conductor',
    session: '98af05',
    claimed_at: '2026-08-22T15:47:00Z',
    surface: ['backend/routes/dashboard.js', 'frontend/components/team/deck/'],
    intent: 'rebuilding the metric strip against live data',
    ...over,
  });

  test('a well-formed claim is structurally valid', () => {
    assert.deepEqual(structuralIssues({ ...open(), active_work: [claim()] }), []);
  });

  test('absent active_work stays legal — every existing plan predates this field', () => {
    assert.deepEqual(structuralIssues(open()), []);
  });

  test('an empty list is legal — "I looked, nobody is on it" is a real state', () => {
    assert.deepEqual(structuralIssues({ ...open(), active_work: [] }), []);
  });

  test('a claim naming NO surface is rejected — it cannot be checked by anyone', () => {
    const issues = structuralIssues({ ...open(), active_work: [claim({ surface: [] })] });
    assert.equal(issues.length, 1);
    assert.match(issues[0], /must name the files it covers/);
  });

  test('surface is required outright, not merely non-empty', () => {
    const c = claim();
    delete c.surface;
    assert.ok(structuralIssues({ ...open(), active_work: [c] }).length > 0);
  });

  test('agent is required — an unaddressable claim defeats the purpose of the block', () => {
    const c = claim();
    delete c.agent;
    assert.ok(structuralIssues({ ...open(), active_work: [c] }).length > 0);
  });

  test('intent is required — a peer must be able to judge whether it actually conflicts', () => {
    const c = claim();
    delete c.intent;
    assert.ok(structuralIssues({ ...open(), active_work: [c] }).length > 0);
  });

  test('session is optional — a name alone is a usable, if weaker, address', () => {
    const c = claim();
    delete c.session;
    assert.deepEqual(structuralIssues({ ...open(), active_work: [c] }), []);
  });

  test('a non-task label is legal — spec and survey work occupies files too', () => {
    assert.deepEqual(structuralIssues({ ...open(), active_work: [claim({ task: 'survey' })] }), []);
  });

  test('a heartbeat field is REJECTED — mtime is the only arbiter of live-vs-dead', () => {
    // Deliberate. A heartbeat is one more thing that lies after an involuntary kill, and it would
    // compete with the filesystem for the same job. .strict() is what keeps it out.
    const issues = structuralIssues({ ...open(), active_work: [claim({ heartbeat: '2026-08-22T16:12:00Z' })] });
    assert.ok(issues.length > 0);
  });

  test('two agents may hold two different surfaces on one build', () => {
    const plan = { ...open(), active_work: [
      claim(),
      claim({ task: 'P1.T1', agent: 'other-session', surface: ['backend/services/rollOffs.js'] }),
    ] };
    assert.deepEqual(structuralIssues(plan), []);
  });
});

// ── Layer 2: consistency ──────────────────────────────────────────────────────

describe('Layer 2 — checkConsistency (state agreement)', () => {
  test('a coherent finished plan has no findings', () => {
    assert.deepEqual(codes(done()), []);
  });

  test('a coherent running plan has no findings', () => {
    assert.deepEqual(codes(open()), []);
  });

  test('C1 build_done_phase_open — status done while a phase is still open', () => {
    const p = done();
    p.phases[0].status = 'qa';
    assert.ok(codes(p).includes('build_done_phase_open'));
  });

  test('C2 phases_all_done_build_open — every phase done but the header still says in_progress', () => {
    // The skill-intelligence-enrichment-loop case: 5/5 phases done, header 4 days stale,
    // and the old validator passed it without comment.
    const p = done();
    p.status = 'in_progress';
    p.next = 'P1.T1';
    assert.ok(codes(p).includes('phases_all_done_build_open'));
  });

  test('C3 phase_done_task_open — a phase claims done over an unfinished task', () => {
    const p = open();
    p.phases[0].status = 'done';
    assert.ok(codes(p).includes('phase_done_task_open'));
  });

  test('C4 phase_behind_tasks — all tasks done but the phase was never flipped', () => {
    // The findwork-vacancy-enrichment case: every task under P1/P2/P3 carries
    // status:done with evidence, while the PHASE rollup still read "planned".
    const p = open();
    p.phases[0].tasks[1].status = 'done';
    p.phases[0].tasks[1].review = 'pass';
    p.phases[0].tasks[1].qa = 'pass';
    p.phases[0].status = 'in_progress';
    assert.ok(codes(p).includes('phase_behind_tasks'));
  });

  test('C4 does NOT fire when a phase holds its gate at qa/review — the honest human-gate case', () => {
    // skill-depth-verification P3 is legitimately "all tasks done, gate held for Al's
    // visual OK". That must stay expressible, or the check would punish honesty.
    const p = open();
    p.phases[0].tasks[1].status = 'done';
    p.phases[0].tasks[1].review = 'pass';
    p.phases[0].tasks[1].qa = 'pass';
    for (const held of ['qa', 'review', 'blocked']) {
      p.phases[0].status = held;
      assert.ok(!codes(p).includes('phase_behind_tasks'), `${held} must not be flagged`);
    }
  });

  // ── descoped: "deliberately not doing this, decision recorded" ───────────────
  // The THIRD instance of the same structural gap that produced `next: none`. Two real plans use a
  // wrong-but-nearest value to mean "we decided not to":
  //   findwork-direction-tiering P6.T2  status: blocked      — premise REFUTED by ground truth,
  //                                                            superseded by P6.T4, will never run
  //   findwork-discovery-funnel  P6     status: not_started  — DESCOPED at the taste-skill gate,
  //                                                            which that phase's own gate sanctions
  // Neither is blocked and neither is pending. A closure check that cannot tell "abandoned by
  // decision" from "not done yet" will nag forever about work nobody intends to do.

  test('a descoped TASK does not block its phase from being done', () => {
    const p = open();
    p.phases[0].tasks[1].status = 'descoped';
    assert.ok(!codes(p).includes('phase_done_task_open'));
    p.phases[0].status = 'done';
    assert.ok(!codes(p).includes('phase_done_task_open'));
  });

  test('a descoped PHASE does not block the build from being done', () => {
    const p = done();
    p.phases.push({ id: 'P2', title: 'cut', status: 'descoped', gate: 'g', ...CREW, tasks: [{ id: 'P2.T1', title: 't', status: 'descoped', owner: 'coordinator', ...STAFF, acceptance: 'a' }] });
    assert.deepEqual(structuralIssues(p), []);
    assert.ok(!codes(p).includes('build_done_phase_open'));
  });

  test('a phase whose tasks are all done-or-descoped must not sit at not_started', () => {
    const p = open();
    p.phases[0].tasks[1].status = 'descoped';
    p.phases[0].status = 'not_started';
    assert.ok(codes(p).includes('phase_behind_tasks'));
  });

  test('an all-descoped plan still has to close — descoped is terminal, not an exemption', () => {
    const p = done();
    p.status = 'in_progress';
    p.next = 'P1.T1';
    p.phases[0].status = 'descoped';
    assert.ok(codes(p).includes('phases_all_done_build_open'));
  });

  test('C5 done_build_live_next — a finished build still pointing at a task', () => {
    const p = done();
    p.next = 'P1.T1';
    assert.ok(codes(p).includes('done_build_live_next'));
  });

  test('C6 open_build_next_none — an unfinished build with nothing to resume from', () => {
    const p = open();
    p.next = 'none';
    assert.ok(codes(p).includes('open_build_next_none'));
  });

  test('C6 also fires on a BLANK next — an empty string is not a resume pointer either', () => {
    const p = open();
    p.next = '';
    assert.ok(codes(p).includes('open_build_next_none'));
  });

  test('C6 does NOT fire on a BLOCKED build that records why — nothing to resume is the point', () => {
    // Found by running this checker against real plans: skill-depth-verification has every task
    // done and its last phase held at `qa` for Al's visual OK. There IS no next task — the next
    // action is a human's. `status: blocked` + a populated `blocked:` IS the designed way to say
    // that, so demanding a task id would push the author back toward inventing a value.
    const p = open();
    p.status = 'blocked';
    p.next = 'none';
    p.blocked = [{ id: 'P1', why: 'held for Al’s visual OK' }];
    assert.ok(!codes(p).includes('open_build_next_none'));
  });

  test('C8 blocked_without_reason — blocked, but nothing says what is blocking it', () => {
    const p = open();
    p.status = 'blocked';
    p.next = 'none';
    p.blocked = [];
    const c = codes(p);
    assert.ok(c.includes('blocked_without_reason'));
    assert.ok(!c.includes('open_build_next_none'), 'the blocked-reason finding replaces the vaguer one');
  });

  test('C5b done_build_blank_next — a finished build whose next is blank, not explicit', () => {
    // The most common invention of the missing value: `next: ""` with the real meaning parked in
    // a trailing comment (6 of 31 plans). It is not MISLEADING like a live task id, just implicit,
    // so it gets its own code — and crucially NOT the "still points at a task" message, which
    // would be a false statement about the file.
    const p = done();
    p.next = '';
    const c = codes(p);
    assert.ok(c.includes('done_build_blank_next'));
    assert.ok(!c.includes('done_build_live_next'), 'a blank next must not be reported as a live pointer');
  });

  test('every message is TRUE of the plan it describes — no finding claims a pointer that is absent', () => {
    const p = done();
    p.next = '';
    const f = checkConsistency(p).find((x) => x.code === 'done_build_blank_next');
    assert.doesNotMatch(f.message, /points at a task/);
  });

  test('C7 next_points_at_done_task — resume pointer aimed backwards at finished work', () => {
    const p = open();
    p.next = 'P1.T1'; // already done
    assert.ok(codes(p).includes('next_points_at_done_task'));
  });

  test('every finding names the plan field it is about, so it is actionable', () => {
    const p = done();
    p.status = 'in_progress';
    p.next = 'P1.T1';
    for (const f of checkConsistency(p)) {
      assert.ok(f.code, 'finding needs a code');
      assert.ok(f.where, 'finding needs a `where` (the field to fix)');
      assert.ok(f.message && f.message.length > 10, 'finding needs a real message');
    }
  });
});

// ── Layer 2b: the EVIDENCE requirement ────────────────────────────────────────
// Al's ruling, 2026-08-26: "een taak is pas done als er per genoemde skill een spoor in notes:
// staat. Zonder dit dwingt de regel alleen opschrijven af."
//
// WHY THIS IS LAYER 2 AND NOT LAYER 1. Measured across all 13 plans in yaml/ on 2026-08-26:
// 250 tasks, 32 of them `done`, and ZERO of those 32 carried a skill trace. Making this
// structural (exit 1) would brick 32 finished tasks retroactively and halt the conductors of
// three live sessions, without anything actually being broken. It is a finding (exit 3);
// `--strict` promotes it to fatal at the one moment that counts — the phase gate.
//
// WHY THE TRACE MUST CITE SOMETHING EXTERNAL. A notes line is written by the same agent that
// writes `done`, so "I ran /one-shot-debugger" proves only that it typed that. That is a
// tautological gate: the expected value is produced BY the thing under test. So the trace has to
// name an artifact the agent cannot conjure — a path or a commit sha — and, when the caller
// supplies a resolver, that artifact must actually EXIST. Then it checks a fact, not a claim.
// (Design credit: the peer session in the outer repo raised exactly this.)

describe('Layer 2b — evidence for declared skills', () => {
  /** A done task carrying the given skills + notes. */
  const withTrace = (skills, notes) => {
    const p = done();
    p.phases[0].tasks[0].skills = skills;
    if (notes !== undefined) p.phases[0].tasks[0].notes = notes;
    return p;
  };

  test('a done task that names a skill with NO trace is flagged', () => {
    const p = withTrace(['tdd'], 'we did some work');
    assert.ok(codes(p).includes('done_task_skill_untraced'));
  });

  test('a done task with NO notes at all is flagged', () => {
    const p = withTrace(['tdd'], undefined);
    assert.ok(codes(p).includes('done_task_skill_untraced'));
  });

  test('a done task with a trace per skill is CLEAN', () => {
    const p = withTrace(
      ['tdd', 'implement'],
      '[skill:tdd] rood-eerst bewezen in tests/js/test_foo.js\n' +
      '[skill:implement] geland in components/foo/bar.js',
    );
    assert.ok(!codes(p).includes('done_task_skill_untraced'));
  });

  test('the finding names WHICH skills lack a trace — otherwise it is not actionable', () => {
    const p = withTrace(['tdd', 'implement'], '[skill:tdd] zie tests/js/test_foo.js');
    const f = checkConsistency(p).find((x) => x.code === 'done_task_skill_untraced');
    assert.match(f.message, /implement/);
    assert.doesNotMatch(f.message, /\btdd\b/);
  });

  test('an OPEN task is never flagged — the rule fires at done, not before', () => {
    const p = open(); // P1.T2 is todo, P1.T1 is done
    p.phases[0].tasks[1].skills = ['tdd'];
    p.phases[0].tasks[1].notes = 'nog niets gedaan';
    p.phases[0].tasks[0].notes = '[skill:implement] zie a/b.js';
    assert.ok(!codes(p).includes('done_task_skill_untraced'));
  });

  test('a DESCOPED task is never flagged — descoped work was never done', () => {
    const p = done();
    p.phases[0].tasks[0].status = 'descoped';
    p.phases[0].tasks[0].skills = ['tdd'];
    p.phases[0].tasks[0].notes = 'geschrapt';
    assert.ok(!codes(p).includes('done_task_skill_untraced'));
  });

  test('marker matching is EXACT — [skill:tddx] does not satisfy skill tdd', () => {
    const p = withTrace(['tdd'], '[skill:tddx] zie tests/js/test_foo.js');
    assert.ok(codes(p).includes('done_task_skill_untraced'));
  });

  test('a trace that cites NOTHING is flagged separately — "gedaan" is not evidence', () => {
    const p = withTrace(['tdd'], '[skill:tdd] gedaan, ging prima');
    assert.ok(!codes(p).includes('done_task_skill_untraced'), 'de marker staat er wel');
    assert.ok(codes(p).includes('skill_trace_uncited'));
  });

  test('a bare NUMBER is not a citation — an agent can invent 99 groen as easily as prose', () => {
    const p = withTrace(['tdd'], '[skill:tdd] 99 toetsen groen, 0 rood');
    assert.ok(codes(p).includes('skill_trace_uncited'));
  });

  test('a PATH counts as a citation', () => {
    const p = withTrace(['tdd'], '[skill:tdd] rood-eerst in tests/js/test_foo.js, daarna groen');
    assert.ok(!codes(p).includes('skill_trace_uncited'));
  });

  test('a COMMIT SHA counts as a citation', () => {
    const p = withTrace(['tdd'], '[skill:tdd] vastgelegd in d3562e5');
    assert.ok(!codes(p).includes('skill_trace_uncited'));
  });

  // ── existence: the half that turns a claim into a fact ──────────────────────

  test('with NO resolver the existence check never fires — the module stays pure by default', () => {
    const p = withTrace(['tdd'], '[skill:tdd] zie tests/js/verzonnen_bestand.js');
    assert.ok(!codes(p).includes('skill_trace_artifact_missing'));
  });

  test('with a resolver, a cited path that does NOT exist is flagged', () => {
    const p = withTrace(['tdd'], '[skill:tdd] zie tests/js/verzonnen_bestand.js');
    const found = checkConsistency(p, { resolvePath: () => false }).map((f) => f.code);
    assert.ok(found.includes('skill_trace_artifact_missing'));
  });

  test('with a resolver, a cited path that DOES exist is clean', () => {
    const p = withTrace(['tdd'], '[skill:tdd] zie tests/js/test_foo.js');
    const found = checkConsistency(p, { resolvePath: () => true }).map((f) => f.code);
    assert.ok(!found.includes('skill_trace_artifact_missing'));
  });

  test('the missing-artifact finding names the path it could not find', () => {
    const p = withTrace(['tdd'], '[skill:tdd] zie tests/js/verzonnen_bestand.js');
    const f = checkConsistency(p, { resolvePath: () => false })
      .find((x) => x.code === 'skill_trace_artifact_missing');
    assert.match(f.message, /verzonnen_bestand\.js/);
  });

  test('every new finding names the task it is about, so it is actionable', () => {
    const p = withTrace(['tdd', 'implement'], '[skill:tdd] gedaan');
    for (const f of checkConsistency(p)) {
      assert.ok(f.code && f.where && f.message.length > 10);
    }
    const f = checkConsistency(p).find((x) => x.code === 'done_task_skill_untraced');
    assert.match(f.where, /P1\.T1/);
  });
});

// ── Layer 2b: what the existence half deliberately does NOT judge ─────────────
// Added after the first version would have flagged `origin/dev` as a missing file. A validator
// that is confidently wrong about correct input teaches people to ignore it, which costs more
// than the check earns.

describe('Layer 2b — the existence half stays in its lane', () => {
  const traced = (notes) => {
    const p = done();
    p.phases[0].tasks[0].skills = ['tdd'];
    p.phases[0].tasks[0].notes = notes;
    return checkConsistency(p, { resolvePath: () => false }).map((f) => f.code);
  };

  test('a BRANCH NAME counts as a citation but is never checked for existence', () => {
    const found = traced('[skill:tdd] gemeten op origin/dev');
    assert.ok(!found.includes('skill_trace_uncited'), 'origin/dev is een citaat');
    assert.ok(!found.includes('skill_trace_artifact_missing'), 'maar geen bestand');
  });

  test('a GLOB is never checked for existence — tests/js/*.js is a pattern, not a path', () => {
    const found = traced('[skill:tdd] volledige sweep over tests/js/*.js, 99 groen');
    assert.ok(!found.includes('skill_trace_artifact_missing'));
  });

  test('an extensionless directory is a citation but not an existence claim', () => {
    const found = traced('[skill:tdd] alles onder components/eindafrekening opnieuw gedraaid');
    assert.ok(!found.includes('skill_trace_uncited'));
    assert.ok(!found.includes('skill_trace_artifact_missing'));
  });

  test('a REAL FILE PATH is still checked — the lane is narrow, not empty', () => {
    assert.ok(traced('[skill:tdd] zie tests/js/test_foo.js').includes('skill_trace_artifact_missing'));
  });
});

// ── Layer 2b: the SHA branch was the unguarded door ───────────────────────────
// Found by a peer session reviewing this rule, 2026-08-26, and it is the bare-number escape
// coming back through the side entrance. `\b[0-9a-f]{7,40}\b` matches any 7+ digit run, and a
// date in yyyymmdd is exactly 8 digits — so "afgerond op 20260826" counted as a citation while
// "99 toetsen groen" did not, for no principled reason. Verifying their report turned up a second
// shape they had not hit: "defaced" is an ordinary English word made only of hex letters.
//
// The path branch is guarded by an existence check; the sha branch never was, so a false positive
// there is never caught downstream. Fix: a sha must be MIXED (at least one a-f AND at least one
// digit), OR be explicitly announced ("commit abc1234", "sha abc1234", "#abc1234"). Mixed kills
// both shapes; the announcer keeps the ~3.7% of short shas that happen to be all-decimal.

describe('Layer 2b — a sha citation must be a sha, not a date', () => {
  const traced = (notes) => {
    const p = done();
    p.phases[0].tasks[0].skills = ['tdd'];
    p.phases[0].tasks[0].notes = `[skill:tdd] ${notes}`;
    return checkConsistency(p).map((f) => f.code).includes('skill_trace_uncited');
  };
  const CITES = (n) => assert.ok(!traced(n), `zou moeten tellen als citaat: ${n}`);
  const NOPE = (n) => assert.ok(traced(n), `zou GEEN citaat mogen zijn: ${n}`);

  test('a bare DATE in yyyymmdd is NOT a citation', () => NOPE('afgerond op 20260826'));
  test('a bare long COUNT is NOT a citation', () => NOPE('verwerkte 1234567 regels'));
  test('an English word made of hex letters is NOT a citation', () => NOPE('de pagina was defaced'));
  test('a real mixed sha IS a citation', () => CITES('vastgelegd in d3562e5'));
  test('a full 40-char sha IS a citation', () => CITES('op 9d5b968a1c3e4f5b7d9e0a2c4f6b8d0e2a4c6f8b'));
  test('an ANNOUNCED all-decimal sha IS a citation — no valid sha is lost', () => CITES('zie commit 1234567'));
  test('a #-announced sha IS a citation', () => CITES('gefixt in #1234567'));
  test('the earlier cases still hold', () => {
    NOPE('gedaan, ging prima');
    NOPE('99 toetsen groen, 0 rood');
    CITES('rood-eerst in tests/js/test_foo.js');
  });
});
