---
name: promptelings
description: "Use when the user states an outcome he wants rather than a technical change, asks to turn an ask into a goal prompt or /goal, says \"promptelings\", or when implementation should not begin until the desired end-state is clear."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Promptelings

Turn what Al wants into a goal prompt: a short statement of the result, written so
the executing session has to think, not follow. **The deliverable is the prompt.**

Al owns the WHAT. The executor owns the HOW, all of it: where to look, what to build,
which skills and agents to use, in what order, how to test. A goal prompt hands over
the problem, not a plan.

## The prompt is these parts, in this order

```text
/goal <the result, as a change in the world: what a person can now do, see or get>

Why: <the purpose behind it, one or two lines, in Al's terms>

Great looks like: <the bar, so the executor aims past "works">

Holds: <only Al's non-negotiables and real traps, if any>

DONE = <how anyone could tell the result exists, observed from outside>

Al does: <human-only steps, if any — outside DONE>
```

Drop any part that would be empty. Most good prompts are 400–900 characters.

**Goal line** — the result, not the work. "Visitors see our real client work right
after the services and know what to do next", never "add a work section below the
accordion".

**Why** — the reason the result matters. This is what lets the executor make good
calls you didn't foresee. Take it from Al's words and his standing purpose (helping
people spend their time on what matters); never invent one.

**Great looks like** — one or two lines naming the quality bar in Al's language:
"bold but flawless", "a stranger gets it in five seconds", "feels made by people".
This is what invites the executor to aim high instead of stopping at the first thing
that passes.

**Holds** — a constraint belongs here only if breaking it would cost Al something
real: data, money, a deploy, a promise to a client, a rule he has stated, a trap that
already burned time. Write the constraint, not its history.

**DONE** — one or two plain sentences describing the world once the result exists, as a
user, Al or a measurement would see it: "a first-time visitor goes from the services to
real client work to one clear next step, on a phone and a laptop." It must be something the
executor could be proven wrong about. It describes the result, never the work: "the cause
is found", "tests pass", "file X is unchanged" are the executor's own checks, not DONE.
Add a second sentence only when the result has an independent side that could fail on its
own (who must NOT be able to do it, data that must survive).

**Al does** — clicks, approvals, credentials, other people's replies. Anything here
must not be needed for DONE, or the session can never finish.

## What the prompt leaves to the executor

Every one of these is the executor's call, so the prompt is silent on them:
files, components, functions, endpoints, libraries, data shapes, layouts, copy drafts,
step order, how many options to try, which skills or agents to run, test plans,
"first read X, then Y". The executor's own instructions (CLAUDE.md, its skills)
already carry the house rules; repeating them adds noise and reads as a checklist.

One exception: when the result is open (a design, copy, an offer, a page) the prompt may say
"use the `range-and-refute` skill" in one line, so the executor builds real range and lets a
reviewer kill the weak options before Al picks. Name the skill, never its steps.

Firsthand facts you actually saw (a path, a number, a past failure) may go in when they
save real time, written as context ("the payments run through Mollie"), never
as an instruction ("edit the Mollie webhook").

## Before you write: is the WHAT clear?

If two reasonable readings of Al's ask would lead to different results he would care
about, reflect your reading in two or three plain lines and stop for his correction.
Otherwise write the prompt straight away. A technical uncertainty is never a reason to
ask: it is the executor's to find out, so let DONE cover it.

When you cannot stop (a subagent, a batch), write the prompt and mark it
`PROVISIONAL — my reading: <one line>`.

## Check it

Read the prompt as the executor would. For each line ask: **does this tell them what
the result is, or what to do?** Rewrite every "what to do" line as the result it was
aiming at, or delete it. Then: could a quite different but equally good approach pass
DONE? If not, DONE is a disguised plan; restate it as the outcome.

## Example

Al: "clients forget to pay their invoices. i want that sorted."

```text
/goal Clients pay on time without anyone at 99six having to chase them, and when a
payment is late we know about it before it becomes awkward.

Why: chasing money costs us hours and goodwill; that time belongs to the work.

Great looks like: a client never feels nagged or embarrassed; reminders read like a
friendly heads-up from a person.

Holds: no message ever goes to a real client without Al's OK while this is being built.

DONE = a client whose invoice runs late gets a friendly reminder at the right moment, a
client who has paid gets none, and Al sees at a glance which invoices are late.

Al does: approves the reminder wording and the first send to a real client.
```

Built 2026-08-18; rewritten 2026-10-26 after Al: "promptelings overly boxes the ai in,
it's supposed to give a goal prompt, not tell it specifically what to do."
