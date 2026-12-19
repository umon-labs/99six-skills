/**
 * hookem.test.mjs — the pure half of hookem: every decision the hooks make, with the clock
 * and the inputs passed in. No settings file, no state dir and no process is touched here.
 *
 *   node --test ~/.claude/skills/hookem/hooks/hookem.test.mjs
 *
 * @why the hooks run inside every live Claude session on the account; a wrong decision
 *      (a block on the continuation prompt, a warning on every tool call) costs all of them
 *      at once, so each decision is a function that can be run without a session.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseResetFromMessage, resolveReset, bindingWindow, shouldWarn, warningText, resumeText,
  caffeinateSeconds, mergeSettings, unmergeSettings, DEFAULT_THRESHOLD_PCT,
} from './hookem.mjs';

// 2026-09-20 02:01 local, the moment the builder died in the session this skill came from.
const NOW = new Date(2026, 8, 20, 2, 1, 0);
const epoch = (d) => Math.floor(d.getTime() / 1000);

test('parseResetFromMessage reads the wall-clock reset out of the real error line', () => {
  const at = parseResetFromMessage("You've hit your session limit · resets 5:10am (Europe/Amsterdam)", NOW);
  assert.equal(at, epoch(new Date(2026, 8, 20, 5, 10, 0)));
});

test('parseResetFromMessage: a time already past today means tomorrow; pm and bare hours parse', () => {
  assert.equal(parseResetFromMessage('resets 1:30am', NOW), epoch(new Date(2026, 8, 21, 1, 30, 0)));
  assert.equal(parseResetFromMessage('limit reached · resets 3pm', NOW), epoch(new Date(2026, 8, 20, 15, 0, 0)));
  assert.equal(parseResetFromMessage('resets 12:05am', NOW), epoch(new Date(2026, 8, 21, 0, 5, 0)));
  assert.equal(parseResetFromMessage('resets 12pm', NOW), epoch(new Date(2026, 8, 20, 12, 0, 0)));
});

test('parseResetFromMessage returns null rather than guessing', () => {
  assert.equal(parseResetFromMessage('API Error: Rate limit reached', NOW), null);
  assert.equal(parseResetFromMessage('', NOW), null);
  assert.equal(parseResetFromMessage(undefined, NOW), null);
  assert.equal(parseResetFromMessage('resets 25:99am', NOW), null);
});

test('resolveReset says WHERE the reset time came from, and the log repeats that', () => {
  const line = "You've hit your session limit · resets 5:10am (Europe/Amsterdam)";
  const at510 = epoch(new Date(2026, 8, 20, 5, 10, 0));
  // A window at the wall is the one that killed us: its exact epoch beats the rounded message.
  assert.deepEqual(resolveReset({ name: 'five_hour', used: 100, resets_at: 777 }, line, NOW), { resets_at: 777, source: 'bridge' });
  // A window that is NOT full did not cause this kill (RAN in the smoke run: another session's
  // 96 % bridge was credited with a reset the message had supplied).
  assert.deepEqual(resolveReset({ name: 'five_hour', used: 96.3, resets_at: 777 }, line, NOW), { resets_at: at510, source: 'message' });
  assert.deepEqual(resolveReset(null, line, NOW), { resets_at: at510, source: 'message' });
  assert.deepEqual(resolveReset({ name: 'seven_day', used: 96, resets_at: 777 }, 'API Error: Rate limit reached', NOW), { resets_at: 777, source: 'bridge_not_full' });
  assert.deepEqual(resolveReset(null, 'API Error: Rate limit reached', NOW), { resets_at: null, source: 'unknown' });
});

test('bindingWindow picks the fullest window that has not reset yet', () => {
  const limits = {
    five_hour: { used_percentage: 96.2, resets_at: epoch(NOW) + 3600 },
    seven_day: { used_percentage: 41, resets_at: epoch(NOW) + 86400 },
  };
  assert.deepEqual(bindingWindow(limits, NOW), { name: 'five_hour', used: 96.2, resets_at: epoch(NOW) + 3600 });
  // A window whose reset has passed is stale data, not a limit.
  limits.five_hour.resets_at = epoch(NOW) - 5;
  assert.equal(bindingWindow(limits, NOW).name, 'seven_day');
  assert.equal(bindingWindow({}, NOW), null);
  assert.equal(bindingWindow(undefined, NOW), null);
});

test('shouldWarn fires once per reset window at the threshold, never below it', () => {
  const win = { name: 'five_hour', used: 95, resets_at: 1000 };
  assert.equal(DEFAULT_THRESHOLD_PCT, 95);
  assert.equal(shouldWarn(win, {}, 95), true);
  assert.equal(shouldWarn({ ...win, used: 94.9 }, {}, 95), false);
  assert.equal(shouldWarn(win, { warned: { five_hour: 1000 } }, 95), false, 'warned twice in one window');
  assert.equal(shouldWarn({ ...win, resets_at: 2000 }, { warned: { five_hour: 1000 } }, 95), true, 'a new window warns again');
  assert.equal(shouldWarn(null, {}, 95), false);
});

test('warningText names the window, the percentage and the reset time, and says checkpoint', () => {
  const text = warningText({ name: 'five_hour', used: 96.4, resets_at: epoch(new Date(2026, 8, 20, 5, 10, 0)) });
  assert.match(text, /96%/);
  assert.match(text, /05:10/);
  assert.match(text, /checkpoint/i);
  assert.match(text, /no new (agents|workers)/i);
});

test('resumeText tells the session its workers are dead, because nothing else will', () => {
  const text = resumeText({ limited_at: epoch(NOW), resets_at: epoch(NOW) + 3 * 3600 });
  assert.match(text, /02:01/);
  assert.match(text, /do not resume on their own/i);
  assert.match(text, /git status/);
});

test('caffeinateSeconds covers the wait plus a margin and is capped', () => {
  assert.equal(caffeinateSeconds(epoch(NOW) + 3600, NOW), 3600 + 300);
  assert.equal(caffeinateSeconds(epoch(NOW) + 5 * 86400, NOW), 6 * 3600, 'a weekly reset must not hold the Mac awake for days');
  assert.equal(caffeinateSeconds(epoch(NOW) - 10, NOW), 0);
  assert.equal(caffeinateSeconds(null, NOW), 6 * 3600, 'unknown reset: the longest five-hour case plus margin, capped');
});

test('mergeSettings adds the four hooks and wraps the statusline, idempotently, touching nothing else', () => {
  const before = {
    model: 'x',
    statusLine: { type: 'command', command: 'node "/a/gsd-statusline.js"' },
    hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node "/a/no-escape-hatch.js"' }] }] },
  };
  const { settings, wrappedStatusline } = mergeSettings(before, '/s/hookem.mjs');
  assert.equal(wrappedStatusline, 'node "/a/gsd-statusline.js"');
  assert.equal(settings.statusLine.command, 'node "/s/hookem.mjs" statusline');
  assert.equal(settings.hooks.StopFailure[0].matcher, 'rate_limit');
  assert.match(settings.hooks.PostToolUse[0].hooks[0].command, /hookem\.mjs" post-tool$/);
  assert.match(settings.hooks.UserPromptSubmit[0].hooks[0].command, /prompt-submit$/);
  assert.match(settings.hooks.Notification[0].matcher, /quota_auto_resume_stale/);
  assert.deepEqual(settings.hooks.Stop, before.hooks.Stop, 'an existing hook was disturbed');
  assert.equal(settings.model, 'x');
  assert.deepEqual(before.hooks.StopFailure, undefined, 'the input was mutated');
  // Twice is once.
  const again = mergeSettings(settings, '/s/hookem.mjs');
  assert.deepEqual(again.settings, settings);
  assert.equal(again.wrappedStatusline, null, 'a second install must not wrap the wrapper');
});

test('unmergeSettings removes only hookem and puts the statusline back', () => {
  const before = { statusLine: { type: 'command', command: 'node "/a/gsd.js"' }, hooks: { Stop: [{ hooks: [{ type: 'command', command: 'x' }] }] } };
  const { settings, wrappedStatusline } = mergeSettings(before, '/s/hookem.mjs');
  assert.deepEqual(unmergeSettings(settings, wrappedStatusline), before);
});
