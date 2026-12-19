---
name: one-shot-debugger
description: |
  Systematic debugging methodology that guarantees thorough, lasting fixes. Five-phase process:
  Observe → Analyze → Design → Implement → Validate. Enforces falsifiable hypotheses,
  causality chain mapping, and a meta-debugging checklist before marking any fix complete.
  Prevents the "fix the symptom, miss the cause" pattern. Use when encountering any bug,
  test failure, or unexpected behavior. Created by Al @ Umon Devgrounds.
---

# One-Shot Debugger — Fix It Right The First Time

> The goal is not to make the error go away. The goal is to understand why it happened, prove your understanding is correct, fix the actual cause, and verify nothing else broke. One shot.

Most debugging is reactive: see error, grep for it, change something, hope it works. This system is **scientific**: observe, hypothesize, test hypotheses, prove root cause, design fix, implement minimally, validate exhaustively.

## THE ESCALATION LADDER — always try in this order (binding)

1. **First attempt: this framework, cold.** For ANY bug, test failure, or unexpected behavior, the
   FIRST move is the five-phase methodology below. Not a manual guess, not a quick patch — the
   framework, first, every time.
2. **Second attempt: run it AGAIN, with the learnings.** If the first pass didn't crack it, do NOT
   abandon the framework. Re-run it feeding in what the failed attempt taught you: which hypotheses
   were falsified, what the fix did and didn't change, what new evidence surfaced. A second
   disciplined pass with sharper priors beats thrashing. Carry the learnings forward explicitly
   (update observations + hypotheses); don't restart cold.
3. **Third: switch methods.** ONLY after two genuine passes have failed do you change approach —
   `systematic-debugging`, a `dark-code-auditor` / `subtraction-test` angle, bisecting, adding
   instrumentation and reproducing, a fresh worker subagent with the accumulated context, or
   stepping back to question the framing. State WHY the framework didn't resolve it and WHAT the
   new method attacks differently.

**The point:** this framework is the default entry point and gets **two honest tries** (cold, then
learnings-informed) before you reach for anything else. Never skip straight to step 3, and never
quick-patch to dodge the ladder.

**Anti-patterns:** jumping straight to "I think it's X, let me try fixing it"; trying multiple fixes
without isolating the failing hypothesis; declaring a fix done because the symptom disappeared
without proving the cause was addressed; skipping validation because "it looks fine".

## GitNexus code-intelligence (use when the repo is indexed)

If the project is indexed by GitNexus — a `.gitnexus/` directory, or a CLAUDE.md that says "indexed by GitNexus as …" — you have a queryable code knowledge graph on tap. It turns the guesswork parts of three phases into lookups: tracing the causality chain (Analysis), mapping blast radius (Design), and confirming scope (Validation). Reach for it **before** grepping blindly or hand-reading every caller.

**Gate first — a stale graph lies.** Read `gitnexus://repo/{name}/context` (or run `gitnexus status`). If it warns the index is stale, run `npx gitnexus analyze` before trusting any impact result. If the project isn't indexed at all, skip these tools and use grep / read — the five phases stand on their own.

| Phase | GitNexus tool | What it replaces |
| --- | --- | --- |
| 1 Observe | `mcp__gitnexus__query({query})` | grepping for the error/symptom; returns process-grouped execution flows + suspect symbols |
| 1–2 Observe / Analyze | `mcp__gitnexus__context({name})` | hand-tracing the callers/callees and processes of a suspect symbol (360° view) |
| 2 Analyze | `mcp__gitnexus__cypher({query})` | bespoke call-chain traces the graph can answer directly (read `…/schema` first) |
| 3 Design | `mcp__gitnexus__impact({target, direction: "upstream"})` | guessing the blast radius / side effects; returns callers + affected flows + risk level |
| 3 Design (routes/APIs) | `mcp__gitnexus__route_map` / `mcp__gitnexus__api_impact` | finding which routes and handlers a change touches |
| 4 Implement | `mcp__gitnexus__rename` | find-and-replace renames — this understands the call graph across files |
| 5 Validate | `mcp__gitnexus__detect_changes()` | eyeballing whether the diff touched only the symbols and flows you intended |

The phases below are written for a bare toolchain. The lines marked **GitNexus →** show where the graph makes a step faster and more certain — use them when the index is present and fresh.

## The Five Phases

Every bug goes through all five phases. No skipping. No "it's obvious." Obvious bugs have hidden causes.

### Phase 1: Observation

**Goal:** Capture everything. You cannot analyze what you haven't observed.

