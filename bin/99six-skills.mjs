#!/usr/bin/env node
/**
 * 99six-skills: installs skills and agents from this pack into Claude Code, Codex and other coding agents.
 *
 *   npx 99six-skills                 the menu: pick with space, enter to install
 *   npx 99six-skills --list          print everything in the pack
 *   npx 99six-skills --all           install everything, no menu
 *   npx 99six-skills --skill gqnr --skill one-shot-debugger     install by name (an agent's name works too)
 *
 * Options for the no-menu forms:
 *   --to <tool>     claude, codex, cursor, gemini, copilot, opencode, windsurf, hermes, openclaw, project, or
 *                   all (every tool found on this machine). Repeat it for more than one. Default: all
 *   --force         replace what is already there; the old one moves to .99six-backup first
 *   --home <dir>    use <dir> as the home folder (for trying it out without touching your setup)
 *
 * The menu needs a real terminal. Piped or in CI, use --list, --all or --skill.
 * What it writes: only the picked folders under the chosen tool's skills/ and agents/ folders (lib/install.mjs).
 * Exit code: 0 done, 1 something failed or a name was not found, 130 left with q.
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { install, isInstalled, loadCatalog, ROOT, TARGET_ALIASES, targets } from '../lib/install.mjs';
import { initialState, render, splitKeys, step } from '../lib/tui.mjs';

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const values = (flag) => args.flatMap((a, i) => (a === flag && args[i + 1] ? args[i + 1].split(',') : []));
const out = (line = '') => process.stdout.write(`${line}\n`);

if (has('--help') || has('-h')) {
  out(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(2, 18).map((l) => l.replace(/^ \* ?/, '')).join('\n'));
  process.exit(0);
}
if (has('--version') || has('-v')) { out(JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version); process.exit(0); }

const home = values('--home')[0] ? path.resolve(values('--home')[0]) : homedir();
const catalog = loadCatalog();
const shown = (p) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p);
// --home is for trying it out: then CLAUDE_CONFIG_DIR and HERMES_HOME are ignored, or the try would still write into
// the real Claude Code or Hermes folder (RAN 19 Dec: it did).
const allTargets = targets(home, process.cwd(), values('--home')[0] ? {} : process.env).map((t) => ({ ...t, shown: shown(t.skills) }));
// "All" = every tool found on this machine. On a machine with none of them, the shared folder most tools read.
const foundTargets = allTargets.some((t) => t.found) ? allTargets.filter((t) => t.found) : allTargets.filter((t) => t.id === 'shared');

if (has('--list')) {
  for (const group of catalog.groups) {
    out(`\n${group.title}: ${group.line}`);
    for (const it of catalog.items.filter((i) => i.group === group.id)) out(`  ${it.name.padEnd(24)}${it.blurb}`);
  }
  out(`\n${catalog.items.length} in the pack. Install with: npx 99six-skills`);
  process.exit(0);
}

/** Prints one line per result and returns the exit code. */
function report(results) {
  const by = (status) => results.filter((r) => r.status === status);
  for (const r of results) {
    if (r.status === 'skipped') continue;   // agents on a tool without agents: summed up below
    const sign = { installed: '+', replaced: '+', kept: '=', failed: '!' }[r.status];
    out(`  ${sign} ${r.item.name.padEnd(24)}${r.target.title}${r.status === 'installed' ? '' : `  (${r.status}: ${r.note})`}`);
  }
  const skipped = by('skipped');
  if (skipped.length) out(`  Agents are for Claude Code only: ${[...new Set(skipped.map((r) => r.item.name))].join(', ')} not copied to ${[...new Set(skipped.map((r) => r.target.title))].join(', ')}.`);
  out(`\n${by('installed').length + by('replaced').length} installed, ${by('kept').length} already there, ${by('failed').length} failed.`);
  if (by('kept').length) out('Already there means nothing was changed. Add --force to replace (the old one is kept in .99six-backup).');
  if (by('installed').length + by('replaced').length) out('Restart your agent, then try: gqnr how does this project start up?');
  return by('failed').length ? 1 : 0;
}

// No menu: --all or --skill.
if (has('--all') || values('--skill').length) {
  const names = values('--skill');
  const unknown = names.filter((n) => !catalog.items.some((it) => it.name === n));
  if (unknown.length) { out(`Not in the pack: ${unknown.join(', ')}. See: npx 99six-skills --list`); process.exit(1); }
  const items = has('--all') ? catalog.items : catalog.items.filter((it) => names.includes(it.name));
  const asked = values('--to').length ? values('--to') : ['all'];
  const ids = new Set(asked.flatMap((id) => (id === 'all' ? foundTargets.map((t) => t.id) : [TARGET_ALIASES[id] ?? id])));
  const badTo = [...ids].filter((id) => !allTargets.some((t) => t.id === id));
  if (badTo.length) { out(`Unknown --to: ${badTo.join(', ')}. See --help for the names.`); process.exit(1); }
  process.exit(report(install(items, allTargets.filter((t) => ids.has(t.id)), { replace: has('--force') })));
}

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  out('The menu needs a terminal. Use: npx 99six-skills --list, --all, or --skill <name>. See --help.');
  process.exit(1);
}

// The menu. Every tool found on this machine starts ticked, so one enter installs for all of them.
const menuTargets = allTargets.map((t) => ({ ...t, preselect: foundTargets.includes(t) }));
const firstTarget = menuTargets.find((t) => t.preselect);
const installedIds = new Set(catalog.items.filter((it) => isInstalled(it, firstTarget)).map((it) => it.id));
let state = initialState(catalog, menuTargets, installedIds);

const KEYS = { '\x1b[A': 'up', '\x1b[B': 'down', '\x1b[C': 'right', '\x1b[D': 'left', '\x1bOA': 'up', '\x1bOB': 'down', '\x1bOC': 'right', '\x1bOD': 'left', k: 'up', j: 'down', l: 'right', h: 'left', '\t': 'right',
  ' ': 'space', '\r': 'enter', '\n': 'enter', a: 'all', A: 'everything', b: 'back', '\x1b': 'back', '\x7f': 'back', q: 'quit', '\x03': 'quit' };
const draw = () => process.stdout.write(`\x1b[H\x1b[2J${render(state, process.stdout.columns, process.stdout.rows).join('\n')}`);
const leave = () => { process.stdout.write('\x1b[?25h\x1b[?1049l'); process.stdin.setRawMode(false); process.stdin.pause(); };

process.stdout.write('\x1b[?1049h\x1b[?25l');   // the menu gets its own screen; the terminal's history comes back on exit
process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
process.stdout.on('resize', draw);
draw();
process.stdin.on('data', (data) => { for (const press of splitKeys(data)) onKey(press); });
function onKey(press) {
  const key = KEYS[press];
  if (!key || state.screen === 'run') return;
  state = step(state, key);
  if (state.screen === 'quit') { leave(); process.exit(130); }
  if (state.screen === 'run') {
    leave();
    const items = catalog.items.filter((it) => state.picked.has(it.id));
    out(`99six skills: installing ${items.length}`);
    process.exit(report(install(items, menuTargets.filter((t) => state.where.has(t.id)), { replace: true })));   // picked in the menu = asked for; old ones are backed up
  }
  draw();
}
