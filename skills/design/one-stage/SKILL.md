---
name: one-stage
description: "Use when designing or building any app screen, tool, dashboard, settings, planner, list-and-detail view or onboarding for the user, in any repo and any stack (web, SwiftUI, mobile), and whenever a screen ends up as stacked boxes you scroll down, a long form, tabs full of sections, an accordion, or a \"page\" inside an app. Triggers on \"one stage\", \"no scrolling\", \"I hate scrolling\", \"top to bottom\", \"stacked layout\", \"uninspiring\", \"more intuitive\", \"less clicks and dropdowns\", \"zoom\", \"swipe\", \"progressive disclosure\", \"opens in place\"."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# One Stage

Al, 15 Dec 2026: *"Scrolling is literally the worst thing ever. I love this style of interaction: in your face, things
moving, growing, sorting, progressively disclosing, using what you have in front of you to twist and turn and reveal
and flip over and zoom."*

**The rule: there is one screen and the person never leaves it or scrolls off it.** Everything happens to the things
already in front of them. The test for any screen: *did I leave the stage, or scroll off it?*

Not for text people read start to end (an article, a contract, a log, docs) or a landing page (use `attention-order`).

## Where this sits

The order of Al's design skills, and how they hand over to each other, is kept in ONE place: `~/.claude/agents/SirDesignsalot.md`.
This skill sets the SHAPE of a screen and comes first. The variants are made with `range-and-refute`, each as a
clickable prototype; looks and the side-by-side follow `design-craft`; each move is built with `animate`; the
finished screen passes `design-review` as well as the check here.

## The eight rules

| # | Rule | What it looks like |
|---|---|---|
| 1 | **Nothing scrolls, nothing is cut off** | the whole screen fits its window at every size it ships in |
| 2 | **Order runs sideways** | time, steps and sequences lie left to right; swipe or arrow keys move along them |
| 3 | **Zoom changes how much you see** | the same things at every level: a day, the week, the month. Zoomed out, a thing becomes a bar or a count; it stays where it was |
| 4 | **A thing opens where it is** | it grows out of what was pressed and shrinks back into it. No new page, no centred modal. It may take as much of the stage as it needs, as long as what it pushed aside stays visible as strips |
| 5 | **Neighbours shrink, they do not vanish** | the other days become thin bars, the other tiles narrow strips. One press brings any of them back |
| 6 | **The list on one side, the selected thing beside it** | sort by dragging on the left; the right shows what the pressed item holds, and every value there is pressable |
| 7 | **Decisions come one at a time** | one card, two or three answers on keys 1 2 3, an Undo after each |
| 8 | **The screen carries a check that can fail** | a script walks every state and fails when something scrolls or is cut off |

## When it does not fit

This is where the rule gets broken. A list, a form or a table is longer than the window. Never add a scroll bar and
never hide the rest with `overflow: hidden`. Pick one, in this order:

1. **Zoom out:** show every item smaller (bars, dots, counts) so all of them fit; press one to zoom in on it.
2. **Group into tiles:** six groups on screen, the pressed one opens in place (rule 4 and 5).
3. **Page sideways:** as many as fit, swipe or arrows for the next set, with a count ("12 of 40").
4. **Narrow it:** a typed filter or a sort that brings the wanted ones into view.
5. **One at a time:** when each item needs a decision (rule 7).

A long form becomes rule 2 or rule 7: steps side by side, or one question at a time.

## How to build one

0. Write down the smallest window the screen ships in (width × height) before anything else. Every "does it fit"
   answer is about that size. If the zoomed-out level does not fit there either, go one level further out (counts
   per group in place of one bar per item).
1. List every state the screen has and the one move that reaches each (press, drag, swipe, pinch, key).
2. Build it as a clickable prototype on made-up data first. Al judges the thing he can click; a table of proposals
   got "the interactions, brother".
3. Make zoom and open-in-place ONE layout whose sizes change (flex or grid tracks that animate), never two views
   swapped. That is what makes things grow and shrink where they stand. Hide words by the box's own width
   (container queries, or the stack's size class), so a thin box turns into a bar by itself.
4. Put `stage-check.js` in the page, mark every box that holds words with `data-fit`, and write the walk-through.
   Break one box on purpose and watch the run fail.
5. Show Al the live link. Then build the real thing to the prototype and show the build next to it.

Motion follows `design-craft` and `design-review` (DR29, DR38, DR100): nothing pops in, content travels with its box.

## Files

- `stage-check.js`: the check to put in a page; read its header for how to use it.
- `example/week-window.html`: the prototype Al approved ("this is perfection"). All eight rules in one window:
  day, week and month zoom; swipe for weeks; an opened day with sort left and details right; cards and settings
  as tiles that open in place; export beside its result; a round-up card on keys 1 2 3.
- `example/walk-week-window.mjs`: its walk-through (33 checks, two window sizes, `--break` shows it failing).

## Mistakes that look like the style

| Mistake | Why it fails | Do this |
|---|---|---|
| `overflow: hidden` on a box that is too full | content is gone for good, and "nothing scrolls" still passes | mark it `data-fit`; use "When it does not fit" |
| A sideways scroll bar in place of a downward one | still scrolling | page in whole sets with a count, or zoom out |
| A modal or drawer for details | leaves the stage | open it where it is, neighbours shrink |
| Tabs that each hold a stacked page | nine stages, not one | one stage, the rest opens out of a button and closes back |
| Zoom levels built as separate screens | things jump or cross-fade | one layout, sizes change |
| Gestures only | nobody finds a pinch | every move also has a visible button and a key |
| Checked at one window size | cut off on the small one | walk every state at the smallest and the usual size |
