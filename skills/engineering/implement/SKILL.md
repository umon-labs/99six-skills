---
name: implement
description: "Use when implementing a feature, fixing a bug, or making any code change that needs proper test coverage with edge cases, security-first review, and visual evidence on crucial UI flows before reporting completion. Loops /qa with Playwright MCP until clean."
---

# Implement

End-to-end implementation gate. Writes the code, writes the tests (backend TDD + frontend Testing Trophy), captures visual evidence on the parts that matter, and self-heals via /qa + Playwright MCP until everything is green.

## THIS SKILL RUNS UNDER `/evidence-mode` — LOAD IT FIRST

**Invoke `/evidence-mode` as the first action of every `/implement` run**, before Step 0. Not a
"see also" — it governs every claim this skill makes, and it stays in force until the report is
delivered.

The two are not redundant. They run on different axes and neither covers the other:

| | Governs |
|---|---|
| `/implement` | **what to do, in what order** — a process gate. It sequences work. |
| `/evidence-mode` | **how you know, and how you say it** — an epistemic gate. It sequences nothing. |

`/implement` tells you to PRODUCE evidence. `/evidence-mode` governs the CLAIMS you make about
it — including claims about code this skill never told you to touch.

**Why this was added (2026-08-16).** Two failures in one session, both inside a run that had
passed every gate below:

1. Step 6's sign-off line — *"Tenant-scoped: yes. Auth required: yes. Input validated: yes. PII
   in logs: none."* — is four factual claims wearing a checkbox, and every one is writable from
   reading the code. It shipped with **one** of the four actually measured. The template rendered
   all four identically.
2. Step 3 (visual evidence) could not be completed — the SPA rendered blank three times. This
   skill has exactly two states, done or keep looping, and no vocabulary for *"this gate did not
   pass and here is what that costs you."* Without `/evidence-mode`'s closing rule the failure
   would simply have vanished from the report, and the reader would have taken "tests pass, build
   clean" as covering the thing they actually asked about.

Steps 0–5 are actions and mostly self-verifying: a failing test is loud. **Step 6 is where the
whole run collapses into claims**, and the only place where reading and running become
indistinguishable to the reader, because they were not watching the terminal. That is where this
binds hardest — see Step 6.

## Arguments

Optional: short task description (e.g. `/implement add tenant invite revoke endpoint`). If omitted, infer from the current conversation.

## Instructions

### Step 0: Pre-flight — security-first reading

BEFORE writing a line of code:

- Re-read the **SECURITY FIRST** and **GDPR FIRST** sections of the repo's own `CLAUDE.md` (repo
  root; in umon that is `CLAUDE.md` beside `package.json`). Path is deliberately relative — this
  skill is global and runs in every project. It previously hardcoded `/Users/someone/git/project/`,
  a path that does not exist on this machine, so this step silently re-read nothing. Verified
  2026-08-16. Run the 7-question security checklist (auth, RBAC, tenant isolation, input validation, secrets, rate limit, headers) and the 7-question GDPR checklist (lawful basis, minimization, deletion, export, scoping, consent, retention) against the planned change.
- Identify the surface: backend route(s), frontend component(s), DB schema, third-party integrations.
- If ANY answer is unclear, STOP and ask the user — do NOT write code on guesswork.

### Step 0.5: GitNexus impact pre-flight (MANDATORY)

BEFORE writing or editing any code, run GitNexus to understand blast radius. This is non-negotiable per CLAUDE.md.

1. **Discover the surface.** For each symbol you plan to touch (function, class, route, hook):
   ```
   mcp__gitnexus__context({name: "<symbolName>"})
   ```
   This returns callers, callees, and which execution flows the symbol participates in.

2. **Run upstream impact for every symbol you will modify:**
   ```
   mcp__gitnexus__impact({target: "<symbolName>", direction: "upstream"})
   ```
   Report the blast radius to the user in the implementation summary: direct callers, affected processes, risk level.

