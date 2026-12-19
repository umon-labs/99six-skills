---
name: design-craft
description: "Use whenever the user asks to design, style, animate, or \"make it look like\" something — a component, a hero, a hover effect, a card, a loop, a transition, a logo treatment, a mock. Triggers on \"design\", \"make it cooler\", \"like this [image]\", \"glassmorphic\", \"3D\", \"animate\", \"transition\", \"loader\", \"should look like Apple\", or any reference image sent with a build ask. NOT for spacing/alignment/copy fixes or pure logic. Fixes the failure of 2026-09-12 (a bubble shipped that nobody would want): the painting comes before the build, the tool is chosen by the material, the ship question comes before any measurement, and nothing is shown as a lone screenshot."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# design-craft — the painting first, then the build

Al, 2026-09-13: "like how UI designers work with backend: they deliver a painting and programmers
make the painting actually work." This skill is that split. A designer paints; Al picks; the
coordinator specs the winner in numbers; a worker builds to the spec; the review compares the
build to the painting, same size, and answers *would you ship this* before it measures anything.

```
 ask ──▶ brief ──▶ PAINT (3–4 variants, our page) ──▶ Al picks ──▶ SPEC ──▶ build ──▶ SIDE-BY-SIDE ──▶ ship question ──▶ Al
```

## Where this sits

The order of Al's design skills, and how they hand over to each other, is kept in ONE place: `~/.claude/agents/SirDesignsalot.md`.
Before step 1, find the project's brand home (that file, section 0) and work from it. After the brief: an app
screen, window or tool goes through `one-stage` first, which sets the shape before anything is painted; step 3's
round of variants is `range-and-refute`, and for interaction work each variant is a clickable prototype with a
check, not a still. Motion in step 4 and 5 goes through `animate`; step 7 runs `design-review`.

## 1. Brief (one paragraph, confirmed only if ambiguous)

Write, before any tool: **what the thing IS** (a label, a hero, a loop, a page transition), **its
job** (say "click to find out how"; hold the eye for 4 s; carry the reader to beat 02), **its
material** (live glass that refracts the page / a solid rendered object / flat brand shape / typed
motion), **where it lives** (route, beat, viewport range, dark or light ground) and **the taste rules
that bind it** (read the PROJECT's own taste rules first — its CLAUDE.md, a `design`/`brand`
memory, a brand-guidelines file; for 99six that is memory `99six-hero-design`: no glow, brand
palette, heavy motion, one overshoot rule. No project rules on file → ask Al for the three that
matter: palette, motion feel, what is forbidden). Ask Al only when the material or the job is genuinely ambiguous ("3D glassmorphic
bubble" was: object or live material?). Taste is not asked; it is taken from the painting he picks.

## 2. Reference board

References Al sends go to the project's `docs/design/<task>/refs/NN.png` (create the folder) with a sidecar `refs.md`, one line
each: **take** (silhouette, material, motion, density) and **ignore** (palette, copy, brand). "Do
not take it literally" is written down so a worker can be graded against it.

## 3. Paint — high-fidelity mocks on our own page

**No image model.** Al, 2026-10-11: *"no need to use higgsfield. forget the preference for
higgsfield"*. Do not call Higgsfield or any other image generator for paintings, and do not check
its balance. Paint with the material the build will use:

- **Pages, sections, components, labels, menus, pills** → an HTML/CSS mock **on THE PROJECT'S page**:
  its real fonts (local woff2), its ground colour, its palette as hex (from the project's own
  CSS/tokens/brand file, never from memory of another project), its real copy, its real assets
  (photos, renders, screenshots). Render it with the project's capture harness (Playwright library)
  at the real viewport sizes (99six: 1440 + 390, 1x full page + 2x fold).
- **Objects with volume** (coins, loops, idents) → a Blender draft from the studio pipeline.
- **Flat shapes, icons** → SVG by hand.

Generate **3–4 variants** that are genuinely different directions (name each one; the method for real range and honest rejection is the `range-and-refute` skill, and this round is that skill applied to visuals), in parallel
when they're independent (one painter agent per variant, each self-reviewing its renders against
the ship question for up to 3 rounds). Put them on **one contact sheet**:
`docs/design/<task>/paint-<stamp>.png`. Exemplars: `docs/design/phone-menu/` and
`docs/design/service-pages-v2/paint/` in 99six.

