/**
 * install.mjs: where the pack's skills and agents go on someone's machine, and the copy itself.
 *
 * A skill is a folder (skills/<group>/<name>/ with a SKILL.md). An agent is one file (agents/<name>.md), and only
 * Claude Code reads those. Each target names the folder a tool reads its skills from.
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
 *
 * Which tool reads which folder comes from the skills installer's own table (vercel-labs/skills,
 * src/agents/definitions.ts, read 19 Dec 2026): most tools now read the shared ~/.agents/skills, and only a few keep a
 * folder of their own. When a tool is added or moves, change it here and nowhere else.
 *   agents: null = this tool has no subagents, so agents are skipped there.
 *   found:  true when the tool's own folder exists on this machine. tools: which shared-folder tools were found.
 */
export const SHARED_TOOLS = [   // [name, folder under home that shows the tool is installed]
  ['Codex', '.codex'], ['Cursor', '.cursor'], ['Gemini CLI', '.gemini'], ['GitHub Copilot', '.copilot'], ['OpenCode', '.config/opencode'],
  ['Windsurf', '.codeium/windsurf'], ['Goose', '.config/goose'], ['Cline', '.cline'], ['Roo Code', '.roo'], ['Kiro', '.kiro'],
  ['Amp', '.config/amp'], ['Qwen Code', '.qwen'], ['Warp', '.warp'], ['Droid', '.factory'], ['Pi', '.pi/agent'],
];
export function targets(home, cwd, env = process.env) {
  const at = (...parts) => path.join(home, ...parts);
  const hermes = env.HERMES_HOME?.trim() || at('.hermes');
  const claude = env.CLAUDE_CONFIG_DIR?.trim() || at('.claude');
  const openclaw = ['.openclaw', '.clawdbot', '.moltbot'].map((d) => at(d)).find(existsSync) ?? at('.openclaw');
  const tools = SHARED_TOOLS.filter(([, dir]) => existsSync(at(dir))).map(([name]) => name);
  return [
    { id: 'claude', title: 'Claude Code', skills: path.join(claude, 'skills'), agents: path.join(claude, 'agents'), found: existsSync(claude) },
    { id: 'shared', title: 'Codex, Cursor, Gemini and most others', skills: at('.agents/skills'), agents: null, found: tools.length > 0 || existsSync(at('.agents')), tools },
    { id: 'hermes', title: 'Hermes', skills: path.join(hermes, 'skills'), agents: null, found: existsSync(hermes) },
    { id: 'openclaw', title: 'OpenClaw', skills: path.join(openclaw, 'skills'), agents: null, found: existsSync(openclaw) },
    { id: 'project', title: 'This project, Claude Code', skills: path.join(cwd, '.claude/skills'), agents: path.join(cwd, '.claude/agents'), found: false, local: true },
    { id: 'project-shared', title: 'This project, other tools', skills: path.join(cwd, '.agents/skills'), agents: null, found: false, local: true },
  ];
}
/** Other names people type for --to. Every tool that reads the shared folder is an alias of "shared". */
export const TARGET_ALIASES = { codex: 'shared', openai: 'shared', cursor: 'shared', gemini: 'shared', copilot: 'shared', opencode: 'shared', windsurf: 'shared', goose: 'shared', cline: 'shared', roo: 'shared', kiro: 'shared', amp: 'shared', 'claude-code': 'claude' };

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
