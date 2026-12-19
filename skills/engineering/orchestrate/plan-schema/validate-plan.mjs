#!/usr/bin/env node
// validate-plan.mjs — validate yaml/<build>.yaml execution plans against the canonical Zod
// PlanSchema (plan.schema.mjs), and report state-consistency drift.
//
//   node validate-plan.mjs <plan.yaml | dir> [more...] [--strict] [--board] [--quiet]
//
// EXIT CODES — the distinction matters, do not collapse it:
//   0  clean
//   1  STRUCTURAL violation — the plan is malformed. `build-conductor` refuses to execute on
//      this, and that contract is unchanged by the consistency layer below.
//   3  CONSISTENCY findings only — the plan is well-formed but disagrees with itself (a phase
//      left open over finished tasks, a done build still pointing at a task, a `done` task naming
//      a skill it left no trace of). This is stale bookkeeping, NOT a broken plan: a conductor can
//      execute it and is the right actor to fix it. Exiting 1 here would halt every live session
//      whose plan had drifted (measured 2026-07-30: 12 of 31 umon plans), which is worse than the
//      drift. The same measurement decided the EVIDENCE rule's layer: on 2026-08-26 the 13 plans
//      in yaml/ held 250 tasks, 32 of them `done`, and ZERO carried a skill trace.
//   2  usage / missing deps
//
// FLAGS
//   --strict  treat consistency findings as fatal (exit 1). For a pre-commit hook or a cleanup
//             pass — NOT for build-conductor, which must keep executing drifted-but-valid plans.
//             ⚠️ THIS IS WHERE THE EVIDENCE RULE BITES. Al's ruling of 2026-08-26 is that a task
//             is only `done` once every skill it names has left a trace in notes:. Advisory by
//             default so history is not bricked; run the PHASE GATE with --strict and the claim
//             has to be true before the gate can be flipped.
//   --board   print the one-screen build board (status · phase rollup · next · drift) instead of
//             per-file detail. Same traversal, so it cannot disagree with the validation above.
//   --quiet   suppress the per-file ✅ lines; show only problems and the summary.
//
// Needs `zod` + `yaml` — run `npm install` in this directory once per machine (see README).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join, basename } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));

let parseYaml, PlanSchema, checkConsistency, readKind;
try {
  ({ parse: parseYaml } = await import('yaml'));
  ({ default: PlanSchema, checkConsistency, readKind } = await import('./plan.schema.mjs'));
} catch (err) {
  if (err && err.code === 'ERR_MODULE_NOT_FOUND') {
    console.error(`[validate-plan] dependencies missing. Run once:\n  (cd ${__dir} && npm install)\n`);
    process.exit(2);
  }
  throw err;
}

// ── Args ──────────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const inputs = argv.filter((a) => !a.startsWith('--'));
const STRICT = flags.has('--strict');
const BOARD = flags.has('--board');
const QUIET = flags.has('--quiet') || BOARD;

if (inputs.length === 0) {
  console.error('usage: node validate-plan.mjs <plan.yaml | dir> [more...] [--strict] [--board] [--quiet]');
  process.exit(2);
}

// A directory argument expands to its *.yaml, so `validate-plan.mjs yaml/` checks the whole set.
const files = inputs.flatMap((input) => {
  const p = resolve(process.cwd(), input);
  let isDir = false;
  try {
    isDir = statSync(p).isDirectory();
  } catch {
    return [input]; // let the per-file read report the failure with a clear message
  }
  if (!isDir) return [input];
  return readdirSync(p)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort()
    .map((f) => join(input, f));
});

// ── Inspect each file ─────────────────────────────────────────────────────────
/** @type {Array<{file:string,name:string,kind:string|null,structural:string[],findings:any[],plan:any,unreadable?:string}>} */
const results = [];

