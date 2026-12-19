/**
 * install.mjs: where the pack's skills and agents go on someone's machine, and the copy itself.
 *
 * A skill is a folder (skills/<group>/<name>/ with a SKILL.md). An agent is one file (agents/<name>.md), and only
 * Claude Code reads those. Each TARGET names the folder an agent tool reads its skills from.
 *
 * Rule: nothing a person already has is ever lost. When a skill or agent with the same name is already there:
 *   - replace = false (the default for flags): it is skipped and reported as "kept".
 *   - replace = true (the person picked it in the menu, or passed --force): the existing one is first moved to
 *     <base>/.99six-backup/<stamp>/ and then replaced. The result says where the backup is.
 *
 * Used by bin/99six-skills.mjs. Tested in test/install.test.mjs against a temp folder.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The catalogue (catalog.json): groups in menu order, and every skill and agent with its one-line blurb. */
export function loadCatalog() {
  const { groups, items } = JSON.parse(readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
  return {
    groups,
    items: items.map((it) => ({ kind: 'skill', ...it, id: `${it.kind ?? 'skill'}:${it.name}` })),
  };
}

/**
 * The places a pick can be installed. home = the person's home folder, cwd = the folder they ran the command in.
 * agents: null means this tool has no subagents, so agents are skipped there.
 */
export function targets(home, cwd) {
  return [
    { id: 'claude', title: 'Claude Code', skills: path.join(home, '.claude/skills'), agents: path.join(home, '.claude/agents'), probe: path.join(home, '.claude') },
    { id: 'codex', title: 'Codex', skills: path.join(home, '.codex/skills'), agents: null, probe: path.join(home, '.codex') },
    { id: 'shared', title: 'Cursor, OpenCode and others', skills: path.join(home, '.agents/skills'), agents: null, probe: path.join(home, '.agents') },
    { id: 'project', title: 'This project only', skills: path.join(cwd, '.claude/skills'), agents: path.join(cwd, '.claude/agents'), probe: cwd },
  ];
}

/** Where one item comes from in the pack and where it lands in a target. dest null = this target can't take it. */
export function plan(item, target) {
  if (item.kind === 'agent') {
    return { from: path.join(ROOT, 'agents', `${item.name}.md`), dest: target.agents && path.join(target.agents, `${item.name}.md`) };
  }
  return { from: path.join(ROOT, 'skills', item.group, item.name), dest: path.join(target.skills, item.name) };
}

export const isInstalled = (item, target) => { const { dest } = plan(item, target); return Boolean(dest) && existsSync(dest); };

/**
 * Copies the picked items into the picked targets.
 * @returns one result per item and target: { item, target, status: 'installed' | 'replaced' | 'kept' | 'skipped' | 'failed', note }
 *   kept = already there and replace was off; skipped = the target has no place for agents; failed = note has the error.
 */
export function install(items, chosenTargets, { replace = false, stamp = new Date().toISOString().replace(/[:.]/g, '-'), log = () => {} } = {}) {
  const results = [];
  for (const target of chosenTargets) {
    for (const item of items) {
      const { from, dest } = plan(item, target);
      const done = (status, note = '') => { results.push({ item, target, status, note }); log(`[99six-skills] event=${status} name=${item.name} kind=${item.kind} target=${target.id}${note ? ` note=${JSON.stringify(note)}` : ''}`); };
      if (!dest) { done('skipped', `${target.title} has no agents`); continue; }
      try {
        let status = 'installed', note = dest;
        if (existsSync(dest)) {
          if (!replace) { done('kept', 'already there'); continue; }
          const backupDir = path.join(path.dirname(dest), '.99six-backup', stamp);
          mkdirSync(backupDir, { recursive: true });
          renameSync(dest, path.join(backupDir, path.basename(dest)));   // the old one moves aside before anything is written
          status = 'replaced'; note = `old one kept in ${backupDir}`;
        }
        mkdirSync(path.dirname(dest), { recursive: true });
        cpSync(from, dest, { recursive: true });
        done(status, note);
      } catch (error) {
        done('failed', String(error.message ?? error));
      }
    }
  }
  return results;
}
