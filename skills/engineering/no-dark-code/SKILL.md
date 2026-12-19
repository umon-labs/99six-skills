---
name: no-dark-code
description: |
  Enforce intentional programming through context engineering. Goes beyond dead code detection
  to ensure every module, function, and interface is structurally legible, semantically contracted,
  and comprehension-gated. Catches code that runs but nobody can explain — the real dark code.
  Use when writing new code, reviewing changes, auditing files, or before committing.
  Language-agnostic. Created by Al @ Nomu Labs.
---

# No Dark Code — Context Engineering Skill

> "Dark code is what you've shipped but don't understand."

This skill enforces **intentional programming** through a three-layer context engineering framework. It goes beyond catching dead imports and unused variables (though it does that too). The real target is code that *runs* but nobody can *explain* — the hidden liability that compounds until someone else owns your stack.

## Philosophy

Speed is good. Distributed authorship is good. AI-generated code is good. What's not good is losing legibility in the process. The answer isn't to slow down — it's to make the code self-describing so understanding doesn't depend on which human happens to remember why something was built.

**Legibility is a competitive moat.** In a market full of teams that can't tell you what's running in production, being the one who can is a real differentiator.

---

## THE TEN PATTERNS — code is dark if ANY of these hold

The fast checklist. (The Three Layers below are the *framework*; this is the *scan*.) Dark code goes
BEYOND dead code, which doesn't run. Dark code is alive, executes, may even be load-bearing — but
its purpose, contract, or correctness is opaque to anyone who didn't write it.

1. **Unexplained workaround** — a hack with no reference to root cause or issue. `// weird, but works` IS the darkness.
2. **Silent exception handler** — `try/catch` swallowing errors with no logging and no documented intent. If the catch is deliberate, say WHY in the log line itself.
3. **Magic constants** — numeric or string literals whose meaning isn't obvious from name or context. Replace with a named constant + comment.
4. **Vestigial imports / variables** — imported or declared but never used on the live path. Remove, or wire up.
5. **Implementation without contract** — function/class with no docstring, return value unstated, side effects undeclared. The reader can't predict behaviour from the signature.
6. **Untraceable callers/callees** — reachable only via dynamic dispatch, reflection, or string-based lookup, with no comment explaining the indirection.
7. **Configuration toggle nobody can explain** — a flag that's been `true` for two years with no record of why.
8. **Auto-generated code without regeneration instructions** — data files, JSON snapshots, scaffolded modules MUST carry a header naming the generator and how to re-run it.
9. **Dual-write / shadow systems with unclear authority** — two paths to similar data with no documented source of truth.
10. **Code only one person understands** — if removing the author would make it unmaintainable, it's dark. Refactor toward legibility.

**A COMMENT IS A CLAIM, NOT EVIDENCE.** Patterns 5, 7 and 8 are about documentation existing — but a
docstring that was true when written and false now is *worse* than none, because it is confidently
wrong. When a comment asserts a mechanism, grep the mechanism. Numbers derived from other numbers
(offsets, thresholds, budgets) go stale silently every time their input changes, and they are the
first line a future reader trusts.

## MANDATORY POST-EXECUTION AUDIT

After EVERY meaningful code change — feature, fix, refactor — scan the changed files against the ten
patterns above. This fires on the CHANGE, not on someone deciding to audit. When you find something:

- **Refactor immediately** where possible (rename, add the docstring, replace the magic number).
- **Annotate `// DARK CODE: <reason>` + a remediation plan** if a same-session fix isn't possible.
- **Flag it to the user explicitly**: "I introduced X and it's dark because Y — clean it now, or open a follow-up?"

**The bar:** a colleague who has never seen this file should be able to read any function and answer
*what does this do, why does it exist, and what would break if it changed?* If the answer requires
asking the original author, the code is dark and the fix is incomplete.

