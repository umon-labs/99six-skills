---
name: evidence-mode
description: "Use when answering questions about existing code behavior, implementation status, runtime behavior, failures, support, deployment readiness, test results, or enforced thresholds. The purpose is to prevent actionable claims from being based on source inference when the behavior can be directly tested."
---

# Evidence Mode

A code description is not the same as code behavior.

Before making an actionable claim, identify exactly what the user will rely on and verify that claim against the real artifact whenever possible.

## Gate

Before answering, write:

```text
CLAIM:    <the exact claim the user may act on>
EVIDENCE: <the command or probe that already ran>
RESULT:   <the decisive raw output>
```

If no runtime evidence exists:

```text
EVIDENCE: NONE — READ ONLY
```

Then either create a probe or use `READ` language.

Do not present source inference as verified runtime behavior.

## Evidence Must Match the Claim

Running a command is not enough.

Ask:

> Could this evidence succeed while the claim is still false?

If yes, the evidence does not establish the claim.

Examples:

```text
Claim: the type checker catches this
Wrong evidence: py_compile exits 0

Claim: this endpoint works
Wrong evidence: another endpoint returns 200

Claim: the feature works
Wrong evidence: the implementation branch exists
```

A prerequisite check only proves the prerequisite.

## When No Existing Test Answers the Question

Write the smallest safe probe that directly exercises the mechanism.

Prefer:
- importing the real function and calling it with a fixture,
- a small isolated reproduction,
- a read-only request,
- a temporary directory,
- a test database,
- mocked external side effects.

The probe does not need to be clean or permanent. It needs to answer the claim.

Do not mutate production just to obtain evidence.

## Test the Real Mechanism

Prefer direct observation over inference.

Examples:
- call the real function with realistic input,
- send the request that exercises the limit,
- click the actual interaction,
- query the real generated output,
- run the relevant checker against a failing fixture.

Test the behavior being claimed, not something adjacent to it.

## Verify the Target

For claims about deployed, committed, or environment-specific behavior, confirm that the evidence came from the correct target.

Relevant identity may include:
- commit SHA,
- branch,
- worktree,
- binary,
- container,
- port,
- environment,
- database,
- configuration.

A correct test against the wrong artifact is still the wrong evidence.

For commit verification, prefer testing a detached worktree at that SHA rather than the current working tree.

## Negative Claims

Absence is weak evidence.

Examples:

```text
0 matches
file not present
clean test output
not.toContain passes
```

These prove only what the observation saw.

Do not claim something never existed, never ran, or cannot happen unless the measurement is exhaustive enough to establish that.

## Secrets

When comparing secrets or credentials, do not print them.

Use a fingerprint such as:

```text
sha256(value)[:12]
```

This can establish same/different without exposing the value.

## Stop Reading and Probe

If two source inspections have not materially changed the answer, change the instrument.

The next useful step is usually:
- run the code,
- write a probe,
- inspect runtime output,
- test a fixture.

Do not open a third file simply because the first two were inconclusive.

## Stop Before Investigation Sprawl

If two checks have not moved the conclusion, either:
- change the method,
- identify the one test that would settle the question,
- or stop.

Report:
- what was ruled out,
- what the evidence currently supports,
- what remains uncertain,
- what would settle it.

An incomplete investigation stated accurately is better than an overconfident conclusion.

## Labels

Use labels for load-bearing claims.

### `RAN`
The claim is supported by executed evidence that directly tested it.

### `READ`
The claim is inferred from source, comments, documentation, naming, configuration, or signatures and was not verified at runtime.

Do not label a claim `RAN` merely because some related command executed.

In findings tables, label each independently actionable row.

## Raw Output

Preserve the decisive output lines when practical.

Do not replace evidence with interpretation.

Redact:
- secrets,
- credentials,
- personal data,
- irrelevant bulk output.

## Thresholds and Constants

Use this skill before claiming that a threshold, limit, default, timeout, constant, or rule already exists or is enforced by the system.

Do not use it merely because you are proposing a new design choice.

## Final Answer

State only what the evidence establishes.

End with what was not checked.

Example:

```text
RAN — requests above 10 MB returned HTTP 413 in the tested configuration.

Not checked:
- production configuration,
- reverse-proxy limits,
- behavior on the deployed SHA.
```

## When This Does Not Apply

Do not use Evidence Mode for questions with no executable ground truth, such as:
- brainstorming,
- naming,
- copywriting,
- aesthetic judgment,
- design preference,
- hypothetical architecture discussion.

The trigger is not whether the topic is technical.

The trigger is whether someone may act on a claim about how an existing system actually behaves.