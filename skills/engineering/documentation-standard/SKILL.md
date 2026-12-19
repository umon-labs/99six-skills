---
name: documentation-standard
description: "Documentation-as-implementation standard: module headers, public API contracts, why-comments for non-obvious decisions, ADRs for architectural changes, and README/runbook currency. Use when adding a module with non-trivial domain logic, exporting a function/class/endpoint, making a choice a future reader would question, changing architecture, or changing env vars / setup / deployment / operational commands."
---

# Documentation built in, not bolted on

Documentation is part of the implementation. Code must be understandable six
months later without oral history.

## Module-level documentation

Every Python module or JS/TS file containing non-trivial domain logic SHOULD
open with documentation explaining:

- WHAT the module owns
- WHY it exists
- important architectural boundaries
- significant upstream/downstream coupling where relevant

Do not narrate the implementation line by line.

## Public API documentation

Every exported function/class/endpoint with non-obvious behaviour MUST document
its contract:

- purpose
- parameters
- return shape
- errors
- side effects
- persistence
- file IO
- external calls

Document the **contract**, not the implementation mechanics.

## Non-obvious decisions

When code contains a choice where a future reader will reasonably ask:

> Why this instead of the obvious alternative?

leave a comment explaining WHY. Reference where useful: issue, migration,
external constraint, date, upstream format, historical incompatibility.

```python
# Use UTC here because the source spreadsheet is converted from local time upstream.
```

## Architectural decisions

For meaningful architectural changes, create or update an ADR-style record —
dependency choice, cross-repository move, schema strategy, queue introduction,
service boundary, data ownership change.

Document WHY the architecture changed. Future readers can inspect code for WHAT
changed.

## README / runbook currency

When implementation changes environment variables, setup, deployment, public
endpoints, operational commands, recovery procedures, or infrastructure
requirements — update the relevant README/RUNBOOK **in the same change**.

Code changes without required operational documentation are incomplete.

## Prefer self-documenting structure

Prefer strong types, descriptive names, named constants, small coherent
modules, and explicit domain objects over external prose that restates the
code. The code should carry as much of its own explanation as reasonably
possible.