**Companion tools:** `dark-code-auditor` agent for a full-codebase pass using this framework;
`subtraction-test` to prove code is dark empirically by removing it and measuring impact.

---

## The Three Layers

### Layer 1 — Structural Context (WHERE)

Every module should answer: **Where does this fit?**

What it does, what it depends on, and what depends on it. This gives anyone reading the code an immediate map of its place in the system.

**Enforcement:**
- Every file should have a clear, singular responsibility derivable from its name and location
- Import chains should be traceable — if A imports B imports C, the dependency path should make logical sense
- Module boundaries should be clean — a utility module shouldn't import from a domain module
- Directory structure should mirror logical architecture, not grow organically

**Questions to ask:**
- If I dropped this file, what would break and why?
- Can I explain this module's role in one sentence without saying "it handles various things"?
- Does the import graph tell a coherent story or does it look like spaghetti?

### Layer 2 — Semantic Context (WHAT)

Every interface should answer: **What are the rules of engagement?**

The shape of the data isn't enough. Interfaces need to document performance expectations, failure modes, retry semantics, and behavioral contracts.

**Enforcement:**
- Functions that can fail should make failure modes explicit (return types, exceptions, error values)
- Side effects must be visible from the function signature or name — no hidden I/O buried in "utility" functions
- Data transformations should be traceable: input shape → output shape, with the transformation logic nameable
- Configuration should be centralized and self-documenting, not scattered as magic values

**Questions to ask:**
- If I call this function with valid-looking but slightly wrong input, will it fail loudly or corrupt silently?
- Can I predict this function's behavior from its name and signature alone?
- Are there implicit contracts (ordering, timing, state) that aren't visible in the code?

### Layer 3 — Comprehension Gate (WHY)

Every non-trivial decision should answer: **Why this approach?**

This is the filter that catches what the first two layers miss. It surfaces the questions a good senior engineer would ask anyway.

**Enforcement:**
- Non-obvious architectural choices should be self-evident from the code structure or justified by a brief comment
- Dependency selections should be intentional — no "it was in the template" dependencies
- Algorithm choices should match the actual constraints, not be the first thing that worked
- Error handling strategy should be consistent and deliberate, not ad-hoc per function

**Questions to ask:**
- Why was this dependency called here instead of at the boundary?
- Why does this cache/store data in this location — can other services that need it reach it?
- How is separation of concerns being maintained? Is business logic leaking into I/O code?
- If this was written by AI, did someone verify the approach matches the actual requirements?

---

## Dark Code Categories

### Category A — Dead Code (Mechanical)
Code that doesn't execute. Catchable by static analysis.

- Unused imports, variables, functions, classes, parameters
- Commented-out code (git remembers — delete it)
- Feature flags for shipped or abandoned features
- Conditional branches that can never fire
- Try/except blocks that silently swallow errors with `pass`
- Functions defined but never called
- Parameters accepted but never read
- Re-exports or compatibility shims for removed interfaces
- TODO placeholders with no associated work item

### Category B — Zombie Code (Structural)
Code that executes but serves no current purpose.

- Abstractions wrapping a single concrete implementation
- Factory patterns producing one product
- Base classes with exactly one child
- Middleware that passes through without transformation
- Configuration for features that don't exist yet
- Logging that nobody reads or alerts on
- Retry logic around operations that never fail in practice
- Validation of constraints that are already enforced upstream

### Category C — Opaque Code (Semantic)
Code that works but nobody can explain.

- Functions whose behavior can't be predicted from name + signature
- Magic numbers and strings without derivable meaning
- Implicit ordering dependencies between function calls
- Side effects hidden inside "pure-looking" functions
- Copy-pasted blocks from external sources, unmodified and ununderstood
- Complex conditionals that encode business rules nobody documented
- Error handling that differs per-function with no consistent strategy

### Category D — Orphan Code (Comprehension)
Code that runs but has lost its justification.

