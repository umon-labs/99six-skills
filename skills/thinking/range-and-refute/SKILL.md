---
name: range-and-refute
description: "Use when a problem has many valid answers and the good one is hard to spot — a design, a menu, a page, an offer or price, copy or a headline, a product feature, an architecture, a hard bug with several possible causes — or when the user asks for options, variations, \"creative\", \"ambitious\", \"surprise me\", or rejects work as basic, safe or generic. Not for tasks with one correct answer."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Range and refute

Good answers to open problems come from **real range** and **honest rejection**. Asked
to "try a few", work drifts to the same safe answer three times, and reviewers wave weak
options through. This method makes the range and the rejection deliberate.

```
1 TWO BARS     ambitious AND correct — a broken bold option and a safe flawless one both fail
2 FORCE RANGE  you name N genuinely different directions BEFORE anyone builds
3 BUILD REAL   each direction made on the real thing, with the real material
4 CAN FAIL     each one carries a check that rejects it when it is wrong
5 REFUTE       a separate reviewer whose job is to kill options
6 PICK         the person who owns the taste chooses from the survivors
```

## With the design skills

The order of Al's design skills, and how they hand over to each other, is kept in ONE place: `~/.claude/agents/SirDesignsalot.md`.
For design work: the "own material" of step 2 is the project's brand home; step 3 builds a clickable prototype
(`one-stage` for app screens) or a painting (`design-craft`); step 4's check is `one-stage/stage-check.js` for app
screens, `design-review/scripts/design-check.mjs` for looks, `attention-order/scripts/audit.mjs` for anything
landed on. The `SirDesignsalot` agent runs steps 1 to 4 and hands back; the refuter of step 5 is a different agent.

## When it pays

Use it when taste, uncertainty or several valid shapes are involved. Skip it when there
is one right answer (a rename, a config value, a typo): ten variants of a fix is waste.
Size N to the stakes: 3–4 for a component or a paragraph, up to 10 when Al asks for range
or has rejected a round as basic.

## 1 · Two bars

Write both down before step 2, in the owner's words where they exist:
- **Ambition:** what would make this stand out, tied to the purpose (for 99six: helping a
  person spend their time on what matters; bold over safe).
- **Correctness:** the observable conditions an option must meet to be valid at all
  (no overlaps at phone and desktop sizes, a price that covers cost, a claim that is true,
  the test passes). An option that misses either bar is not a valid option.

## 2 · Force range

Name each direction yourself, with a one-line concept, before any building. Draw each one
from the project's **own material** (its brand, assets, history, data, the owner's past
picks), not from generic patterns. Two directions that differ only in styling count as one.
Check the list: if two would produce the same thing, replace one.

## 3 · Build real

Each direction is built far enough to judge it in context: on the real page, the real
dataset, the real codebase or the real offer sheet. One builder per direction or pair, in
parallel when independent. A sketch is judged as a sketch; real work is judged as real.

## 4 · A check that can fail

Each builder writes a check that measures the correctness bar and **exits non-zero** when
it is broken, and shows it failing on a deliberately broken input once. Then the builder
reads its own output (shots, numbers, the text) and answers "would I ship this to a paying
client tomorrow?" before reporting. A report of "passes" is a claim; the check is evidence.

## 5 · Refute

A separate reviewer, who did not build anything, gets the two bars and every option, and is
briefed to **reject**: find the overlap, the false claim, the added thing nobody asked for,
the option that is safe dressed as bold. It reruns checks itself and answers ship / don't
ship per option before measuring. Its verdict list (valid / not valid with the reason) is
the input to step 6; the coordinator reads the evidence itself, not just the verdict.

## 6 · Pick

The owner of the taste picks from the valid options, from the live thing where possible,
ranked boldest-but-valid first. Bring the recommendation; do not hand over a menu without
one. Their pick is then carried exactly into the next step; a later round integrates the
pick rather than reopening directions.

## Common mistakes

| Mistake | What it causes | Fix |
|---|---|---|
| Letting builders choose their own directions | five versions of the same safe idea | name the N directions in step 2 |
| Directions from generic patterns | "reads as AI-made" | draw each from the project's own material |
| Builder's "all checks pass" accepted | broken options reach the owner | check must fail on a broken input; reviewer reruns |
| Reviewer briefed to "review" | weak options waved through | brief it to reject |
| Showing every option | the owner does the filtering | show only valid ones, ranked, with a recommendation |
| Using it on a one-answer task | wasted hours | skip it; just do the task |

Related: design-craft (visual work: its painting round is this method), one-shot-debugger
(competing hypotheses, each with a test that would falsify it, is the same idea applied to
causes).
