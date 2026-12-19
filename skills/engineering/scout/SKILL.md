---
name: scout
description: "Use before or during a build when existing system behavior matters. Establish what the current system actually does, what must be preserved, what is changing, and what remains unknown. Use Evidence Mode for claims about runtime behavior."
---

# Scout

Use this skill before changing existing software when the build depends on understanding current behavior.

The purpose is to establish a usable baseline before implementation starts.

## Goal

Produce a clear contract for the builder:

```text
PRESERVE
CHANGE
NEW
UNKNOWN
BASELINE
```

Do not redesign, implement, or speculate unless asked. The scout establishes facts.

## 1. Identify the Change Surface

Determine:

- what component, route, service, or workflow is being changed,
- what existing behavior may be affected,
- what other components depend on it,
- what the new design or requirement introduces.

Keep the investigation scoped to behavior relevant to the build.

## 2. Establish Existing Behavior

Identify what the current system actually does.

Relevant behavior may include:

- inputs and outputs,
- buttons and interactions,
- validation,
- loading, empty, error, and success states,
- data fetching and mutations,
- navigation,
- permissions,
- callbacks and events,
- API contracts,
- persistence,
- background effects,
- keyboard/focus behavior,
- responsive behavior.

Do not infer runtime behavior from naming or comments when it can be tested.

Use Evidence Mode for verification.

## 3. Separate Evidence Levels

Classify findings as:

### `RAN`
Directly verified against the relevant system or artifact.

### `READ`
Supported only by source, configuration, documentation, naming, or signatures.

### `UNKNOWN`
Not established.

Do not present these categories as equivalent.

## 4. Determine What Must Be Preserved

A current behavior belongs in `PRESERVE` when:

- users rely on it,
- another component depends on it,
- it is part of an API or data contract,
- the new requirement does not explicitly replace it.

Do not preserve accidental implementation details merely because they exist.

Focus on observable behavior and required contracts.

## 5. Determine What Changes

Place behavior in `CHANGE` when the new design or requirement explicitly replaces it.

Record:

```text
CURRENT:
TARGET:
IMPACT:
```

Do not assume a visual change implies a behavioral change.

## 6. Identify New Functionality

Place functionality in `NEW` when the design or specification requires something the current system does not provide.

For each new item determine whether it requires:

- new UI,
- new state,
- new business logic,
- new API behavior,
- persistence,
- validation,
- loading/error handling,
- permissions,
- new reusable components.

Do not treat a new control in a design as implemented functionality.

## 7. Find Dependencies

Check what the change surface depends on and what depends on it.

Relevant dependencies may include:

- shared components,
- APIs,
- database fields,
- events,
- routes,
- feature flags,
- permissions,
- background jobs,
- third-party services.

Only include dependencies that can affect the build.

## 8. Establish Performance Baseline

Where performance matters, record the current baseline before replacement.

Examples:

- load time,
- render time,
- interaction latency,
- request count,
- request size,
- DOM size,
- repeated fetching,
- layout shifts.

Use the existing implementation as the baseline unless the project defines another target.

Do not invent thresholds.

## 9. Investigate Unknowns That Matter

Do not investigate every unknown.

Prioritize unknowns that could:

- break existing behavior,
- change architecture,
- create rework,
- invalidate the design,
- affect data integrity,
- affect security or permissions,
- cause material performance regression.

If an unknown can be settled with a small safe probe, run it using Evidence Mode.

## 10. Stop When the Build Contract Is Clear

Do not turn reconnaissance into an audit of the whole system.

Stop when the builder can answer:

- what exists,
- what must survive,
- what is changing,
- what must be added,
- what remains uncertain,
- what baseline must not regress.

## Output

Use this structure:

```text
SCOPE
<what is being changed>

PRESERVE
- [RAN] ...
- [READ] ...

CHANGE
- current: ...
  target: ...

NEW
- ...

BASELINE
- ...

DEPENDENCIES
- ...

UNKNOWN
- ...

RISKS
- ...
```

Only include sections with useful information.

## During the Build

Run the scout again when implementation exposes an unanswered question about the existing system.

Typical trigger:

> Before I replace or extend this behavior, what does the current system actually do?

Investigate that question, update the build contract, then continue implementation.

## Relationship to Evidence Mode

Scout decides **what must be understood**.

Evidence Mode decides **whether a claim about that behavior is actually established**.

Use them together:

```text
SCOUT
→ identify relevant behavior
→ identify uncertainty

EVIDENCE MODE
→ test uncertain behavior
→ establish facts

BUILD
→ preserve, change, or add intentionally
```

## Final Rule

The scout is complete when the builder has enough verified information to change the system without accidentally removing required behavior, missing intended new functionality, or introducing an avoidable regression.
