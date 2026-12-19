> Reference only since 2026-10-26: promptelings no longer writes a Machinery line (Al: it "boxes the ai in"; the
> executor picks its own skills). Kept as a map of which skill fits which job, for anyone choosing machinery themselves.

# Machinery

Name the machinery in the prompt. The executing session should not have to guess
how heavy the job is.

## Name it, do not describe it

**The word IS the prompt.** `ultracode` is a keyword the runtime recognises —
writing it turns on workflow fan-out and adversarial verification. Describing
that behaviour in prose does not. Same for every `/skill`: the name loads the
whole document; a paraphrase loads nothing.

```
❌  "use a dynamic workflow with parallel agents that verify each other
     and keep going until no new findings appear"          ← prose, inert
✅  ultracode                                               ← one word, armed
```

So the machinery line is a list of names, not an explanation of what they do.

## Let the skill carry its own detail

**A named skill brings its own rules. Do not restate them.** `/implement` already
enforces coverage, edge cases and a security pass. `/evidence-mode` already
demands RAN vs READ labels. Re-explaining that in the prompt is dead weight — and
worse, a paraphrase that drifts from the skill quietly overrides it.

Spend the 4000 characters on what NO skill can know:

| Belongs in the prompt | Leave to the skill |
|---|---|
| This repo's invariant (10/8/76/0) | how to write a test |
| The trap that cost an hour last time | how to debug systematically |
| Which of two outcomes Al prefers | how to verify before claiming done |
| A `DONE =` only Al could define | what a good commit message looks like |

Be specific ONLY where being wrong is expensive: a footgun with a real blast
radius, a non-obvious invariant, a boundary that has already been crossed once.
Everywhere else, the name is enough. A prompt that explains what `/implement`
means is a prompt that has not trusted its own machinery.

**Test:** delete a line. If a session running the named skills would still do the
right thing, it was padding.

**This is a starting point, not the inventory.** 200+ skills are installed and the
set changes. When nothing here fits, run `/find-skills` or scan the session's
available-skills listing.

**Read the listing, not one directory.** Skills come from `~/.claude/skills/`,
from plugins, and **bundled** with the CLI outside your home dir. Measured
2026-08-18: `/verify` was declared non-existent on the strength of
`ls ~/.claude/skills/`. It exists; it is bundled. A check that misses a whole
class of skills is worse than none, because it produces a confident denial.

**Read what a skill does, not what it sounds like.** `/qa` sounds like
verification; it is conversational bug-reporting that files GitHub issues.

**First: does this even need a prompt?** `/build-overnight` takes a substantial
build, runs it unattended end to end, and emits its own `/goal` block. If Al wants
to hand something over and come back to it finished, point him there instead of
authoring a prompt he has to babysit.

## Doing the work

| Signal | Machinery |
|---|---|
| A feature or bugfix that must be *done*, not just written | `/implement` — coverage, edge cases, security pass, loops till green |
| Substantial build, Al is walking away | `/build-overnight` — plans, builds, QAs every phase, unattended |
| Multi-fix / multi-file, several workstreams | `/orchestrate` — coordinator dispatches, adversarially verifies |
| 2+ genuinely independent tasks, no shared state | `/dispatching-parallel-agents` |
| A written plan already exists | `/executing-plans` or `/subagent-driven-development` |
| Big build, no plan yet | `/writing-plans`, then `build-planner` → `build-conductor` |
| "be exhaustive", audit, sweep, unknown-size discovery | `ultracode` — the word arms the fan-out; do not describe it |
| Repeat until a condition holds, or wait on external state | `/loop` — **say what ends it** |
| Sanity-check whether a design even works | `/clickable-demo` — drive a throwaway, settle one question |

## Making sure it is right

| Signal | Machinery |
|---|---|
| Anything touching existing behaviour | `/evidence-mode` — label RAN vs READ |
| Does the change actually work for a user? | `/verify` — **run the app and observe it.** Explicitly not tests |
| Pre-ship, pre-merge, "did I break anything" | `/full-tests` — runs the suite |
| About to claim something is done | `/verification-before-completion` |
| After any meaningful change | `/no-dark-code` — code that runs but nobody can explain |
| Al wants to report bugs conversationally | `/qa` — files them as issues; NOT verification |

⚠️ `/verify` and `/full-tests` are not interchangeable. `/verify` forbids running
tests — it wants the app driven at its real surface. `/full-tests` runs CI. A
prompt that says "verify it" and means "run the suite" gets the wrong one.

## Understanding first

| Signal | Machinery |
|---|---|
| A bug, failure, or unexplained behaviour | `/one-shot-debugger`, two honest tries |
| Bug survived two rounds | Three rounds + a written falsification list, or `/systematic-debugging` |
| "why does X do Y", explanation only | `/gqnr` — explain, do not edit |
| A question needing real sources | `/research` — primary sources, written to a file |
| Before editing any symbol in an indexed repo | `gitnexus` impact analysis |
| Context filling up | `/context-xray`, then `/session-handoff` |

## Finishing

| Signal | Machinery |
|---|---|
| Implementation done, how to integrate | `/finishing-a-development-branch` |
| Work spans sessions | `/session-handoff` or `/handoff-fresh` |
| Parallel work that must not collide | `/using-git-worktrees` |

## Always carried, no skill needed

- Design work = desktop + mobile in tandem (mobile distilled, not reflowed)
- Anything deleting / disabling / migrating = state the rollback
- Shared or production database = state the invariant and how to re-check it

**Default when nothing matches:** `/implement` and nothing else. Do not summon a
fleet for a two-file change.

**Default length: short.** Most jobs need one or two names and nothing more. A
long machinery line usually means the author was unsure and hedged by listing
everything — which tells the executing session nothing about what actually
matters here.