1. **Capture the full error** — complete stack trace, not just the message
2. **Reproduce it** — if you can't reproduce it, you can't verify a fix
3. **Document exact reproduction steps** — inputs, environment, timing
4. **Log the state** — what were the relevant variables, configs, and system state at failure time?
5. **Classify the error** by subsystem:
   - API / network
   - File system / paths
   - Threading / concurrency
   - UI / rendering
   - Dependencies / imports
   - Data / type mismatch
   - State / lifecycle

**GitNexus →** Instead of grepping for the error string, `mcp__gitnexus__query({query: "<error or symptom>"})` returns the execution flows and suspect symbols involved. Then `mcp__gitnexus__context({name: "<suspect>"})` gives a 360° view of any suspect before you open a single file.

**Output:** A clear, reproducible error description with full context.

### Phase 2: Analysis

**Goal:** Find the root cause, not the symptom. These are different things.

1. **Trace the error propagation chain backward** — from crash site to origin
2. **Build the causality chain** — document every layer:
   ```
   Layer 1 (Symptom):    TypeError at api_handler.py:145
   Layer 2 (Proximate):  Variable `user_id` is None, expected string
   Layer 3 (Contributing): No null check before database lookup
   Layer 4 (Origin):     Auth middleware silently returns None on expired token
   ROOT CAUSE:           Auth middleware swallows expiry errors instead of raising
   ```
3. **Form multiple competing hypotheses** — never assume your first guess is right
4. **Design falsifiable tests for each hypothesis:**
   - Hypothesis A: "Auth middleware returns None on expired token"
     → Test: Log middleware output with expired token → Confirmed/Eliminated
   - Hypothesis B: "Database returns None for missing user"
     → Test: Query DB directly with known user_id → Confirmed/Eliminated
5. **Require positive evidence** — correlation is not causation. "It stopped happening" is not proof you found the cause.
6. **Check for similar patterns** — if this bug exists here, does the same pattern exist elsewhere in the codebase?

**GitNexus →** `mcp__gitnexus__context({name: "<suspect>"})` lists the incoming/outgoing calls and the processes a symbol participates in — that is your causality chain, backward, without reading every file. For a specific call path, `mcp__gitnexus__cypher` traces it directly. For step 6, `mcp__gitnexus__query` finds the same pattern *semantically* across the codebase, not just literal string matches.

**Output:** A documented root cause with evidence, and a list of eliminated hypotheses.

### Phase 3: Solution Design

**Goal:** Plan the fix before writing code. Know what you're changing and why.

1. **Define the fix scope** — what files/functions will change?
2. **Identify all side effects** — what else could break?
3. **Map the impact:**
   - Control flow: what code paths pass through the fix?
   - Data flow: what variables are affected upstream/downstream?
   - Interface contracts: does this change any function's behavior from the caller's perspective?
4. **Write validation criteria BEFORE implementing:**
   - "The fix is correct if: [specific observable outcome]"
   - "The fix hasn't regressed if: [specific tests still pass]"
5. **Consider layered approach:** immediate containment + long-term structural fix
6. **Choose minimal change** — the smallest diff that fixes the root cause, not the symptom

**GitNexus →** This is the phase the graph helps most. `mcp__gitnexus__impact({target: "<symbol>", direction: "upstream"})` enumerates the direct callers, the affected execution flows, and a risk level (LOW / MEDIUM / HIGH / CRITICAL) at depth 1/2/3 — that IS step 3, done for you. Treat HIGH/CRITICAL as a stop-and-reconsider signal and report it before implementing. For a route or endpoint bug, `mcp__gitnexus__route_map` / `mcp__gitnexus__api_impact` show which handlers a change reaches.

**Output:** A fix plan with scope, impact analysis, and pre-written validation criteria.

### Phase 4: Implementation

**Goal:** Apply the minimal, targeted fix. Nothing more.

1. **Change only what the plan says** — scope creep in a bugfix creates new bugs
2. **Preserve interface contracts** — callers should not need to change
3. **Add validation at the boundary** where the bug entered — prevent recurrence
4. **Update logging** around the fix — make future debugging of this area easier
5. **Follow the project's code style** — a fix should look like it belongs

**GitNexus →** If the fix is a rename, extract, or move, use `mcp__gitnexus__rename` instead of find-and-replace — it edits every caller the graph knows about, with confidence-tagged edits, so you don't miss a dynamic reference.

**Anti-patterns to avoid:**
- Fixing the symptom instead of the cause
- Adding a try/catch that swallows the error
- "Defensive" code that hides the real problem
- Changing multiple things at once ("while I'm here...")