**Al picks one** (or says "between 2 and 3, more X"). One more paint round at most on his note.
Send him the **live links** before he picks, not just the sheet. On 2026-10-12 he picked from the
sheet ("A with C's band") and reversed after opening the live mocks ("A and C are basic, B and D are
very creative"). When you recommend one, rank distinctiveness first: the variant closest to the
reference is the safe one, and the safe one reads as basic to him.

## 4. Spec — read the painting, write numbers

From the winner, write `docs/design/<task>/SPEC.md`: geometry (w×h at 1440, radii, tail origin
and length), light (direction, highlight width and alpha, shadow offset/blur/alpha), material
(blur radius of the page behind, fill alpha, rim), colour (hex per part, measured off the
painting), type (size, weight, colour), motion (in/out durations, curve, the one overshoot if
any), states (hover, focus, reduced motion, touch), and **the tool** chosen by material:

| material / job | tool |
|---|---|
| refracts or blurs the LIVE page (glass labels, pills, overlays) | CSS `backdrop-filter`, SVG displacement filters (the React Bits GlassSurface mechanism — a note lives in 99six at `docs/site/p12/reference/react-bits-glass-surface.md`) — never a pre-rendered sprite |
| an object with volume that does not react to the page (coins, loops, idents, product shots) | Blender headless (reuse the project's studio pipeline if it has one — 99six: `studio/scripts/exchange/`, `encode_loop.sh`), alpha clips or WebP sprites |
| choreography of DOM elements (stacks, reveals, transitions, loaders) | a motion library vendored once into the build (GSAP or anime.js — decide per repo, record it) or WAAPI; hand-rolled tweens only for one property |
| textures, backplates, mood, illustration | Blender (studio pipeline) or SVG/CSS; ask Al before reaching for any image generator (he dropped Higgsfield, 2026-10-11) |
| flat brand shapes, icons | SVG by hand from the design's own files |

## 5. Build — to the spec, with the painting in the repo

The worker's brief carries SPEC.md and the painting's path, and the binding rules (TDD, no dark
code, backups, design-export pages never edited). The worker must render **the side-by-side**
itself before reporting.

**Nothing appears from nowhere (Al, 20 Nov 2026, "a design concept I find important").** Whatever a tap opens (a
profile, a detail view, a sheet, a menu, a dialog) grows out of the tapped thing and shrinks back into it on close,
so the viewer never has to find their place again. Spec the path in step 4; design-review checks it as DR100.

## 6. Side-by-side — the only deliverable

the project's capture harness (Playwright library; 99six has `tools/capture`, another repo may need a 40-line script) renders **ours beside the painting**, same size, 1x and 2x, in the real page
context (real route, real ground, real neighbours), plus the motion frames at its key moments.
One sheet: `docs/design/<task>/compare-<stamp>.png`. No lone screenshots, ever.

## 7. Review — the ship question first

The visual reviewer's brief opens with:

> "Look at the side-by-side at full size. Would you ship OURS on a paying client's site tomorrow?
> Answer yes or no in one sentence BEFORE any measurement. A NO is BLOCKING regardless of every
> number that follows."

Then, for anything a person lands on (a page, a screen, a section, an email), the
**`attention-order` check**, one command (`~/.claude/skills/attention-order/scripts/audit.mjs`, its scorecard.md): glance, cold read, words-only read, eye path, loudness, minimum sense,
one action. A fail there is blocking too. Only after that come silhouette, material read, light,
palette against the spec, and then pixels. The coordinator also reads the sheet at full size before
writing a word to Al. Three rounds inside one approach;
if it still fails, the approach is the finding and goes to Al with the sheet.

## What this would have caught

The 2026-09-12 bubble: brief would have named "live glass label" (→ CSS/SVG, not Blender);
the painting would have shown Al a small quiet label in our palette to pick from; the spec would
have said "no orbs, copy only"; the ship question would have blocked v3 at first sight instead of
after 27 KB of measurements.
