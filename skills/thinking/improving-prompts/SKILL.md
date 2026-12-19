---
name: improving-prompts
description: "Use when the user hands over an existing prompt, worker brief, goal block or CLAUDE.md line to make better before it runs, says \"improve this prompt\", \"make this better\", \"tighten this\", \"sharpen this\", or asks why a prompt underperformed or got a lazy answer. Also when a prompt is being retargeted at a different model, or when the user asks which of the Opus 5.5 prompting tips apply to something. Covers prompts aimed at subagents and other tools, not only at Claude. Not for turning a desired outcome into a fresh goal prompt — that is promptelings."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Improving prompts

A prompt is improved by finding what is **missing or actively harmful** and changing only
that. Length is not improvement. The most common correct verdict is "needs nothing".

**The fix catalogue is Opus 5.5 guidance.** The method travels to any model; the twelve
fixes it draws on were published for Opus 5.5 and two of them invert elsewhere — "start at
medium" lowers effort on a model whose documented default is high, and effort changes still
wipe the cache outside a short list of models. So the model this will run on is something
you establish, not assume. See [verified.md](verified.md).

## Why the discipline

Agents told to improve a prompt with no guidance returned it 5x to 26x longer, inventing
sub-questions, batch sizes, an audience, headline copy and a colour palette, none of it
marked as invented — and one supplied the generic default look **as if it were direction**.
Expansion is the disease, not the cure. Measurements in [testing-notes.md](testing-notes.md).

## The three reads, in order

**1 · The prompt — what is already in it.** Find what is present before adding anything: a
stop condition, an enumerable scope, design direction, a real deadline, a stated output
shape. A fix for something already there is noise. Then find what is harmful: a request for
its reasoning before answering, an instruction that removes the executor's engineering
judgment, a contradiction with Al's CLAUDE.md.

**2 · The context — where and on what it runs.** Which model executes this decides whether
a model-specific fix helps or hurts; when that is unknown, use the fixes that hold
everywhere and say which one you skipped for lack of it. A worker brief carries no shared
conversation, so it must be self-contained. A prompt Al steers in front of him needs no
stop condition; a walk-away goal lives or dies by one. A rule that repeats every session
belongs in CLAUDE.md, not in the prompt.

**3 · The task — its shape.** The shape decides which fixes are legal at all. A lookup
takes none of them. A long multi-item build takes a checklist. A visual ask takes design
material, or `design-craft`. A dense-image ask takes crop and zoom. Applying a build fix to
a lookup is how prompts get worse.

## The invention rule

Everything in the improved prompt comes from the original, the repo, or Al. Anything else
is an **assumption**, listed under the prompt where Al can kill it, never silently inside
the prompt text. A brand colour, a batch size or an audience presented as the user's own
requirement is the failure this stops; see the `inference-written-as-al-said` memory.

A claim about the repo is **checked before it is stated**, in the verdict as much as in the
prompt. "Nothing references that file" is a grep, not an impression: a tested run asserted
exactly that about a template `scripts/render-invoice.mjs` loads on line 21, and that
verdict would have fixed one of two render paths and called the bug closed.

## What you hand back

1. **Verdict** — one line: what is wrong, or "needs nothing".
2. **The prompt** — one fenced block, ready to paste. Omit when the verdict is "needs nothing".
3. **Applied** — one line per change, naming the trigger that fired it.
4. **Assumed** — anything invented, for Al to confirm or kill. Omit when empty.
5. **Setting** — at most one line, outside the prompt block, only when a settings tip fires.

Al's register: short, no preamble, no closing summary.

## Which fix fires when

Wording to insert is in [opus-tips.md](opus-tips.md); what survived checking against the
tool, as against what the source video merely claimed, is in [verified.md](verified.md).
Seven of the twelve are prompt edits. The other five are settings and never go inside
prompt text.

| Fires on | Fix |
|---|---|
| "explain your reasoning first", "think out loud then answer" | Ask for the artifact, not the transcript |
| Long thread, decisions being re-opened | Declare earlier answers settled |
| Many enumerable items, silent half-finish possible | Checklist, re-read each turn |
| A real deadline | Time budget in minutes |
| Speed wanted, no honest number | "time matters" |
| Visual ask with no material attached | Design system or reference, else `design-craft` |
| Technical drawings, dense charts, small text | Crop and zoom tools, highest-resolution source |

## Common mistakes

- Rewriting a prompt that was fine. Say "needs nothing" and stop.
- Adding structure because structure looks thorough. Numbered steps prescribe the HOW and take engineering judgment away from the executor.
- Supplying a generic look as design direction. "Clean and modern" is the default, not a brief.
- Putting a settings tip inside the prompt text.
- Improving a worker brief while forgetting it cannot see this conversation.
