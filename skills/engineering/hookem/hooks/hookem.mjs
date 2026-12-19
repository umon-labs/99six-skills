#!/usr/bin/env node
/**
 * hookem.mjs — keeps a fleet of Claude Code sessions working across an account usage limit.
 *
 *   node hookem.mjs statusline      statusLine wrapper: records rate_limits, then runs the real one
 *   node hookem.mjs post-tool       PostToolUse: one warning per window at >= 95 % used
 *   node hookem.mjs stop-failure    StopFailure(rate_limit): marker + keep the Mac awake + notify
 *   node hookem.mjs prompt-submit   UserPromptSubmit: tells the resumed session its workers died
 *   node hookem.mjs notification    Notification(quota_auto_resume_*): log, and ping Al when stuck
 *
 * WHAT IS BUILT IN AND WHAT IS NOT (docs read 2026-09-20, Claude Code 2.1.278). Since v2.1.234
 * the main interactive session already waits at a usage limit and continues by itself after the
 * reset (`autoContinueAtUsageLimit`, default true). hookem does NOT re-implement that. It covers
 * the four ways that wait was seen or documented to fail:
 *   1. the Mac sleeps > 30 min  -> the wait goes stale and needs Enter   -> caffeinate until reset
 *   2. subagents and teammates killed by the 429 never resume (RAN 2026-09-20: an Opus builder
 *      and a Haiku researcher both ended `failed`), and the fixed continuation prompt does not
 *      know that                                                         -> resume checklist
 *   3. the kill lands mid-edit with no report                            -> 95 % checkpoint warning
 *   4. the wait ends without continuing (stale / disabled)               -> a macOS notification
 *
 * DATA PATH. Only the statusline receives `rate_limits` (five_hour / seven_day, used_percentage
 * + resets_at). So the statusline wrapper writes a bridge file and the hooks read it — the same
 * pattern gsd-statusline.js -> gsd-context-monitor.js already uses for context usage here.
 *
 * EVERY HANDLER EXITS 0 AND NEVER BLOCKS. A UserPromptSubmit hook that blocks the continuation
 * prompt ends the built-in wait (docs: interactive-mode §Wait for a usage limit to reset), and
 * StopFailure ignores output anyway. A failure in here is logged and swallowed, on purpose:
 * this file runs inside every live session on the account.
 *
 * @build skill hookem · 2026-09-20 (Al: "stop at 95 %, wait for the reset, continue by a hook")
 * @why  rejected: a launchd job running `claude -p --resume` at the reset — it forks the
 *       conversation into a headless run beside the open terminal instead of continuing it;
 *       rejected: editing gsd-statusline.js — GSD updates itself and would drop the edit.
 */
import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Warn when the fullest window reaches this. Al's number; override with HOOKEM_THRESHOLD. */
export const DEFAULT_THRESHOLD_PCT = 95;
/** Extra seconds awake after the reset, so the continuation is sent before the Mac may sleep. */
const CAFFEINATE_MARGIN_S = 300;
/** Never hold the Mac awake longer than this: a weekly reset can be days away. */
const CAFFEINATE_CAP_S = 6 * 3600;
/** A bridge older than this describes a session that stopped talking to the API; ignore it. */
const BRIDGE_MAX_AGE_S = 15 * 60;
/** The substring that identifies a hookem entry in settings.json (install and uninstall). */
const MARK = 'hookem.mjs';

const HOME_DIR = join(homedir(), '.claude', 'hookem');
const STATE_DIR = join(HOME_DIR, 'state');
const LOG_FILE = join(HOME_DIR, 'hookem.log');
const CONFIG_FILE = join(HOME_DIR, 'config.json');

