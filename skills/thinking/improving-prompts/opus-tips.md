# The 12 tips — catalogue, with triggers

## Provenance, read this before quoting any of it

Source: a YouTube walkthrough Al pasted on 2026-09-25, summarising what it called
Anthropic's official prompting guide for Opus 5.5. It is a third-party auto-transcript
("Entropic", "claw.md", "Ous 55"), so it is **hearsay about a document, not the document**.

Trust levels used below:
- **VERIFIED** — confirmed against the installed tool or official docs in-session, with the check named.
- **CLAIMED** — only the video says it. Usable as a hypothesis, never quoted to anyone as Anthropic's position.
- **MODEL-SPECIFIC** — a claim about one model version; re-check when the model changes.

Nothing here overrides `~/.claude/CLAUDE.md`. Where a tip collides with Al's own
rules, Al's rules win and the collision is named in the diagnosis.

## The split that matters

Only 7 of the 12 are things you write **in a prompt**. The other 5 are **settings or
habits**. A prompt improver that stuffs settings advice into prompt text is making the
prompt worse. Mention a settings tip once, in prose, outside the prompt block.

| # | Tip | Kind | Fires when |
|---|---|---|---|
| 1 | Effort default is per model, not a flat "medium" | setting | Al asks which effort, or complains about speed/quality |
| 2 | Pick your own default by testing effort levels on real work | setting | Al asks which effort and has a repeatable task |
| 3 | One instructions file: AGENTS.md is read by more than one agent tool | setting | The prompt edits CLAUDE.md / AGENTS.md, or Al runs several coding agents |
| 4 | Changing effort mid-conversation no longer wipes the prompt cache | setting | Al avoids switching effort to protect cache/cost |
| 5 | Banked usage resets exist; spend one when you actually run out | setting | Al is out of usage or near the cap |
| 6 | Do not ask it to print its reasoning before answering | prompt | The prompt says "explain your reasoning first", "think step by step out loud, then answer", "show your chain of thought" |
| 7 | In long chats, say earlier answers are settled | prompt | Long session, and it keeps re-opening decisions already made |
| 8 | Make it keep a checklist it ticks off | prompt | Many items, long run, and stopping early would be silent |
| 9 | Give a time budget | prompt | A real deadline exists, or the run has a sane duration |
| 10 | Say "time matters" | prompt | Speed wanted but no sane budget can be guessed |
| 11 | Name the design direction, or it falls back to its defaults | prompt | Any visual ask with no design system or reference attached |
| 12 | Give it crop/zoom tools for dense images | prompt | Technical drawings, dense charts, screenshots of small text |

## The prompt-side seven, with the wording to insert

**6 · Do not ask for reasoning on demand — MODEL-SPECIFIC, CLAIMED.**
The claim: a prompt that asks the model to write out its reasoning before answering can
be refused outright, the stated reason being reasoning extraction. Fix by asking for the
*artifact* instead of the *thinking*: "list the assumptions you are making" or "state
which option you rejected and why" both survive, because they ask for a conclusion, not
a transcript of deliberation. Delete "think out loud", keep "show your working" only when
the working is the deliverable, like a derivation or a diagnosis.

**7 · Earlier answers are settled — CLAIMED.**
The claim: on a long thread it re-examines answers it already gave, which wastes a turn
on a small follow-up. Insert: `Treat everything already settled in this conversation as
settled. Only revisit an earlier answer if I ask about it, or if you have found it wrong.`
Put it in CLAUDE.md once, rather than in each prompt, when it happens often.

**8 · Keep a checklist — CLAIMED.**
The claim: on long runs it posts progress updates, and one of those updates can end the
turn while work remains. Insert: `Keep a checklist of every item in scope. Tick items off
as they land. At the end of each turn, re-read the list and keep going while anything is
unticked.` Worth it when the item count is above roughly five and a half-finished run
would look finished. The scope list must be enumerable, or the checklist is theatre.

**9 · Time budget — CLAIMED.**
The claim: it paces itself against a stated wall-clock budget. Insert: `Finish within
N minutes.` Only when a real deadline exists. A budget on work that cannot be rushed buys
a worse answer, not a faster one.

**10 · "Time matters" — CLAIMED.**
Two words, for when speed is wanted and no honest number exists. Weaker than 9 and does
not collide with quality rules the way a hard budget does.

**11 · Design defaults — CLAIMED, and consistent with what Al already sees.**
The claim: with no direction it reaches for the same look every time (cream grounds,
italic accents), and "make it less generic" only swaps one default for another. Fix by
naming the material: a design system, a reference image, exact banned styles. Al already
has `design-craft` for this, which goes further by painting variants before the build.
On a visual ask, point at that skill instead of bolting a sentence onto the prompt.

**12 · Crop and zoom — CLAIMED.**
The claim: on dense images, giving it an image library (PIL, OpenCV) so it can crop and
zoom beats sending one flat high-resolution picture, and costs fewer tokens because it
feeds itself the region that matters. Send the highest resolution you have and let it
choose the crop.

## The settings five, one line each, said in prose and never inside a prompt

**1 · Start at medium.** CHECKED AND WRONG AS STATED — the documented default is per
model (Opus 5.5 medium, Opus 4.7 xhigh, everything else high), so repeating "use medium"
to Al on any other model lowers his effort rather than tuning it. See `verified.md`.

**2 · Test it on your own work.** Take one real recurring task, run it at each effort
level, compare side by side, then set your own default. This one is sound regardless of
which model is current, because the answer is measured rather than quoted.

**3 · One instructions file.** See the VERIFIED note recorded in this skill's
`verified.md`, which records what was actually confirmed about AGENTS.md rather than what
the video said.

**4 · Effort switching and the cache.** CHECKED AND WRONG AS STATED — on most models the
cache is still fully invalidated by a mid-session effort change; keeping it is a narrow
exception gated on model, auth and platform. Never promise Al a saving. See `verified.md`.

**5 · Banked usage resets.** Settings, then Usage, then the resets box; spend one when
actually blocked rather than early, and check its expiry date. CLAIMED.
