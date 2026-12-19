/**
 * The copy, tested against a temp folder standing in for someone's home. Nothing here touches the real home folder.
 * Run: npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { install, isInstalled, loadCatalog, ROOT, targets } from '../lib/install.mjs';

const catalog = loadCatalog();
const home = () => mkdtempSync(path.join(tmpdir(), '99six-skills-test-'));
const item = (id) => catalog.items.find((it) => it.id === id);

test('every item in the catalogue exists in the pack', () => {
  for (const it of catalog.items) {
    const file = it.kind === 'agent' ? path.join(ROOT, 'agents', `${it.name}.md`) : path.join(ROOT, 'skills', it.group, it.name, 'SKILL.md');
    assert.ok(existsSync(file), `${it.id} is in catalog.json but ${file} is missing`);
  }
});

test('a skill lands as a folder, an agent as one file, for Claude Code', () => {
  const [claude] = targets(home(), '/nowhere');
  const results = install([item('skill:gqnr'), item('agent:one-shot-debugger'), item('skill:one-shot-debugger')], [claude]);
  assert.deepEqual(results.map((r) => r.status), ['installed', 'installed', 'installed']);
  assert.ok(existsSync(path.join(claude.skills, 'gqnr/SKILL.md')));
  assert.ok(existsSync(path.join(claude.skills, 'one-shot-debugger/SKILL.md')));
  assert.ok(existsSync(path.join(claude.agents, 'one-shot-debugger.md')));
  assert.ok(isInstalled(item('skill:gqnr'), claude));
});

test('a skill with scripts arrives whole', () => {
  const [claude] = targets(home(), '/nowhere');
  install([item('skill:hookem')], [claude]);
  assert.ok(existsSync(path.join(claude.skills, 'hookem/hooks/hookem.mjs')));
});

test('agents are skipped where the tool has none', () => {
  const codex = targets(home(), '/nowhere').find((t) => t.id === 'codex');
  const [result] = install([item('agent:build-planner')], [codex]);
  assert.equal(result.status, 'skipped');
  assert.ok(!existsSync(path.join(path.dirname(codex.skills), 'agents')));
});

test('what is already there is kept unless replace is on, and then it is backed up first', () => {
  const [claude] = targets(home(), '/nowhere');
  const mine = path.join(claude.skills, 'gqnr');
  mkdirSync(mine, { recursive: true });
  writeFileSync(path.join(mine, 'SKILL.md'), 'my own version');

  assert.equal(install([item('skill:gqnr')], [claude])[0].status, 'kept');
  assert.equal(readFileSync(path.join(mine, 'SKILL.md'), 'utf8'), 'my own version');

  const [replaced] = install([item('skill:gqnr')], [claude], { replace: true, stamp: 'STAMP' });
  assert.equal(replaced.status, 'replaced');
  assert.equal(readFileSync(path.join(claude.skills, '.99six-backup/STAMP/gqnr/SKILL.md'), 'utf8'), 'my own version');
  assert.match(readFileSync(path.join(mine, 'SKILL.md'), 'utf8'), /^---\nname: gqnr/);
});

test('the command: --list names everything, --skill installs into --home, an unknown name exits 1', () => {
  const bin = path.join(ROOT, 'bin/99six-skills.mjs');
  const list = execFileSync('node', [bin, '--list'], { encoding: 'utf8' });
  for (const it of catalog.items) assert.ok(list.includes(it.name), `--list misses ${it.name}`);

  const dir = home();
  const out = execFileSync('node', [bin, '--skill', 'gqnr,SirDesignsalot', '--to', 'claude', '--to', 'codex', '--home', dir], { encoding: 'utf8' });
  assert.match(out, /3 installed, 0 already there, 0 failed/);
  assert.deepEqual(readdirSync(path.join(dir, '.claude/skills')), ['gqnr']);
  assert.deepEqual(readdirSync(path.join(dir, '.claude/agents')), ['SirDesignsalot.md']);
  assert.deepEqual(readdirSync(path.join(dir, '.codex/skills')), ['gqnr']);

  // Both exit 1 and say why on the screen.
  assert.throws(() => execFileSync('node', [bin, '--skill', 'nope', '--home', dir], { encoding: 'utf8', stdio: 'pipe' }), (e) => e.status === 1 && /Not in the pack: nope/.test(e.stdout));
  assert.throws(() => execFileSync('node', [bin], { encoding: 'utf8', stdio: 'pipe' }), (e) => e.status === 1 && /The menu needs a terminal/.test(e.stdout));
});
