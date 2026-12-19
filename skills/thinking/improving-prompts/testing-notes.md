# How this was tested, and the trap that cost a control

Built test-first on 2026-09-25 per `writing-skills`: baseline the failure, write the skill
against what actually failed, verify.

## The trap: you get one shot at a clean control

`writing-skills` requires a no-guidance control, and it is right to. What it does not say
is that **the control has to be run before the skill file exists**.

The moment `SKILL.md` lands in `~/.claude/skills/`, the skill is registered for every
later agent in the environment, subagents included. Two "control" runs launched after the
file was written were void: one of them cited this skill by name and tip number in its
answer, which is how the contamination was caught. Telling an agent not to use the skill
does not undo it either — it has already been told the skill exists.

**So: run every control first, and keep their verbatim output.** They cannot be
reproduced afterwards without a separate machine or profile.

## What the evidence actually is

Three before/after pairs, where the "before" ran while the skill did not yet exist:

| Prompt | Without the skill | With it |
|---|---|---|
| One-line Postgres question | 5.2x longer, six invented sub-questions | "needs nothing" |
| Migrate ~40 routes | 11.8x longer, invented batch sizes and test scope | one checklist, other fixes explicitly declined |
| Landing page | 26.5x longer, invented audience, copy, pricing, palette | one line pointing at `design-craft` |

Two further prompts the skill's own text never names, to check it generalises rather than
recognising its own examples:

- A chain-of-thought demand wrapped around a sound indexing question → swapped the request for a thinking transcript for a request for the justification, everything else untouched.
- A scruffy but complete bug report → "needs nothing", after checking in the repo that the named template is the one actually rendered.

Both behaved. Neither has a valid control, for the reason above.

## Round two: a real failure the tests caught

The first run on the bug-report prompt returned "needs nothing" and, to justify it,
asserted that a second invoice template "isn't referenced in code". That was false —
`scripts/render-invoice.mjs` loads it on line 21, behind `npm run render` — and the two
templates' totals markup is byte-identical, so the verdict would have shipped a fix to one
of two live render paths.

The skill stopped invention but never demanded that a repo claim be *checked*. Rule added,
same prompt re-run: the agent ran find, diff and a grep of package.json, found both render
paths, confirmed the implicated markup identical, and returned a prompt naming both. RED
to GREEN on a failure the earlier rounds could not have exposed, because it took a claim
that was confidently worded and wrong rather than merely invented.

## Round three: the trim, and a rule that generalised further than written

SKILL.md went 1081 → 904 words, and the three baseline prompts moved out of it into this
file. That was not only length: those prompts were both the evidence and the test cases,
so an agent tested on them could read its expected answer out of the skill. Regression run
on two prompts that appear nowhere in this directory.

The second one is the interesting result. Given "go through every page under src/app and
make sure each one exports a metadata title", the agent did not add the checklist the test
was built to provoke. It grepped instead, found the scope claim false — 21 pages, 19
already compliant — and rewrote the prompt around the two that are not, saying plainly
that a two-file scope leaves no silent-half-finish risk for a checklist to guard. Its
count was verified independently in the main session and was right.

The repo-claim rule was written for claims the *improver* makes. It generalised to the
claim the *asker* makes, which is the more valuable case: "every page" was the whole
premise, and it was wrong. Worth keeping in mind before narrowing that rule's wording.

## Known weakness

The three prompts in `SKILL.md`'s baseline table are also three of the five test cases, so
those agents could read the expected answer. The two unnamed prompts are the honest
evidence that it generalises. Any future test should use prompts that appear nowhere in
this directory.
