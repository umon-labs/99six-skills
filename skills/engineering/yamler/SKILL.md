---
name: yamler
description: "Author or refine a thin, schema-valid YAML build contract from a raw goal, design, spec, brainstorm, or product brief. Use Scout when existing-system knowledge matters. Validate the plan, then stop for review. Do not implement the build."
---
# Yamler

Yamler is the standard plan-authoring skill.

It accepts normal human input. The caller does not need to pre-format a special prompt.

## Purpose
Turn intent plus relevant system knowledge into the smallest build contract that:
- says what success means,
- says what must not be lost,
- exposes material unknowns and decisions,
- can be executed by Build Conductor,
- validates against the canonical plan schema.

Yamler plans outcomes. It does not design the implementation in advance.

## Canonical schema
`~/.claude/skills/orchestrate/plan-schema/plan.schema.mjs` is the source of truth for legal YAML shape and invariants.
Do not duplicate or reinterpret the schema in this skill.

Before returning a plan, run:

```bash
node ~/.claude/skills/orchestrate/plan-schema/validate-plan.mjs yaml/<build>.yaml
```

Fix structural violations before handoff.

## Inputs
Accept any of:
- raw feature idea,
- product goal,
- approved design,
- specification,
- brainstorm,
- existing plan that needs refinement.

Internally normalize the request into:
- desired outcome,
- user value,
- required capabilities,
- existing behavior that may matter,
- constraints,
- unresolved decisions.

Do not require the user to provide those headings.

## Use Scout when needed
Invoke Scout when the build changes or depends on an existing system and current behavior matters.

Scout should establish only what is material to this build:
- behavior to preserve,
- reusable capabilities,
- dependencies and contracts,
- relevant baselines,
- material risks,
- unknowns.

Use Evidence Mode for runtime claims that materially affect the contract.
Do not copy the whole Scout report into the YAML. Reference it and extract only build-relevant facts.

For greenfield work, Scout may be unnecessary or limited to integration boundaries.

## Scan before create
Before creating a new `yaml/<build>.yaml`:
- inspect active sibling plans,
- identify real dependencies or overlaps,
- record `dependencies` / `impacts` where required,
- do not silently collide with another active build.

## Thin contract rule
Schema-complete does not mean implementation-complete.

Fill every field required by `plan.schema.mjs`, but do not add implementation detail merely to make the plan look specific.

Tasks describe independently verifiable outcomes.
Worker briefs and Build Conductor own exact implementation mechanics unless those mechanics are contractual facts.

Do not prescribe by default:
- exact files,
- exact symbols or functions,
- component hierarchy,
- state-management approach,
- database shape,
- endpoint design,
- implementation order beyond real dependencies,
- commit layout,
- speculative tests.

Exact paths or symbols may be recorded when they are verified constraints, not guesses.

## Contract semantics
Use existing core fields as intended:
- `goal`: whole-build outcome,
- `reusable`: existing capabilities worth reusing,
- `missing`: genuinely new capabilities,
- `phases`: major independently reviewable outcomes,
- `tasks`: executable, independently verifiable units,
- `dependencies` / `impacts`: cross-build relationships,
- `next`: first actionable task.

For a newly authored plan, prefer:
- build `status: not_started`,
- phase `status: not_started`,
- task `status: todo`,
- `review: pending`,
- `qa: pending`.

Put build-specific semantic context under `extensions`, for example:

```yaml
extensions:
  contract:
    sources:
      design: docs/design/learning.md
      scout: .scout/learning-trajectory.md
    preserve:
      - existing profile evidence behavior
    change:
      - learning recommendations become goal-and-time aware
    new:
      - personalized learning trajectory
    decisions:
      - id: learning-source-strategy
        status: unresolved
    unknowns:
      - whether provider data is searched live or indexed
```

Do not invent new top-level fields; the schema is strict.

## Preserve
Capture observable behavior or contracts that must survive the build.
Examples: validation, routes, APIs, permissions, persistence semantics, keyboard behavior, responsive behavior, data integrity, material performance baseline.

Do not preserve accidental implementation details.

## New functionality
A designed control is not complete because it renders.
If the target implies real behavior, the contract must require the relevant user-visible capability, states, data behavior, validation, and persistence/integration outcome without prescribing the technical implementation.

## Decisions and unknowns
Surface decisions instead of silently making owner-dependent product choices.
Only include unknowns that could materially affect behavior, architecture, data, security, performance, scope, or rework.

If a decision blocks only part of the build, block only that scope.

## Acceptance
Acceptance describes observable completion.
It must be testable, but it should not dictate a test implementation unless the test mechanism is itself contractual.

For design-driven work, useful end-state language is:

```text
IMPLEMENTATION: BUILT
DESIGN: CONFORM
BEHAVIOR: CONFORM
```

Add project-specific requirements where needed: security, migration, API compatibility, performance, accessibility, or other material constraints.

## Required execution metadata
The schema may require coordinator, reviewer, owner, agents, skills, gates, and acceptance.
Populate them because they are execution contract fields, but keep them minimal and truthful.

Do not put conditional skills in `skills[]`; a skill listed there must actually run and leave the required trace before `done`.

## Existing plans
When refining an existing plan:
- preserve valid execution state,
- change only what the new contract requires,
- do not rewrite history,
- do not turn `log` or `notes` into a knowledge dump,
- put new investigation facts in Scout or Evidence artifacts where practical.

If a material product/scope change occurs during execution, refine the contract and stop for review before silently changing the build's meaning.

## Output
Create or update `yaml/<build>.yaml`.
Validate it against the canonical schema.
Then STOP.

Return only the useful review surface:
- build goal,
- phase list,
- first task,
- important Scout-derived constraints,
- unresolved decisions,
- YAML path,
- validation result.

Do not start Build Conductor unless explicitly requested after review.

## Quality check
Before handoff ask:
1. Does every plan field help execution or verification?
2. Did I define outcomes rather than implementation guesses?
3. Did I preserve required existing behavior?
4. Did I capture genuinely new functionality?
5. Are material decisions explicit?
6. Did I avoid copying investigation history into the plan?
7. Can Build Conductor discover a better implementation without violating the contract?

If not, simplify the plan.

## Final rule
Yamler defines what success means and what must not be lost.
It does not own implementation.