**Output:** A minimal, clean diff that addresses the documented root cause.

### Phase 5: Validation

**Goal:** Prove the fix works. Prove nothing else broke. Evidence, not hope.

1. **Verify the original bug is fixed** — reproduce the exact scenario, confirm it's resolved
2. **Run the fix's pre-written validation criteria** (from Phase 3)
3. **Test edge cases around the fix:**
   - Null/empty inputs
   - Boundary values
   - Concurrent access (if relevant)
   - Error conditions
4. **Run the full test suite** — regression check
5. **Check for the same pattern elsewhere** — if you found it in one place, grep for the pattern across the codebase

**GitNexus →** `mcp__gitnexus__detect_changes()` confirms your diff touched only the symbols and execution flows you intended — a surprise there is unfinished analysis, not noise. For a regression-scope view against the base branch: `mcp__gitnexus__detect_changes({scope: "compare", base_ref: "<default-branch>"})`.

**Output:** Evidence that the fix works and nothing else broke.

---

## The Meta-Debugging Checklist

Before marking ANY fix complete, verify:

```
[ ] 1. Root cause documented with evidence (not just "it works now")
[ ] 2. All affected code paths identified
[ ] 3. Fix addresses root cause, not symptoms
[ ] 4. Edge cases tested
[ ] 5. No invariants violated
[ ] 6. No regression in related functionality
[ ] 7. No performance degradation
[ ] 8. Fix is consistent with project architecture
[ ] 9. Error handling improved for future prevention
[ ] 10. Similar patterns checked elsewhere in codebase
[ ] 11. (If GitNexus-indexed) impact run on every changed symbol; HIGH/CRITICAL surfaced to the user
[ ] 12. (If GitNexus-indexed) detect_changes confirms the diff scope matches the plan
```

If any checkbox is unchecked, the fix is not done.

---

## Error Category Playbooks

### API / Network Errors
- Implement retries with exponential backoff
- Handle rate limiting explicitly
- Validate response shape before using data
- Test with mocked failures (timeout, 500, malformed response)
- **GitNexus →** `mcp__gitnexus__route_map` / `mcp__gitnexus__api_impact` to see which routes and handlers the failing endpoint touches

### File System / Path Errors
- Validate path types before operations (`isinstance` check)
- Use `os.path` or `pathlib` for cross-platform paths
- Wrap file operations in specific try/except (not bare `except`)
- Test with: None, empty string, nonexistent path, read-only, special characters

### Threading / Concurrency
- Ensure proper thread cleanup on exit
- Use structured communication (signals/events, not shared mutable state)
- Implement timeouts for long-running operations
- Test with forced cancellation and race conditions

### Data / Type Mismatch
- Trace the variable from origin to failure point (data flow analysis)
- Document every mutation along the way
- Add type validation at the boundary where bad data enters
- Never assume type consistency across function calls
- **GitNexus →** `mcp__gitnexus__context` on the mis-typed symbol traces its callees so you can follow the data flow to where the bad value enters

### State / Lifecycle
- Define valid states and transitions (state machine)
- Verify state consistency after operations
- Prevent impossible state combinations with assertions
- Log state transitions for debugging

---

## Debugging Journal

For complex bugs, maintain a running log:

```
## Debug Journal: [Bug Description]

### Hypothesis 1: [Description]
- Test: [What I did to test this]
- Result: [What happened]
- Verdict: ELIMINATED / CONFIRMED

### Hypothesis 2: [Description]
- Test: [What I did]
- Result: [What happened]
- Verdict: ELIMINATED / CONFIRMED

### Root Cause: [Confirmed hypothesis with evidence]

### Causality Chain:
Layer 1: [Symptom]
Layer 2: [Proximate cause]
Layer 3: [Contributing factor]
Layer 4: [Origin]
ROOT CAUSE: [The actual bug]

### Fix: [What was changed and why]
### Validation: [Evidence it works]
```

---

## Code Protection Patterns

After fixing a bug, harden the code:

### Function Contracts
```
PRE:  [What must be true before calling this function]
POST: [What is guaranteed after this function returns]
INV:  [What must remain true throughout execution]
```

### The Subtraction Principle
After fixing, ask: "If I removed my fix, would the bug come back?" If yes, you fixed the right thing. If no, your fix is dark code — something else actually fixed it.

## Usage

- `/one-shot-debugger` — Start the five-phase process for a bug you've encountered
- `/one-shot-debugger --journal` — Open a debugging journal for a complex investigation
- `/one-shot-debugger --checklist` — Run the meta-debugging checklist on a completed fix
