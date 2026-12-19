---
name: subtraction-test
description: |
  Empirically proves code is dark by removing it and measuring impact. The destructive proof
  layer on top of code auditing. If you remove code and nothing gets worse, it was useless.
  Runs ablation-style tests: remove candidate → run tests → compare output quality → score.
  Use after a dark code audit to validate findings, or independently to prove code value.
  Language-agnostic. Created by Al @ Umon Devgrounds.
---

# Subtraction Test — Destructive Proof for Code Value

> "If you remove it and nothing gets worse, it was useless to begin with."

An auditor **thinks** code is dark. A subtraction test **proves** it. This skill removes code, measures the impact, and scores each removal. Zero delta means dark code — confirmed, not guessed.

This is ablation testing applied to codebases. Same principle as removing a feature from an ML model to see if accuracy drops. No drop? That feature was noise.

## The Principle

```
Code Value = Result(with code) - Result(without code)

If Value ≤ 0 → dark code. Delete it.
If Value < 0  → load-bearing. Restore it.
```

"Result" means different things in different contexts:
- **Tests pass/fail** — the minimum bar
- **Output quality** — if the system produces output (articles, renders, API responses), did quality change?
- **Performance** — did latency, memory, or throughput change?
- **Behavior** — did any observable behavior change at all?

## Process

### Step 1 — Identify Candidates

Candidates come from one of:
- A dark-code-auditor report (REMOVE/SIMPLIFY findings)
- Manual identification ("I think this function is useless")
- Automated scan (unused imports, unreferenced functions)

For each candidate, record:
- **File and line range**
- **What the code appears to do**
- **Category** (Dead / Zombie / Opaque / Orphan)
- **Hypothesis** ("Removing this will have zero impact because...")

### Step 2 — Establish Baseline

Before removing anything, capture the current state:

```
Baseline:
  - Test suite result: [pass/fail, count]
  - Build result: [success/fail]
  - Output sample: [if applicable — run the system and capture output]
  - Quality score: [if the system has one — validation score, accuracy, etc.]
  - Performance: [if relevant — response time, memory]
```

Run the test suite twice to confirm it's stable. Flaky tests will produce false signals.

### Step 3 — Ablate

For each candidate, in isolation:

1. **Create a checkpoint** (git stash or branch)
2. **Remove the candidate code** — delete the function, import, block, or file
3. **Fix immediate compilation/import errors** — if removing an import breaks a reference, that's already proof it's load-bearing. Score -1 and restore.
4. **Run the test suite** — record pass/fail delta
5. **Run the system** (if applicable) — compare output to baseline
6. **Score the removal**
7. **Restore from checkpoint** before testing the next candidate

**Critical: test one candidate at a time.** Batch removal masks which specific piece caused a regression.

### Step 4 — Score

Each candidate gets a score:

| Score | Meaning | Action |
|---|---|---|
| **0** | No impact. Tests pass, output identical. | **DELETE** — confirmed dark code. |
| **~0** | Negligible impact. Cosmetic difference only. | **DELETE** — not worth the maintenance cost. |
| **-1** | Tests fail or output degrades. | **RESTORE** — load-bearing code. Reclassify. |
| **+1** | Removing it actually *improved* things. | **DELETE immediately** — it was actively harmful. |

A +1 score means the code was not just useless but actively making things worse. This happens more often than you'd expect — dead error handlers that swallow real errors, zombie middleware that adds latency, opaque logic that produces wrong results nobody noticed.

### Step 5 — Report

```
## Subtraction Test Report

### Baseline
- Tests: [X passed, Y failed]
- Build: [success/fail]
- Output quality: [score or description]
- Performance: [metric]

### Results

| # | File:Line | Code | Hypothesis | Score | Evidence |
|---|---|---|---|---|---|
| 1 | src/foo.py:42 | `unused_helper()` | No callers | 0 | Tests: 42/42 pass. No output change. |
| 2 | src/bar.py:15 | `import logging` | Never used | 0 | Tests: 42/42 pass. |
| 3 | src/baz.py:88 | `cache_layer()` | Zombie middleware | -1 | Tests: 38/42 pass. 4 failures in API tests. |
| 4 | src/qux.py:3 | `retry_wrapper()` | Orphan workaround | +1 | Tests: 42/42 pass. Response time -15ms. |

### Summary
- Tested: [N] candidates
- Confirmed dark (score 0): [N] — safe to delete
- Actively harmful (score +1): [N] — delete immediately
- Load-bearing (score -1): [N] — restore and reclassify
- Net lines removed: [N]

### Process Observation
[What allowed this dark code to accumulate? What would catch it earlier?]
```

## For Systems With Quality Scores

If the system under test produces measurable output quality (like the Nomu Article Builder's slop validation score), run a **comparative ablation**:

1. Generate output WITH the candidate code → capture quality score
2. Remove the candidate code
3. Generate the SAME output (same input, same params) → capture quality score
4. Delta = score_without - score_with
5. If delta ≥ 0 → dark code. The code wasn't helping quality.

This is the strongest form of proof. Not "did something break?" but "did the result actually get worse?"

## For Pipeline Architectures

If the codebase is a data pipeline (transform A → B → C):

1. Identify which pipeline stage the candidate lives in
2. Capture the stage's output with the code present
3. Remove the code
4. Capture the stage's output again
5. Diff the outputs

If outputs are identical, the code was a no-op within the pipeline. Delete it.

## Rules

1. **One at a time.** Never ablate multiple candidates simultaneously. You need to isolate which removal caused which effect.
2. **Always restore.** After scoring, restore the code before testing the next candidate. The ablation is a test, not a commit.
3. **Stable baseline first.** If your test suite is flaky, fix that before running subtraction tests. Noise drowns signal.
4. **Score +1 is urgent.** Code that makes things actively worse should be deleted before dark code that's merely useless.
5. **Checkpoint everything.** Use git stash, branches, or worktrees. Never ablate without a way to restore.
6. **Don't subtract tests.** This skill tests production code, not test code. Removing tests and seeing that "nothing breaks" proves nothing.
