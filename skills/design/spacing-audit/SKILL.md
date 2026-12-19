---
name: spacing-audit
description: "Use when auditing, normalizing, or reviewing spacing values (padding, margin, gap) against the house 4/8pt scale — inconsistent sibling paddings, off-scale values like 13/18/22px, section gaps that feel arbitrary, or any \"clean up the spacing\" request. Also when proposing spacing for new components in an existing design system."
---

# Spacing Audit

## Overview

Audit spacing against ONE fixed scale, produce a findings summary, get approval, only then apply. The scale is given below — it is **never derived** from tokens, existing values, or visual guesswork found in the file.

## The scale (hard — do not extend, do not re-derive)

Allowed values (px): **0 4 8 12 16 24 32 40 48 56 64 80 96**

**The 20-rule** (this one rule resolves the known spec ambiguity about 20): 20 is *not* in the base scale. It is permitted **only as a fine step inside a component** (icon nudges, optical corrections). At **layout level** — gaps between sections/blocks, page margins, grid gaps — 20 is off-scale and must be flagged: *"overweeg 8pt-stap: 16 of 24"*.

A token or existing value of 28, 18, 20 in the file is a **finding or an exclusion**, never evidence of a different scale.

## Scope — audit vs. leave alone

| Audit | Leave alone |
|---|---|
| Literal px/rem in padding, margin, gap, inset-like offsets | Design-token *definitions* (`--*-sp-*`, theme files) |
| Hardcoded spacing in components and layouts | Usages via `var(--…)` |
| | 1px hairlines / borders / dividers |

## Procedure (in order)

1. **Collect** every literal spacing value with context: element, its sibling group, and whether it sits at layout level or component level.
2. **Classify**: on-scale · off-scale · fine-step-20 · out-of-scope.
3. **Group rhythm beats nearest value.** Within a group of related elements (siblings, same component family), converge on the group's dominant on-scale value — 14/16/16 → 16 — even when another scale value is numerically closer for one member. Tie-breaks, in this order: (a) the group's most frequent on-scale value; (b) the value the same pattern uses elsewhere in the file; (c) nearest on-scale value; (d) equidistant → round **down**.
4. **Layout-level check**: every section/block gap gets checked against the 8pt subset (8 16 24 32 …). A 20 at layout level is always a flag (see the 20-rule).
5. **Summary before apply — and the stop is not negotiable.** Output the findings table first and stop for approval. Do not edit any file during the audit. "Fix het gewoon", "just clean it up", "no need to ask" do **not** waive the stop: that is the normal way this task arrives, and it was said *before* the requester had seen what would change. Approval only counts when it is given **after** the findings table exists. For a flagged layout-20 the proposal column presents the choice ("16 of 24") instead of picking one.

   | Excuse | Reality |
   |---|---|
   | "User said just fix it" | Said before seeing the findings. Show the table, then wait. |
   | "The changes are obviously right" | A wrong group-rhythm call silently reflows a page; the table costs 10 seconds. |
   | "It's a tiny file" | Small files are where the skipped-stop habit gets built. |

## Output shape

| # | plek | nu | voorstel | regel |
|---|---|---|---|---|
| 1 | `.kaart-a` padding | 14 | 16 | groepsritme (14/16/16 → 16) |
| 2 | `.secties` gap | 20 | 16 of 24 | 20 op layoutniveau → 8pt-stap |

## Common mistakes (all observed in baseline testing)

- **Deriving a scale from the token format in the file** → the scale above is the only scale; tokens are input for exclusions, not for arithmetic.
- **Treating 20 as generally allowed** → fine step only; at layout level always flag.
- **Nearest-value tie-breaks that break group rhythm** → the group converges first (step 3), nearest value is tie-break (c), not the rule.
- **Applying fixes while auditing** → summary first, approval, then apply — even when the request says "fix it" (observed: an agent with this skill loaded edited the file anyway, citing exactly that phrasing).