const hhmm = (epochS) => {
  const d = new Date(epochS * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * The reset moment named in a usage-limit error line, as epoch seconds.
 *
 * @param {string|undefined} message e.g. "You've hit your session limit · resets 5:10am (Europe/Amsterdam)"
 * @param {Date} now the clock; the time is read as the NEXT local occurrence after it
 * @returns {number|null} null when the line names no valid time — never a guess
 */
export function parseResetFromMessage(message, now) {
  const m = /resets\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(message || '');
  if (!m) return null;
  const hour12 = Number(m[1]);
  const minute = Number(m[2] || 0);
  if (hour12 < 1 || hour12 > 12 || minute > 59) return null;
  const hour = (hour12 % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return Math.floor(at.getTime() / 1000);
}

/** A window at or above this is the one that caused a rate_limit kill; below it, it did not. */
const FULL_WINDOW_PCT = 99;

/**
 * When the limit that just killed the turn resets, and which source said so.
 *
 * @param {{name: string, used: number, resets_at: number}|null} win the binding window, if known
 * @param {string} message the error line(s) from StopFailure
 * @param {Date} now
 * @returns {{resets_at: number|null, source: 'bridge'|'message'|'bridge_not_full'|'unknown'}}
 *          `bridge_not_full` = no time in the message, so the nearest known window stands in
 */
export function resolveReset(win, message, now) {
  if (win && win.used >= FULL_WINDOW_PCT) return { resets_at: win.resets_at, source: 'bridge' };
  const parsed = parseResetFromMessage(message, now);
  if (parsed != null) return { resets_at: parsed, source: 'message' };
  if (win) return { resets_at: win.resets_at, source: 'bridge_not_full' };
  return { resets_at: null, source: 'unknown' };
}

/**
 * The window that will stop the account first: the fullest one whose reset is still ahead.
 *
 * @param {object|undefined} limits the statusline's `rate_limits` object
 * @param {Date} now
 * @returns {{name: string, used: number, resets_at: number}|null}
 */
export function bindingWindow(limits, now) {
  const nowS = now.getTime() / 1000;
  let best = null;
  for (const name of ['five_hour', 'seven_day', 'spend_limit']) {
    const w = limits?.[name];
    if (!w || typeof w.used_percentage !== 'number' || !(w.resets_at > nowS)) continue;
    if (!best || w.used_percentage > best.used) best = { name, used: w.used_percentage, resets_at: w.resets_at };
  }
  return best;
}

/**
 * Whether this tool call gets the checkpoint warning: once per window per reset.
 *
 * @param {{name: string, used: number, resets_at: number}|null} win
 * @param {{warned?: Record<string, number>}} state this session's state file
 * @param {number} thresholdPct
 */
export function shouldWarn(win, state, thresholdPct) {
  if (!win || win.used < thresholdPct) return false;
  return state?.warned?.[win.name] !== win.resets_at;
}

/** The checkpoint warning Claude reads at the threshold. */
export function warningText(win) {
  return `HOOKEM: the account's ${win.name.replace('_', '-')} usage window is at ${Math.floor(win.used)}% `
    + `and resets at ${hhmm(win.resets_at)}. The kill will land mid-turn with no warning. NOW: `
    + 'launch no new agents or workers and start no long multi-step edit; checkpoint — write what '
    + 'landed, what is owed and what is uncommitted to the plan yaml or a handoff file; finish the '
    + 'step in hand in small verified pieces. Running shell commands are safe (they use no quota). '
    + 'This session continues by itself after the reset; your subagents will not.';
}

/** The context the resumed session gets with its continuation prompt. */
export function resumeText(marker) {
  const reset = marker.resets_at ? ` (reset ${hhmm(marker.resets_at)})` : '';
  return `HOOKEM: this session was stopped by the account usage limit at ${hhmm(marker.limited_at)}${reset}; `
    + 'usage is available again. Before continuing: (1) every subagent, teammate and workflow '
    + 'agent that was running died with a 429 and they do not resume on their own — list them; '
    + '(2) their last reports never arrived, so verify what they actually landed with git status, '
    + 'mtimes and a test run, not from memory; (3) re-dispatch or finish per the plan yaml, and '
    + 'log the kill there. Other sessions on this account resumed at the same moment.';
}

/**
 * How long to keep the Mac awake so the built-in wait does not go stale.
 *
 * @param {number|null} resetsAt epoch seconds, or null when unknown
 * @param {Date} now
 * @returns {number} seconds; 0 when the reset has passed
 */
export function caffeinateSeconds(resetsAt, now) {
  if (resetsAt == null) return CAFFEINATE_CAP_S;
  const wait = Math.ceil(resetsAt - now.getTime() / 1000);
  if (wait <= 0) return 0;
  return Math.min(wait + CAFFEINATE_MARGIN_S, CAFFEINATE_CAP_S);
}

const isOurs = (entry) => (entry.hooks || []).some((h) => (h.command || '').includes(MARK));

/**
 * settings.json with hookem installed. Pure: returns a new object, the input is not mutated.
 *
 * @param {object} settings the parsed user settings
 * @param {string} scriptPath absolute path of this file
 * @returns {{settings: object, wrappedStatusline: string|null}} wrappedStatusline is the
 *          command the wrapper must run, or null when nothing was (newly) wrapped
 */
export function mergeSettings(settings, scriptPath) {
  const out = structuredClone(settings);
  const cmd = (sub) => `node "${scriptPath}" ${sub}`;
  const add = (event, entry) => {
    out.hooks ??= {};
    out.hooks[event] ??= [];
    if (!out.hooks[event].some(isOurs)) out.hooks[event].unshift(entry);
  };
  add('StopFailure', { matcher: 'rate_limit', hooks: [{ type: 'command', command: cmd('stop-failure'), timeout: 10 }] });
  add('PostToolUse', { matcher: 'Bash|Edit|Write|MultiEdit|Agent|Task', hooks: [{ type: 'command', command: cmd('post-tool'), timeout: 5 }] });
  add('UserPromptSubmit', { hooks: [{ type: 'command', command: cmd('prompt-submit'), timeout: 5 }] });
  add('Notification', {
    matcher: 'quota_auto_resume_fired|quota_auto_resume_stale|quota_auto_resume_disabled',
    hooks: [{ type: 'command', command: cmd('notification'), timeout: 10 }],
  });
  let wrappedStatusline = null;
  const current = out.statusLine?.command || '';
  if (!current.includes(MARK)) {
    wrappedStatusline = current;
    out.statusLine = { ...(out.statusLine || { type: 'command' }), command: cmd('statusline') };
  }
  return { settings: out, wrappedStatusline };
}

/**
 * settings.json with hookem removed and the original statusline back. Pure.
 *
 * @param {object} settings
 * @param {string|null} wrappedStatusline the command saved at install time
 */
export function unmergeSettings(settings, wrappedStatusline) {
  const out = structuredClone(settings);
  for (const event of Object.keys(out.hooks || {})) {
    out.hooks[event] = out.hooks[event].filter((entry) => !isOurs(entry));
    if (out.hooks[event].length === 0) delete out.hooks[event];
  }
  if ((out.statusLine?.command || '').includes(MARK)) {
    if (wrappedStatusline) out.statusLine.command = wrappedStatusline;
    else delete out.statusLine;
  }
  return out;
}

// ---- IO half. Everything below touches disk or a process, and nothing below is exported. ----

function log(event, fields) {
  try {
    mkdirSync(HOME_DIR, { recursive: true });
    appendFileSync(LOG_FILE, `${JSON.stringify({ ts: new Date().toISOString(), event, ...fields })}\n`);
  } catch { /* the log is best-effort: a full disk must not break a session's hook */ }
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
// session_id becomes part of a path: keep it to the characters a UUID uses.
const safeId = (id) => String(id || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'unknown';
const statePath = (id) => join(STATE_DIR, `session-${safeId(id)}.json`);
const bridgePath = (id) => join(STATE_DIR, `bridge-${safeId(id)}.json`);
const LATEST_BRIDGE = join(STATE_DIR, 'bridge-latest.json');

function writeJson(file, data) {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(file, JSON.stringify(data));
}

/** The freshest rate_limits known: this session's bridge, else any session's (limits are account-wide). */
function freshLimits(sessionId, now) {
  for (const file of [bridgePath(sessionId), LATEST_BRIDGE]) {
    const b = readJson(file);
    if (b && now.getTime() / 1000 - b.ts <= BRIDGE_MAX_AGE_S) return b.rate_limits;
  }
  return null;
}

/** HOOKEM_DRY=1 logs what would happen and starts nothing: for smoke runs, never for a session. */
const DRY = process.env.HOOKEM_DRY === '1';

function notifyMac(title, body) {
  if (process.platform !== 'darwin' || DRY) return;
  const q = (s) => s.replace(/[\\"]/g, ' ');
  spawn('osascript', ['-e', `display notification "${q(body)}" with title "${q(title)}" sound name "Glass"`],
    { detached: true, stdio: 'ignore' }).unref();
}

const handlers = {
  /** statusLine wrapper: record rate_limits, then hand the same stdin to the real statusline. */
  statusline(input, raw) {
    try {
      if (input?.rate_limits) {
        const bridge = { ts: Math.floor(Date.now() / 1000), session_id: input.session_id, rate_limits: input.rate_limits };
        writeJson(bridgePath(input.session_id), bridge);
        writeJson(LATEST_BRIDGE, bridge);
      }
    } catch (err) { log('statusline_bridge_error', { error: String(err) }); }
    const wrapped = readJson(CONFIG_FILE)?.wrappedStatusline;
    if (!wrapped) return;
    const run = spawnSync('sh', ['-c', wrapped], { input: raw, encoding: 'utf8', timeout: 4000 });
    if (run.stdout) process.stdout.write(run.stdout);
    if (run.error) log('statusline_wrapped_error', { wrapped, error: String(run.error) });
  },

  'post-tool'(input) {
    const now = new Date();
    const win = bindingWindow(freshLimits(input.session_id, now), now);
    const state = readJson(statePath(input.session_id)) || {};
    const threshold = Number(process.env.HOOKEM_THRESHOLD) || DEFAULT_THRESHOLD_PCT;
    if (!shouldWarn(win, state, threshold)) return;
    writeJson(statePath(input.session_id), { ...state, warned: { ...(state.warned || {}), [win.name]: win.resets_at } });
    log('threshold_warning', { session: input.session_id, window: win.name, used: win.used, resets_at: win.resets_at, cwd: input.cwd });
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: warningText(win) } }));
  },

  'stop-failure'(input) {
    if (input.error !== 'rate_limit') return;
    const now = new Date();
    const win = bindingWindow(freshLimits(input.session_id, now), now);
    const text = `${input.last_assistant_message || ''} ${input.error_details || ''}`;
    const { resets_at: resetsAt, source } = resolveReset(win, text, now);
    const state = readJson(statePath(input.session_id)) || {};
    writeJson(statePath(input.session_id), { ...state, limited: { limited_at: Math.floor(now.getTime() / 1000), resets_at: resetsAt, cwd: input.cwd } });
    const awake = caffeinateSeconds(resetsAt, now);
    if (process.platform === 'darwin' && awake > 0 && !DRY) {
      spawn('caffeinate', ['-i', '-t', String(awake)], { detached: true, stdio: 'ignore' }).unref();
    }
    log('rate_limited', { session: input.session_id, cwd: input.cwd, resets_at: resetsAt, source, caffeinate_s: awake, message: text.trim().slice(0, 200) });
    notifyMac('Claude hit the usage limit', resetsAt ? `Continues by itself at ${hhmm(resetsAt)}. Keep the terminal open.` : 'Continues by itself after the reset. Keep the terminal open.');
  },

  'prompt-submit'(input) {
    const state = readJson(statePath(input.session_id));
    const marker = state?.limited;
    if (!marker) return;
    const nowS = Date.now() / 1000;
    // A prompt typed DURING the wait is Al's own; the limit is still on, so the marker stays.
    if (marker.resets_at && nowS < marker.resets_at - 60) return;
    const { limited, ...rest } = state;
    writeJson(statePath(input.session_id), rest);
    log('resumed', { session: input.session_id, cwd: input.cwd, waited_s: Math.round(nowS - marker.limited_at) });
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: resumeText(marker) } }));
  },

  notification(input) {
    const type = input.notification_type || input.type || '';
    log('notification', { session: input.session_id, type, cwd: input.cwd, message: input.message });
    if (type === 'quota_auto_resume_stale') notifyMac('Claude is waiting for Enter', `The limit reset while the Mac slept — ${input.cwd || 'a session'} needs Enter to continue.`);
    if (type === 'quota_auto_resume_disabled') notifyMac('Claude did not continue', `Auto-continue stopped in ${input.cwd || 'a session'} — send a prompt or /rate-limit-options.`);
  },
};

function main() {
  const sub = process.argv[2];
  if (!handlers[sub]) { process.stderr.write(`hookem: unknown subcommand ${sub}\n`); return; }
  let raw = '';
  try { raw = readFileSync(0, 'utf8'); } catch { /* no stdin: handled as an empty event */ }
  let input = null;
  try { input = raw ? JSON.parse(raw) : null; } catch (err) { log('bad_stdin', { sub, error: String(err) }); }
  // An event with no session is not an event. The statusline is the one exception: it must
  // still run the wrapped command, or a malformed payload blanks the bar in every session.
  if (!input?.session_id && sub !== 'statusline') { log('no_session', { sub }); return; }
  try { handlers[sub](input || {}, raw); } catch (err) { log('handler_error', { sub, error: String(err?.stack || err) }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { main(); process.exitCode = 0; }

/** Where hookem keeps its state, log and config — read by install.mjs so the two cannot disagree. */
export const PATHS = { HOME_DIR, STATE_DIR, LOG_FILE, CONFIG_FILE };