- Logic written for a constraint that no longer exists
- Workarounds for bugs that have been fixed
- Performance optimizations for bottlenecks that moved
- Compatibility code for platforms/versions no longer supported
- Defensive checks against states that the current architecture prevents

---

## Audit Process

### When writing new code:

Before every function, ask three questions:
1. **WHERE** — Can I name this function's role in the system in one sentence?
2. **WHAT** — Can someone predict this function's behavior from its signature?
3. **WHY** — Is the approach I'm choosing the right one for the actual constraints?

If any answer is no, fix the code before moving on.

### When reviewing existing code:

#### Step 1 — Scope
- Read changed files (from `git diff`) or target files specified by the user
- For each file, establish its structural role (Layer 1)

#### Step 2 — Scan by category
For each file, flag instances across all four categories (A through D):
- Note: file, line range, category, and what the code appears to do (if anything)

#### Step 3 — Verify
For each finding:
- **Category A (Dead)**: Grep for usage. Zero references → confirmed dark.
- **Category B (Zombie)**: Count actual consumers. One implementation behind an abstraction → premature. Zero meaningful transformations in middleware → zombie.
- **Category C (Opaque)**: Attempt to describe the function's behavior from its signature alone. If you can't → opaque.
- **Category D (Orphan)**: Check git blame for the original context. If the motivating constraint no longer exists → orphan.

#### Step 4 — Report
Present findings grouped by action:

**REMOVE** — Dead or orphan code. No current purpose. Delete it.
**SIMPLIFY** — Zombie abstractions. Inline, flatten, or remove the unnecessary layer.
**CLARIFY** — Opaque code. Rename, restructure, or extract until the code explains itself.
**DEDUPLICATE** — Same logic in multiple places. Extract to single source of truth.
**INVESTIGATE** — Looks dark but may have non-obvious purpose. Needs human decision.

#### Step 5 — Fix
With user approval, apply changes. After each fix:
- Run the test suite to confirm nothing broke
- If a removal breaks something, that code wasn't dark — restore and reclassify

---

## The Comprehension Gate Flywheel

The comprehension gate does two things at once:
1. It makes code **accountable** to the people who need to own it
2. The answers it surfaces feed back into your development process — better questions produce better code

When you find opaque or orphan code, the fix isn't just to delete or clarify it. The fix is to ask: **what process allowed this to ship without being understood?** Then adjust your specs, prompts, or review process so it doesn't happen again.

---

## DRY Enforcement

- **Constants**: Same magic value in 2+ files → extract to config
- **Logic**: Same transformation in 2+ places → extract to function
- **Validation**: Same rules in 2+ handlers → centralize
- **Types**: Same shape defined in 2+ models → one canonical definition

**Exception**: Test code may duplicate production shapes for clarity. Code that looks similar but evolves independently isn't a DRY violation — it's coincidental similarity.

## Functional Programming Enforcement

- **Mutation**: Function modifies its arguments → return new value instead
- **Hidden side effects**: I/O mixed into business functions → push to boundary
- **Unnecessary classes**: Stateless class with one method → make it a function
- **Inheritance for behavior**: Override to change behavior → use composition
- **Global mutable state**: Module-level state → pass as parameter or use context

---

## Quick Reference

| Layer | Question | Target | Action |
|---|---|---|---|
| Structural | WHERE does this fit? | Module role, dependencies, boundaries | Map or restructure |
| Semantic | WHAT are the contracts? | Signatures, failure modes, side effects | Clarify or rename |
| Comprehension | WHY this approach? | Architectural choices, trade-offs | Justify or simplify |
| Mechanical | Is this even used? | Dead imports, unreachable code | Delete |

## Usage

- `/no-dark-code` — Audit recent changes (git diff) across all four categories
- `/no-dark-code src/pipeline.py` — Audit a specific file or directory
- `/no-dark-code --deep` — Full codebase comprehension audit (slow, thorough)
- Invoked automatically before commits when used with the comprehension gate hook
