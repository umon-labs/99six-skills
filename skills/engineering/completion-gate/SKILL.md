---
name: completion-gate
description: "The concrete pre-completion CHECKLIST and the completion-reporting format for a meaningful feature, fix, or refactor — backup/rollback done, tests written and passing, logging at IO boundaries, docs and README/RUNBOOK current, no-dark-code audit run, GitNexus detect_changes matches intent. Use alongside `verification-before-completion` (which owns the discipline of not claiming done without evidence); THIS skill owns the specific items to check and the report structure."
---

# Meaningful change completion gate

`verification-before-completion` owns the **principle** — evidence before claims. This
skill owns the **items**. Run both.

A meaningful feature, fix, or refactor is NOT complete until every **applicable** item
below has passed.

## Checklist

- [ ] Repository instructions were read (`<repo>/CLAUDE.md`).
- [ ] Existing plan / spec / build YAML / handoff was read, not reconstructed from memory.
- [ ] Required skills were actually invoked, not approximated.
- [ ] For bugs, root cause was established before implementation.
- [ ] GitNexus impact was checked before editing existing symbols where applicable.
- [ ] HIGH/CRITICAL impact was surfaced before proceeding.
- [ ] Test strategy was determined before implementation.
- [ ] Required regression/integration/unit tests were written.
- [ ] New tests pass.
- [ ] Relevant existing tests pass.
- [ ] IO/error boundaries have sufficient structured logging.
- [ ] No destructive operational change occurred without backup/rollback.
- [ ] No fallback was removed before replacement verification.
- [ ] Documentation reflects changed contracts and architecture.
- [ ] README/RUNBOOK is current where operational behaviour changed.
- [ ] `<repo>/CLAUDE.md` remains accurate.
- [ ] `no-dark-code` audit completed.
- [ ] GitNexus `detect_changes()` matches intended scope where applicable.
- [ ] Unexpected semantic changes have been resolved or surfaced.
- [ ] End-to-end behaviour has been verified where applicable.

## The words that require this gate

Do NOT say "done", "fixed", "complete", "finished", "ready", or equivalent until the
applicable gate has passed.

**If something remains unverified, say exactly what remains unverified.**

Type checking and unit tests verify code correctness, not feature correctness. If a UI
change was not visually checked in a browser, say so explicitly.

## Completion reporting format

Include only material information:

1. What changed.
2. Why that change solves the verified problem.
3. What was tested/verified — evidence, not adjectives.
4. Any migration, compatibility, or rollback implications.
5. Anything still unresolved or unverified.

Do not inflate the report with routine file-by-file narration unless requested.
**Never imply verification that did not occur.**