3. **HIGH or CRITICAL risk → STOP and warn the user** before proceeding. Do not silently push through.

4. **For unfamiliar areas**, use `mcp__gitnexus__query({query: "<concept>"})` to find execution flows instead of grepping. It returns process-grouped, ranked results.

5. **If the index is stale** (tool warns), tell the user to run `npx gitnexus analyze` and STOP. Do not proceed on a stale graph.

Skip this step ONLY for: pure new files in greenfield directories with zero callers (rare), config-only edits, or doc-only edits.

### Step 1: Backend — TDD (mandatory per CLAUDE.md)

For every backend change:

1. **RED.** Write the failing test FIRST. Place in `backend/tests/integration/` (real DB, hits route) or `backend/tests/unit/` (pure logic, mocked deps). Test name describes the behavior, not the implementation.
2. **GREEN.** Write the minimum code to pass.
3. **REFACTOR.** Clean up, keep tests green.

Edge cases that MUST have a test:

- **Auth**: 401 for unauthenticated, 403 for wrong role, generic error messages on auth endpoints (no email/user existence leakage).
- **RBAC + tenant isolation**: a user from tenant A is rejected when accessing tenant B's data. Every query is `organization_id`-scoped.
- **Input validation at boundaries**: type, length, format, content. Reject HTML in text fields. Reject non-string types.
- **Parameterized SQL**: assert via code review; never concatenate.
- **Rate limit**: where applicable (auth, register, forgot-password).
- **Webhook signatures**: verified in ALL environments, no unsigned fallback.
- **Idempotency / race**: feature gate atomicity, double-submit, replay.
- **Error path**: invalid IDs, missing rows, malformed JSON.
- **GDPR**: deletion cascades, export includes the new field, no PII in logs.

Run `npx vitest run --project=integration <new-test-file>` after each RED→GREEN to keep the loop tight. After backend code change always: `docker restart umon-backend`.

### Step 2: Frontend — Testing Trophy (tests AFTER per CLAUDE.md)

Implement the UI first, then layer tests:

- **Unit (~15-20%)**: pure functions, scoring, transforms — no React.
- **Integration (~60-70%)**: render with `renderWithProviders` + real Context, intercept network with MSW. NEVER `vi.mock` apiClient or service modules. NEVER `fireEvent` — use `user-event`.
- **E2E (~10-15%)**: Playwright spec for critical revenue flows only (signup, onboarding, CV edit/download, subscription, application pipeline).

Edge cases that MUST have a test:

- **Loading state**: skeleton/spinner visible while data loads.
- **Empty state**: zero rows / no results message.
- **Error state**: API failure surface, retry path.
- **Permission-gated UI**: feature-gate hidden / blocked variant.
- **Tenant scoping**: scoped data does not bleed across personas.
- **Form validation**: invalid input rejected with user-visible message; XSS payload rendered as text, not HTML.
- **i18n / language toggle** if the changed component is localized.

Use seeded fixtures from `frontend/test/fixtures/`. NEVER hardcode test data inline. NEVER call real AI/LLM APIs from tests.

### Step 3: Visual evidence on crucial parts (Playwright MCP)

For every change that touches user-facing UI, capture **evidence** with Playwright MCP — not just a screenshot, a verified user flow:

1. `mcp__playwright__browser_navigate` to the affected page.
2. `mcp__playwright__browser_snapshot` to confirm DOM shape and a11y tree.
3. Drive the actual happy path with `browser_click` / `browser_fill_form`.
4. `mcp__playwright__browser_take_screenshot` of the **crucial state** (e.g. dialog open, badge colored, count rendered, error toast).
5. `browser_console_messages` to confirm no console errors.
6. Repeat for at least one **failure / edge state** (empty, error, permission-blocked) — evidence isn't just the happy path.
7. `mcp__playwright__browser_close` when done.

If the flow touches AI / paid endpoints, stop the manual run before real tokens are spent — the E2E should already cover the stubbed path.

