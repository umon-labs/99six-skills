---
name: hookem
description: "Keeps a fleet of Claude Code sessions productive across an account usage limit (\"You've hit your session limit · resets 5:10am\"). Use when the user says \"hookem\", \"we hit the limit\", \"almost out of usage\", \"resume when the limit resets\", \"don't get blocked by the limit\", when a hookem system-reminder appears in the conversation (HOOKEM: … 95% … / HOOKEM: this session was stopped …), when a subagent or teammate dies with a 429 / rate_limit / \"session limit\" failure, or to install, check or remove the hooks. It warns every session once at 95 % of the usage window so it checkpoints BEFORE the kill, keeps the Mac awake through the wait so Claude Code's built-in auto-continue does not go stale, tells the resumed session that its workers died and must be verified and re-dispatched, and pings the user when a session is stuck waiting for Enter. NOT for the context window (gsd-context-monitor + session-handoff own that)."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# hookem — never blocked by the usage limit

```
 usage 95 %            429 kill                reset (e.g. 05:10)
 ────┬──────────────────┬────────────────────────┬──────────────────▶
     │                  │                        │
 PostToolUse        StopFailure             Claude Code's own wait
 "checkpoint now,   marker + caffeinate     sends its continuation prompt
  no new agents"    + macOS notification    └─ UserPromptSubmit hook adds:
                                               "your workers died — verify,
                                                then re-dispatch"
```

## What is built in, and what hookem adds

Claude Code ≥ 2.1.234 already waits at a usage limit and continues by itself after the reset
(`autoContinueAtUsageLimit`, default on; the line reads `Usage limit reached · continuing
automatically at 3:45pm`). hookem does not replace that. It covers where it fails:

| gap | seen / documented | hookem |
|---|---|---|
| the kill lands mid-edit, no report | RAN 2026-09-20: a builder died one step before its report | one warning per window at **95 %** → checkpoint first |
| Mac sleeps > 30 min → wait goes stale, needs Enter | docs: `quota_auto_resume_stale` | `caffeinate -i` until reset + 5 min (capped 6 h) |
| subagents / teammates never resume | RAN 2026-09-20: Opus builder + Haiku researcher both ended `failed` | the resumed session is told, with a checklist |
| wait ends without continuing | docs: `quota_auto_resume_disabled` | macOS notification naming the folder |

The wait only survives while **the terminal stays open**. Quit the CLI and nothing continues.

## When a HOOKEM reminder appears — what Claude does

**`HOOKEM: … usage window is at NN% and resets at HH:MM`** (the 95 % warning)
1. Launch no new agents, workers or workflows. Start no long multi-file edit.
2. Checkpoint NOW: what landed, what is owed, what is uncommitted → the plan yaml `log:` (or a
   `.handoffs/` file when there is no plan). Write it as if the next line never gets written.
3. Finish the step in hand in small verified pieces. Shell commands already running are safe —
   builds and test runs use no quota; do not kill them.
4. If agents are in flight, do not message them. Note their names and surfaces in the checkpoint.
5. Optional, belt and braces: `CronCreate` a one-shot a few minutes after the reset with the
   resume instruction (session-only; it fires only while this terminal is open and idle).

**`HOOKEM: this session was stopped by the account usage limit at HH:MM`** (after the reset)
1. List every agent that was running. They are dead; their reports never arrived.
2. Verify what they landed — `git status`, mtimes on their surface, run the tests. Never from memory.
3. Log the kill in the plan yaml, then re-dispatch or finish solo per `orchestrate` §quota-kill.
4. Every other session on the account resumed at the same moment: go easy on parallel fan-out
   in the first minutes, or the fresh window is gone by breakfast.

**A subagent failed with `rate_limit` / "session limit" while this session is still alive:** same
as above, minus the wait — verify its partial work, do solo shell work (tests, builds, reading
frames), and do not re-dispatch into the exhausted window.

## Install · check · remove

```bash
node ~/.claude/skills/hookem/install.mjs              # dry run: shows before/after, writes nothing
node ~/.claude/skills/hookem/install.mjs --apply      # backs up settings.json, writes 4 hooks + the statusline wrapper
node ~/.claude/skills/hookem/install.mjs --status     # what is installed + the last log lines
node ~/.claude/skills/hookem/install.mjs --uninstall  # removes hookem, restores the original statusline
node --test ~/.claude/skills/hookem/hooks/hookem.test.mjs
```

What `--apply` writes to `~/.claude/settings.json` (each entry is found again by the substring
`hookem.mjs`, so a second `--apply` changes nothing):

| event | matcher | does |
|---|---|---|
| `statusLine` | — | wrapper: saves `rate_limits` to `~/.claude/hookem/state/`, then runs the statusline that was there before (kept in `~/.claude/hookem/config.json`) |
| `PostToolUse` | `Bash\|Edit\|Write\|MultiEdit\|Agent\|Task` | the 95 % warning, once per window per reset |
| `StopFailure` | `rate_limit` | marker, `caffeinate`, notification |
| `UserPromptSubmit` | — | the resume checklist, once, only after the reset time; never blocks |
| `Notification` | `quota_auto_resume_*` | log; notification on `stale` / `disabled` |

Log: `~/.claude/hookem/hookem.log` (JSON lines: `threshold_warning`, `rate_limited`, `resumed`,
`notification`, `handler_error`). Threshold: `HOOKEM_THRESHOLD=90` in the environment.

## Limits — what this does NOT do

- `rate_limits` only reaches the statusline on claude.ai Pro/Max logins and only after the first
  API response. No statusline data → no 95 % warning; the kill-side hooks still work (the reset
  time is then parsed out of the error line, and when that fails the Mac stays awake 6 h).
- A GSD update that rewrites `statusLine` in settings.json silently unwraps it. `--status` shows it;
  `--apply` again fixes it.
- It cannot continue a session whose terminal was closed, and it cannot revive a dead subagent —
  it makes sure the parent knows.
- A permission prompt can still stop the continued task while Al is away.
- "95 % of context" is a different meter: that is `gsd-context-monitor` (warns at 35 / 25 %
  remaining) and the `session-handoff` skill.
