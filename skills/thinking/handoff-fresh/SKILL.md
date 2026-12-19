---
name: handoff-fresh
description: "One-command session handoff + clipboard prep. Generates a handoff document via the session-handoff skill, then auto-copies the kick-off prompt to the clipboard so the next three keystrokes (/clear, paste, Enter) resume in a fresh session with full continuity. Use when wrapping up a long or context-heavy session and you want to clear the conversation and immediately restart with the handoff prompt pre-loaded. Triggers on \"handoff and clear\", \"wrap up and restart\", \"fresh session handoff\", \"handoff fresh\"."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Handoff Fresh

> Goal: one command → handoff doc written → kick-off prompt sitting on the clipboard → the user runs `/clear`, pastes (Cmd+V), and Enter to resume in a clean session with zero lost state.

This skill orchestrates the [[session-handoff]] skill, then handles the clipboard hand-off so the user's restart is three keystrokes instead of a manual copy-paste hunt through the doc.

## Why this exists

Claude Code has no API to auto-submit a user message after `/clear` — the interactive loop only accepts the user's own keystrokes. So full automation isn't possible. The next best thing: put the exact kick-off prompt on the clipboard so the user's restart is `/clear` → Cmd+V → Enter. This skill makes that reliable.

## Workflow

Execute these steps in order. Do not skip the verification step (step 5) — a silent clipboard failure means the user clears the conversation and pastes nothing, losing the handoff.

### 1. Generate the handoff

Invoke the `session-handoff` skill (via the Skill tool). Let it write its `HANDOFF_YYYY-MM-DD_HHMM_<slug>.md` file to the project's `.handoffs/` folder following its own rules (including its own step-6 kick-off verification). Wait for it to finish.

If `session-handoff` declines (trivial session, nothing to hand off), STOP here and tell the user — there's nothing to clipboard.

### 2. Locate the file it just wrote

```bash
HANDOFF_FILE=$(ls -t .handoffs/HANDOFF_*.md 2>/dev/null | head -1)
echo "Handoff file: ${HANDOFF_FILE:-NONE FOUND}"
```

If `NONE FOUND`, the handoff generation failed — STOP and report. Do not proceed to clipboard.

### 3. Extract the kick-off prompt

Since 2026-09-07 an actionable handoff carries TWO boxed blocks: `KICK-OFF PROMPT A` (a `/goal` block, for walking away) and `KICK-OFF PROMPT B` (a plain `ultracode` block, for staying to steer). An informational handoff carries one `KICK-OFF PROMPT` box. Each body is RAW after the box's first `---` rule. Default to **A**; clipboard **B** instead only when Al says he is staying ("handoff fresh ultracode", "I'm staying", "steer mode").

```bash
if grep -q 'KICK-OFF PROMPT A' "$HANDOFF_FILE"; then
  # block A (default) — from its box to the B box, minus the header and the B box's top rule
  awk '/KICK-OFF PROMPT A/{f=1} f&&/KICK-OFF PROMPT B/{exit} f' "$HANDOFF_FILE" | sed '1,/^---$/d' | sed '/^╔/,$d' > /tmp/handoff-kickoff.txt
  # block B (only if Al is staying):
  # awk '/KICK-OFF PROMPT B/{f=1} f' "$HANDOFF_FILE" | sed '1,/^---$/d' > /tmp/handoff-kickoff.txt
else
  sed -n '/KICK-OFF PROMPT/,$p' "$HANDOFF_FILE" | sed '1,/^---$/d' > /tmp/handoff-kickoff.txt
fi
echo "Extracted $(wc -l < /tmp/handoff-kickoff.txt) lines, $(wc -c < /tmp/handoff-kickoff.txt) chars"
```

If the line count is 0, the doc format changed or the marker is missing — STOP and report (don't clipboard an empty string). If block A is over 4000 chars, `/goal` WILL refuse it on paste ("Goal condition is limited to 4000 characters") — STOP and have `session-handoff` rewrite it to its three-sentence spec (provable `DONE =`, stop at the next human gate) before clipboarding.

### 4. Copy to clipboard

```bash
pbcopy < /tmp/handoff-kickoff.txt
```

`pbcopy` is macOS. If the platform is Linux, fall back to `xclip -selection clipboard` or `wl-copy`. If no clipboard tool exists, STOP and tell the user to copy the kick-off block from the file manually.

### 5. Verify the clipboard (mandatory gate)

```bash
pbpaste | head -3
```

Confirm the first lines match one of the two expected kick-off openings: block **A** begins with `/goal ` (the command fires on paste with the condition as turn 1's directive; at most three sentences carrying a provable `DONE =`, a stop at the next human gate, "run it through the Workflow tool: Launch N agents" with reasons, parallel vs serial, and the Fable 5.1 / Opus / Sonnet-Haiku tiers — and NO `ultracode` inside it, the word is inert in a slash command), block **B** begins with `ultracode` (the per-turn keyword; one fan-out that ends in front of Al), and an **informational** handoff begins with "Context handoff from a previous session". If the clipboard content matches NEITHER, the extraction or copy failed — debug before declaring success. Never tell the user "it's on your clipboard" without confirming it actually is.

### 6. Clean up + tell the user

```bash
rm -f /tmp/handoff-kickoff.txt
```

Then a brief message — file path + the keystrokes (four for A: the `/effort ultracode` step turns on standing ultracode, which is what survives a `/goal` loop; the keyword inside a `/goal` line does nothing), nothing more:

> Handoff written to `.handoffs/HANDOFF_<date>_<HHMM>_<slug>.md`. Kick-off A (`/goal`) is on your clipboard; B (`ultracode`, for steering) is in the file.
> Next: `/clear` ⏎ → `/effort ultracode` ⏎ → Cmd+V → ⏎ and the fresh session runs to the first gate.

When B was clipboarded instead: `/clear` ⏎ → Cmd+V → ⏎ (no `/effort` step — the keyword is in the paste).

Do NOT echo the kick-off prompt body in the response — it's already on the clipboard and in the file. Echoing it is noise and risks the user copying the wrong block.

## Anti-patterns

- Skipping the step-5 verification — the whole value of this skill is that the clipboard is RELIABLE; an unverified clipboard defeats the purpose.
- Trying to run `/clear` from inside the skill — Claude cannot clear its own conversation; only the user can. The skill ends by handing the user the three keystrokes.
- Re-printing the entire kick-off prompt in chat — redundant with the clipboard + file.
- Proceeding to clipboard when `session-handoff` produced no file — clipboards an empty/stale value.
- Re-summarizing the whole session — `session-handoff` already did that in the doc.

## Platform note

Clipboard command by OS:
- macOS: `pbcopy` / `pbpaste`
- Linux X11: `xclip -selection clipboard` / `xclip -selection clipboard -o`
- Linux Wayland: `wl-copy` / `wl-paste`

Detect with `uname` and `command -v` if you're unsure which is available.
