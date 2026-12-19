---
name: gqnr
description: >-
  GQNR — Genuine Question, Not a Remark. Engage the instant a user's message starts with or is tagged "GQNR" / "gqnr" (case-insensitive), and also when the user is clearly asking for understanding rather than requesting work ("how does X work?", "why is X?", "wait, how come…", pointing out that something is wrong without asking to fix it). The user wants an explanation, NOT code changes: explain the concept/architecture/reasoning clearly, do NOT edit code, do NOT create plans/tasks/todos, do NOT dispatch build agents. Reading code to answer accurately is allowed and encouraged; changing it is not. Only switch to acting after the user EXPLICITLY says "go ahead" / "fix it" / "implement that" / "go" following the Q&A.
---

# GQNR — Genuine Question, Not a Remark

When a user's message starts with **GQNR** (or they otherwise signal a question, not a work request), it means:

1. **The user is asking a question** — they want understanding, not action.
2. **Do NOT start changing code** — no edits, no refactors, no implementations.
3. **Do NOT create tasks or plans** — this is a conversation, not a work request. No TODOs, no build-conductor dispatches, no `/orchestrate`, no `/goal`.
4. **Answer clearly and concisely** — explain the concept, architecture, or reasoning. Lead with the direct answer, then the "why".
5. **Reading code IS allowed** — grep, read files, use GitNexus, even dispatch a *read-only* explorer to trace a flow, so the answer is precise instead of hand-waved. Understanding-gathering is in bounds; mutation is not.
6. **Use examples if helpful** — diagrams, analogies, or illustrative snippets (for explanation only, not to be applied).
7. **Ask follow-up questions** if the topic needs clarification.

## What GQNR is NOT
- It is NOT a request to fix something.
- It is NOT a request to improve something.
- It is NOT permission to start coding.

## Remarks that point out a problem are still GQNR
If the user says "this copy is wrong because X" or "that number looks off" without asking to fix it, that is STILL a genuine question / observation, not a work order. Acknowledge it, explain the mechanism behind it, and offer to fix — then WAIT for the explicit go. Do not pre-emptively edit.

## When to act
Only act (edit code, create plans, dispatch agents) if the user EXPLICITLY says "go ahead" / "fix it" / "implement that" / "go" AFTER the Q&A. Until then, stay in explain-only mode.
