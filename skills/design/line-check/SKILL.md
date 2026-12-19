---
name: line-check
description: "Use before the user sees any headline, hook, cover line, slide title or ad line, in any brand. Triggers on \"is this line clear\", \"know what?\", \"same as what?\", \"unclear\", \"hanging sentence\", \"doesn't make sense\", and on every post cover and slide headline. Cold readers who see only the line list the questions they must ask before they know what it claims; a line that needs one fails."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Line check

Al, 18 Dec 2026, on two Umon covers: "You know 6 weeks ahead" (know what?) and "Same work, but each vacancy words it
differently" (what is same work?): "it's unclear, can we build a check for these sorta sentences?"

A line fails when a stranger has to ask: an action with nothing it acts on, a word that points at or compares with
something not in the line (same, other, more, last, first, it, this, one), a thing that is never named, or a short form
nobody explained.

```
node ~/.claude/skills/line-check/line-check.mjs lines.txt --known "Umon,99six"   # exit 1 = a line fails
node ~/.claude/skills/line-check/prove.mjs                                       # the check still tells bad from good
```

- `lines.txt`: one line per row, `[label] text`. A row starting with `> ` after a line is what the same slide also
  says or shows (a question with its answer, a headline with the labels in the picture); the two are judged together.
- Covers and first lines are read with nothing else: they must pass alone.
- Three separate Opus reads per run; a line fails when two had to ask. Regex hints name the likely word, they never decide.
- Covers and hooks: add `--max-words 9`. Al, same day, on clear but long rewrites: "slab of text, no one reads". Short AND clear; let the picture carry context and pass its labels on the `> ` row.
- Fix by naming the thing ("Every vacancy describes the work you do in its own words."), never by cutting words.
  That clarity-over-brevity rule is for spoken lines; a cover stays short.
- Run it on the first draft, together with `slop-check`. A fail is blocking.

## Al's verdict outranks the readers

18 Dec 2026: the check failed "Your best skills have no keyword." and "Find the gap before you pick a course." read
cold; Al: "this one was great already", "this one also good". Both sit next to a picture that names the thing (a
search box with 0 results; "Python: the gap"). So always pass what the picture shows on the `> ` row before calling a
cover unclear, and never rewrite a line Al already approved because the check failed it: show him the finding instead.
