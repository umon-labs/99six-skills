#!/usr/bin/env node
/**
 * install.mjs — puts hookem's five entries into ~/.claude/settings.json, or takes them out.
 *
 *   node install.mjs              dry run: prints what would change, writes nothing
 *   node install.mjs --apply      backs settings.json up beside itself, then writes
 *   node install.mjs --uninstall  removes hookem's entries and restores the original statusline
 *   node install.mjs --status     is it installed, and what did the log record lately
 *
 * The merge itself is hookem.mjs §mergeSettings / §unmergeSettings (pure, unit-tested); this file
 * is only the disk half. The statusline command that was there before is saved in
 * ~/.claude/hookem/config.json, which is what the wrapper runs and what --uninstall puts back.
 *
 * @build skill hookem · 2026-09-20
 * @why  dry run by default: settings.json is read by every live session on the machine, so a
 *       write is something Al sees first. NEVER DELETE WITHOUT BACKUP: every write is preceded by
 *       a timestamped copy, and --uninstall restores rather than forgets.
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync, constants } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeSettings, unmergeSettings, PATHS } from './hooks/hookem.mjs';

const SETTINGS = join(homedir(), '.claude', 'settings.json');
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'hooks', 'hookem.mjs');
const mode = process.argv[2] || '--dry-run';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
/** Local time, like every other `.bak-*` on this machine — a UTC stamp reads two hours off. */
const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

function backupAndWrite(next) {
  // Nothing to change means nothing to write: a second --apply must not pile up backups of the
  // already-installed file, because "the newest backup" is what someone restores in a hurry.
  if (JSON.stringify(next) === JSON.stringify(current)) {
    console.log('[hookem] event=settings_unchanged — already in the requested state, nothing written');
    return;
  }
  const bak = `${SETTINGS}.bak-hookem-${stamp()}`;
  // COPYFILE_EXCL: a backup never replaces a backup. RAN 2026-09-20: two --apply runs inside one
  // minute shared a filename and the second overwrote the only pre-install copy.
  copyFileSync(SETTINGS, bak, constants.COPYFILE_EXCL);
  writeFileSync(SETTINGS, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`[hookem] event=settings_written file=${SETTINGS} backup=${bak}`);
}

function summary(settings) {
  const ours = Object.entries(settings.hooks || {})
    .filter(([, entries]) => entries.some((e) => (e.hooks || []).some((h) => (h.command || '').includes('hookem.mjs'))))
    .map(([event]) => event);
  return { hooks: ours, statusLine: settings.statusLine?.command || '(none)' };
}

const current = read(SETTINGS);

if (mode === '--status') {
  console.log(JSON.stringify({ installed: summary(current), config: existsSync(PATHS.CONFIG_FILE) ? read(PATHS.CONFIG_FILE) : null }, null, 2));
  if (existsSync(PATHS.LOG_FILE)) console.log(readFileSync(PATHS.LOG_FILE, 'utf8').trim().split('\n').slice(-8).join('\n'));
} else if (mode === '--uninstall') {
  const saved = existsSync(PATHS.CONFIG_FILE) ? read(PATHS.CONFIG_FILE).wrappedStatusline : null;
  backupAndWrite(unmergeSettings(current, saved));
  console.log(`[hookem] event=uninstalled statusline_restored=${JSON.stringify(saved)}`);
} else {
  const { settings, wrappedStatusline } = mergeSettings(current, SCRIPT);
  console.log('[hookem] before:', JSON.stringify(summary(current)));
  console.log('[hookem] after: ', JSON.stringify(summary(settings)));
  if (current.autoContinueAtUsageLimit === false) {
    console.log('[hookem] WARNING autoContinueAtUsageLimit is false: the built-in wait is OFF, so nothing continues at the reset. Turn it on in /config.');
  }
  if (mode === '--apply') {
    if (wrappedStatusline !== null) {
      mkdirSync(PATHS.HOME_DIR, { recursive: true });
      writeFileSync(PATHS.CONFIG_FILE, `${JSON.stringify({ wrappedStatusline }, null, 2)}\n`);
      console.log(`[hookem] event=config_written file=${PATHS.CONFIG_FILE} wrapped=${JSON.stringify(wrappedStatusline)}`);
    }
    backupAndWrite(settings);
  } else {
    console.log('[hookem] dry run — nothing written. Re-run with --apply.');
  }
}