for (const file of files) {
  const name = basename(file).replace(/\.ya?ml$/, '');
  let raw;
  try {
    raw = readFileSync(resolve(process.cwd(), file), 'utf8');
  } catch {
    results.push({ file, name, kind: null, structural: [], findings: [], plan: null, unreadable: 'cannot read file' });
    continue;
  }

  let data;
  try {
    data = parseYaml(raw);
  } catch (err) {
    results.push({ file, name, kind: null, structural: [], findings: [], plan: null, unreadable: `YAML parse error — ${err.message}` });
    continue;
  }

  const kind = readKind(data);
  if (kind !== null && kind !== 'build_plan') {
    // A declared board/archive is not a build plan; skip both layers rather than emitting
    // violations for required fields it was never meant to have.
    results.push({ file, name, kind, structural: [], findings: [], plan: data });
    continue;
  }

  const parsed = PlanSchema.safeParse(data);
  const structural = parsed.success
    ? []
    : parsed.error.issues.map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`);

  // The filesystem half of the evidence check. Paths cited in `notes:` are REPO-relative, so a
  // cited path is resolved against the plan's own repo root FIRST and the working directory
  // second — the CLI is normally run from the repo root, but not always, and a false "missing"
  // here would be a confident lie about a correct trace.
  //
  // The repo root is found by walking UP from the plan until a `.git` appears, rather than by
  // assuming `<plan dir>/..`. That assumption held only while every plan sat exactly one level
  // deep in `yaml/`, and would have gone silently wrong the day one moved: `yaml/archief/old.yaml`
  // would anchor at `yaml/` and report EVERY cited path as missing, and a plan in the repo root
  // would anchor OUTSIDE the repo. (Raised by a peer session, 2026-08-26, after its own
  // false positive from validating a COPY of a plan — which is the same failure by another route:
  // move the file, break the anchor.) `.git` is a file, not a directory, inside a worktree, so
  // this must not test for a directory.
  const planRepoRoot = (() => {
    let dir = dirname(resolve(process.cwd(), file));
    for (let hops = 0; hops < 32; hops += 1) {
      try {
        statSync(join(dir, '.git'));
        return dir;
      } catch { /* keep walking */ }
      const up = dirname(dir);
      if (up === dir) break; // hit the filesystem root
      dir = up;
    }
    return resolve(dirname(resolve(process.cwd(), file)), '..'); // no repo found — old behaviour
  })();
  const resolvePath = (cited) =>
    [resolve(planRepoRoot, cited), resolve(process.cwd(), cited)].some((abs) => {
      try {
        statSync(abs);
        return true;
      } catch {
        return false;
      }
    });

  // Consistency runs on the raw doc when structural parse failed — a drifted plan usually fails
  // BOTH, and the drift is exactly what we want to see even when the shape is also wrong.
  const findings = checkConsistency(parsed.success ? parsed.data : data, { resolvePath });

  results.push({ file, name, kind: kind ?? 'build_plan', structural, findings, plan: parsed.success ? parsed.data : data });
}

// ── Report ────────────────────────────────────────────────────────────────────
const rollup = (plan) => {
  const ph = Array.isArray(plan?.phases) ? plan.phases : [];
  return `${ph.filter((p) => p?.status === 'done').length}/${ph.length}`;
};

if (BOARD) {
  const plans = results.filter((r) => !r.unreadable && r.kind === 'build_plan' && r.plan);
  const others = results.filter((r) => r.unreadable || r.kind !== 'build_plan');
  const w = Math.max(4, ...plans.map((r) => r.name.length));

  const open = plans.filter((r) => r.plan?.status !== 'done');
  const closed = plans.filter((r) => r.plan?.status === 'done');

  const line = (r) => {
    const mark = r.structural.length ? '❌' : r.findings.length ? '⚠️ ' : '✅';
    const drift = r.structural.length
      ? `${r.structural.length} schema`
      : r.findings.length
        ? r.findings.map((f) => f.code).join(' ')
        : '';
    return `  ${mark} ${r.name.padEnd(w)}  ${String(r.plan?.status ?? '?').padEnd(12)} ${rollup(r.plan).padEnd(6)} ${String(r.plan?.next ?? '?').slice(0, 10).padEnd(11)} ${drift}`;
  };

  console.log(`\n  ${' '.repeat(w + 3)}STATUS       PHASES NEXT        DRIFT`);
  console.log(`  OPEN (${open.length})`);
  open.forEach((r) => console.log(line(r)));
  console.log(`\n  CLOSED (${closed.length})`);
  closed.forEach((r) => console.log(line(r)));
  if (others.length) {
    console.log(`\n  NOT BUILD PLANS (${others.length})`);
    others.forEach((r) => console.log(`  ⊘  ${r.name.padEnd(w)}  ${r.unreadable ?? `kind=${r.kind ?? 'UNKNOWN'}`}`));
  }
}

for (const r of results) {
  if (r.unreadable) {
    console.error(`❌ ${r.file}: ${r.unreadable}`);
    continue;
  }
  if (r.kind !== 'build_plan') {
    if (!QUIET) console.log(`⊘  ${r.file}: skipped — kind=${r.kind} (not a build plan)`);
    continue;
  }
  if (r.structural.length === 0 && r.findings.length === 0) {
    if (!QUIET) {
      const p = r.plan;
      console.log(`✅ ${r.file}: valid (project=${p.project}, status=${p.status}, next=${p.next}, phases=${p.phases.length})`);
    }
    continue;
  }
  if (BOARD) continue; // the board already summarised it

  if (r.structural.length) {
    console.error(`❌ ${r.file}: ${r.structural.length} schema violation(s):`);
    for (const s of r.structural) console.error(`   • ${s}`);
  }
  if (r.findings.length) {
    const label = STRICT ? '❌' : '⚠️ ';
    console.error(`${label} ${r.file}: ${r.findings.length} state inconsistency(ies):`);
    for (const f of r.findings) console.error(`   • [${f.code}] ${f.where}: ${f.message}`);
  }
}

// ── Verdict ───────────────────────────────────────────────────────────────────
const unreadable = results.filter((r) => r.unreadable).length;
const structurallyBad = results.filter((r) => r.structural.length).length;
const inconsistent = results.filter((r) => !r.structural.length && r.findings.length).length;
const clean = results.filter((r) => !r.unreadable && r.kind === 'build_plan' && !r.structural.length && !r.findings.length).length;
const skipped = results.filter((r) => !r.unreadable && r.kind !== 'build_plan').length;

console.log(
  `\n${clean} clean · ${structurallyBad} malformed · ${inconsistent} inconsistent · ${skipped} skipped` +
    (unreadable ? ` · ${unreadable} unreadable` : ''),
);

if (structurallyBad || unreadable) process.exit(1);
if (inconsistent) process.exit(STRICT ? 1 : 3);
process.exit(0);