Save screenshots under `.playwright-mcp/` (NEVER repo root — CLAUDE.md forbids it).

### Step 4: Run /qa (mandatory)

Invoke `/qa`. It runs code review, build, lint, affected tests, and browser verification.

### Step 5: Fix loop — /qa + MCP, root-cause only

If /qa fails or MCP shows a regression:

1. **Read the failure**, not just the screenshot. For Playwright flakes follow the 4-step playbook in CLAUDE.md (`Flaky Test Debugging`): reproduce under `--repeat-each=5 --retries=0`, read the network trace, map missing requests to React state, wait on a state signal not a timer.
2. **Fix the root cause.** NEVER `page.waitForTimeout`, NEVER bump `--retries`, NEVER add retry-click loops, NEVER skip hooks (`--no-verify`), NEVER mock around the bug.
3. Re-run `/qa` AND re-drive the relevant Playwright MCP flow.
4. Loop until: build OK, lint OK, all affected tests pass, MCP shows happy + edge states clean.

When stuck after two failed cycles, STOP and ask the user — don't burn the budget retrying.

### Step 6: Report

Only after /qa is clean and MCP evidence is captured:

- Run `mcp__gitnexus__detect_changes()` and include its output in the report — verify only expected symbols and execution flows were affected. Flag any unexpected scope to the user.
- One-paragraph summary of what changed and why.
- List of new/updated tests with file paths.
- Inline links to the Playwright MCP screenshots that prove crucial behavior.
- Explicit security/GDPR sign-off — **per item, labelled RAN or READ**, never a bare row of
  "yes". Each of these is a factual claim and every one can be written from reading the code:

  ```
  Tenant-scoped:    RAN  — test fails if the query crosses tenants (path/to/test.js)
  Auth required:    READ — inherited the route's existing guard, never exercised it
  Input validated:  READ — parameterised $1/$2 by inspection, not probed
  PII in logs:      READ — read the log line, never triggered it
  ```

  A sign-off carrying three READs is not a failure — it is just true, and it tells the reader
  exactly where to look. A sign-off carrying four unlabelled "yes"es tells them nothing and
  reads like four measurements.

- **Close with "What I did NOT check."** Mandatory, and it is part of the answer rather than an
  admission. Any gate above that could not be completed — a blank screenshot, an unrunnable
  suite, an untested edge — is named here with what it would take to close it. A gate that
  silently vanishes from the report is worse than a gate that visibly failed.
- **Never report a green suite you did not run this turn.** Citing an earlier run is fine; say
  which turn it was and paste what it printed. "Tests pass" sourced from memory of a previous
  edit is a READ claim wearing the grammar of a RAN one.

DO NOT commit or push. Wait for the user to invoke `/sync`, `/pr`, or "commit".

## Edge cases

- **Backend-only change**: skip Step 2 and the MCP browser steps in 3, but Step 4 (/qa) still runs.
- **Frontend-only change**: skip Step 1; still cover the security checklist (XSS in rendered fields, route-guard, no token in localStorage).
- **Static asset / config change**: Steps 1-3 are N/A; run `vite build` as the only verification, then report. No commit.
- **No tests possible** (e.g. infra-only): say so explicitly in the report — never silently skip.
- **/qa keeps failing on the same issue twice**: STOP. Surface the failure to the user with the exact error and the steps already tried.

## Red flags — stop and reset

- Implementing before writing the backend test (TDD violation).
- Adding `page.waitForTimeout`, `--retries`, or retry-click loops to make a flake go away.
- Mocking apiClient or a service module with `vi.mock` instead of MSW.
- Hardcoding test data inline instead of using `frontend/test/fixtures/`.
- Skipping the security/GDPR checklist because "this change is small".
- Committing or pushing without an explicit user request.
- Saving screenshots, working files, or temp .md files to the repo root.

If any of the above happens: undo, re-read CLAUDE.md, restart the relevant step.
