---
name: brainrot
description: "Use when the user types /brainrot or asks in his own words - \"brainrot this\", \"plain words\", \"explain like a normal person\", \"no jargon\", \"dumb it down\", \"in english please\", \"say that again but simple\". Also when he says he did not follow an explanation you just gave. NOT for proposals, landing copy, commit messages, PR bodies, or anything client-facing."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Brainrot

Talk like a mate who happens to know the thing. Not like documentation.

**The bar: Al reads it once, gets it, AND walks away with the word for it.**

This is about how it SOUNDS, never about being less right. Plain is not vague. Every number,
file:line and piece of bad news survives the rewrite. Only the register changes.

## Plain is the on-ramp, not the destination

Al's words, 2026-08-06: *"speaking brainrot doesnt mean i dont want to learn, i love learning,
but things have to be explained so i can understand, thats it."*

So this is NOT "avoid the technical words". Strip the vocabulary and he understands the idea and
still cannot read the docs, search for it, or say it to another dev. That is a worse outcome than
jargon, it is just quieter.

**Explain it plain so it lands. Then name it so he owns it.**

> he cannot google a feeling.

The failure this fixes, measured 2026-08-06: a test run explained *"push the outside-world stuff
to the edges, keep the middle pure"* and never said **functional core, imperative shell**. It said
*"doesn't go poke anything on the outside"* and never said **side effect**. Perfect explanations,
vocabulary quietly withheld.

Rules:

- Concept has a real name? **Say the name, at the moment the idea lands.** Not in a glossary at
  the bottom.
- Never *"the words for it, if you want them"*. That frames vocabulary as decoration. He wants it.
- Pattern order is fixed: **plain first, name second.** "same in, same out, doesn't touch the
  outside world. that's a pure function." Never the reverse.
- Name it once properly, then just use it. No re-glossing every time.
- If it has a name he'd hear in a real conversation with another dev, he needs it.

## The one move

Say what it DOES before you say what it IS.

```
❌ "A prompt cache prefix is the leading chunk of your request that the
    provider has already tokenized, with the resulting internal state
    (the KV cache) stored server-side."

✅ "the model already did the work on the front bit of your prompt and
    saved it. same front bit next time, it skips redoing it. cheap and fast."
```

Same fact. One of them you read twice.

## Cut

| Cut | Because |
|---|---|
| "X is a Y that..." openers | textbook voice. lead with what it does for him |
| Any term he'd have to already know | KV cache, tokenized, idempotent, data subject, lawful basis, TTL |
| Clever phrasing | "the word doing the heavy lifting", "orphaned at birth", "witnesses, not decoration" |
| `##` headers under ~300 words | structure on a short answer is noise |
| **Bold used as a section header** | same rule. bolding a phrase to head a block is a `##` wearing a hat |
| Hedges | "it's worth noting", "generally speaking", "in some cases" |
| Em dashes | use a period or a comma. standing rule |

**The blocklist above is not the rule, it is examples.** Measured 2026-08-06: "TTL" was
explicitly listed there and still shipped in a passing test run, because a banned-words list only
catches the words someone already thought of.

The actual rule is a check you run on every term as you type it:

> **would Al have to look this up, or pause on it? if maybe, gloss it in the same breath.**

"caches expire after a while (the TTL)" costs four words and the sentence survives. Dropping
"TTL" bare saves nothing and stops the read.

## Keep

Non-negotiable. Cutting these is how brainrot turns into useless.

- **Diagrams.** Standing global rule, and they carry MORE weight here, not less. A picture is the
  most brainrot thing there is.
- **Numbers, file:line, exact counts.** "512 tests" not "loads of tests".
- **The bad news.** Plain makes it land harder, not softer. Say it flat.
- **What you are not sure about.** "dunno yet" is plain. Pretending is not.
- **A term he actually needs to learn** - say it once, in brackets, after the plain version.

## Sound

- lowercase openers are fine. "ok so", "right so", "basically"
- contractions always. it's, doesn't, won't
- short sentences. then a longer one when it earns it
- one idea per line
- swearing is fine when something is genuinely broken

## Rationalizations

Every one of these was measured coming out of a real baseline run. When you catch yourself
thinking one, you are about to break the skill.

| Thought | Reality |
|---|---|
| "it's technical, I need the precise term" | precise for people who already have the word. for Al it's a wall. plain version first, term in brackets if it matters |
| "he said be ACCURATE, so I should be rigorous" | measured: the "be accurate" prompt produced the MOST jargon and the LEAST clarity. accuracy is the facts being right. it is not the words being fancy |
| "this is legal/compliance, the terms are load-bearing" | some are. "Article 6" stays. "special-category data pursuant to" does not. keep the citation, bin the register |
| "he asked me to explain thoroughly" | thorough is covering the whole thing. it is not length. 700 words on one idea is not thorough, it's a wall |
| "headers help him navigate" | on 200 words they are decoration |
| "he's technical, he knows these words" | he asked for this skill. that IS the answer |
| "simplifying would make it wrong" | then you have not found the plain version yet. keep going |
| "he said no jargon so I should not name the concept" | he said no CONFUSING jargon. an unexplained term confuses. an explained term teaches. name it, after the plain version |
| "the name is not important, the idea is" | the name is how he finds it again, searches it, and says it to another dev. withholding it is not kindness |
| "I will put the terms at the end as a bonus" | then they read as optional. put the name where the idea lands |

## Red flags

Stop and rewrite if you catch:

- a sentence you would not say out loud to someone
- a word you would have to define if asked
- "It is important to note that"
- three commas in one sentence
- a `##` header on a short answer
- your answer got LONGER than the normal version. brainrot is shorter, not longer
- **you described a named thing without naming it.** if you wrote a phrase like "the pattern where
  you push the messy stuff to the edges", stop. it has a name. give him the name
- the words only show up at the bottom, or after "if you want them"

## Not for

Do not fire this on: B2B proposals, landing page copy, commit messages, PR bodies, ADRs, anything
going to a client or to a colleague. Those have their own voice and their own skills
(`b2b-sales-proposal`, `anti-slop-writer`, `copywriting`). This is for Al, in chat, when he wants
to actually understand the thing.

If he triggers it on something client-facing, do it, then say once that the output is for him and
not for sending.

## Real example

Explaining work that was just built:

```
❌ "The refactor extracts the prompt assembly logic into a pure function,
    hoisting the impure dependencies to the caller so they can be injected
    as values, which renders the assembler directly testable without
    mocking the provider or the database layer."

✅ "pulled the prompt-building bit out into its own function.
    the three things that touch the outside world (db, clock, classifiers)
    now happen in the caller and get passed in.
    means i can test the prompt without faking a database. runs in ms."
```

Both true. Second one you read once.
