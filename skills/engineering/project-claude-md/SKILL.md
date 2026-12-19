---
name: project-claude-md
description: "How to write or update a repository's own CLAUDE.md — what belongs in it, the required sections, and the currency rule. Use when a repo has a convention a competent newcomer could reasonably get wrong and has no CLAUDE.md, when asked to create or refresh one, or when a change modifies a convention the existing CLAUDE.md documents. Also carries Anthropic's official sizing guidance (under 200 lines per file; procedures belong in skills, not memory)."
---

# Every repository carries its own context

Global rules define HOW work is performed. `<repo>/CLAUDE.md` defines HOW THAT
REPOSITORY works. Neither substitutes for the other.

## Creation trigger

Create `<repo>/CLAUDE.md` as soon as the repository contains a convention a
competent newcomer could reasonably get wrong. Do not wait until the project is
mature. A repo with multiple packages or meaningful architectural boundaries
should not force every fresh session to reverse-engineer its conventions.

## Size — Anthropic's official guidance

> "Size: target under 200 lines per CLAUDE.md file. Longer files consume more
> context and reduce adherence."
> — <https://code.claude.com/docs/en/memory>

The failure mode is **selective obedience**, not cost: *"Bloated CLAUDE.md
files cause Claude to ignore your actual instructions."* If a rule keeps being
ignored despite being written down, the file is probably too long and the rule
is getting lost.

Sorting rule, verbatim from the docs:

> "If an entry is a multi-step procedure or only matters for one part of the
> codebase, move it to a skill or a path-scoped rule instead."

Two things that do NOT reduce cost, despite intuition:

- **`@path` imports** — *"helps organization but doesn't reduce context, since
  imported files load at launch."*
- **Unscoped `.claude/rules/` files** — *"Rules without a `paths` field are
  loaded unconditionally."*

Per-line test: *"Would removing this cause Claude to make mistakes?"* If not, cut it.

Anything that must hold **every** time is a **hook**, not prose — an
instruction in memory is a request, not a guarantee.

Block-level HTML comments (`<!-- ... -->`) are stripped before injection, so
maintainer notes for humans cost nothing.

## Required content

Durable repository knowledge only.

**1. What this is** — one short paragraph on the product/domain. Not just the stack.

**2. How to run it** — install, development, test, build, and the command that
proves the repository works. Document non-obvious requirements (loaders, env
vars, runtime flags, external services) and explain WHY when a requirement
looks arbitrary.

**3. Architecture** — important packages/modules in a compact block:

```text
apps/web        user-facing application
packages/core   domain logic
packages/db     persistence boundary
```

Document hard boundaries: what may import what, ownership rules, forbidden
dependencies, how they are enforced.

**4. Load-bearing conventions** — decisions a newcomer might reverse because
they look arbitrary. Explain WHY each exists.

**5. Testing conventions** — where repo behaviour differs from the obvious
(invariants instead of equality, snapshot policy, integration environment,
deterministic timing).

**6. Explicitly out of scope** — what should NOT be built or stubbed. Use
wording like `DO NOT stub these.` Empty placeholders create dark code and
misleading architecture.

**7. Known open items** — durable known issues or deferred architectural items
with the reason they remain. Do NOT turn CLAUDE.md into a task backlog.

**8. Where things are** — pointers to specs, plans, YAML builds, handoffs,
ADRs, runbooks.

## Currency

Update `<repo>/CLAUDE.md` in the SAME change that modifies a documented
convention. A stale CLAUDE.md is worse than none — it creates confident false
context.

## Do not duplicate global rules

Repository documentation contains repository-specific information only.
