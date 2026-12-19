---
name: stage-for-me
description: "Use when the user types /stage-for-me, says \"stage it\", \"stage everything\", \"set it up so I only approve\", or whenever a setup needs a web console, dashboard or account page (Google Cloud, Meta, LinkedIn, Apple, Stripe, DNS, app stores, OAuth apps, API keys, deploys). You do every step in his browser yourself, including picking accounts, ticking pages, Save and the Allow that finishes the setup he asked for, using what he told you once without asking again. The user only does passwords/codes, payments and new legal terms. Ends with the verified end state, plus at most the one hard-line step left for him."
---

> **Who is Al?** Al runs 99six and wrote this for his own agent. Wherever it says "Al", read "the person you are working for".

# Stage for me

Al, 2026-12-05: *"stage all so I just have to approve … you setup everything in browsers so I only have to
approve and accept things you can't automatically do when setting up or creating stuff."*
Binding rule behind it: global CLAUDE.md "SET IT UP, AL ONLY APPROVES".

## Fill it in, carry it through (Al, 15 Dec 2026, binding)

*"If I ask you to say something I want you to just fill it in … you have the information because I've given you
the information once … you just have to replicate it and continue on … I don't want excuses."*

What went wrong that day: connecting 99six to Postiz, I kept handing Al half-steps. "Pick this Google account",
"tick 99six on this screen", "switch X account", "pick 99six and Save" — all things I already knew the answer to.
Every one cost him a round trip.

- **Anything Al has told you once is standing info.** Account names, handles, which brand, which email, which
  page, copy he approved. Find it (this chat, memory, kb logs, the setup log) and use it. Never ask for it again.
- **Every choice that has one right answer is yours to click.** Which account in a chooser, which Page or
  business to tick, which channel to select, Save in a picker, switching accounts in a switcher, Continue
  between screens. Do it, then check it landed (API, list, page state).
- **When Al asked for the setup by name** ("connect 99six Instagram to Postiz"), the Allow / Continue / Save that
  finishes exactly that setup is part of his ask. Click it. Don't park the tab and send him a list.
- **Finish the chain.** When one step shows the next gap (an unticked business, a missing return address),
  fix it in the same go. Report the end state, not a to-do.
- **The only things that go back to Al** are the hard lines below. Name the one step, not a menu, and say why in
  five words.

Hard lines, which no request moves (safety rules, not choices): typing passwords, codes or keys; paying or
buying;
ticking legal terms for a new account or agreement he hasn't seen; anything a login screen blocks. Everything
else, do.

## The split

```
 YOU (everything)                          AL (only this)
 ─────────────────────────────             ──────────────────────────────
 work out the exact steps                  log in, 2FA, codes, passwords
 check prerequisites (pages live, DNS)     the final Publish / Submit / Pay
 open the console in Chrome                accept terms / OAuth consent
 fill every field, add domains, scopes     anything money
 pick accounts, tick pages, select, Save   legal terms on a NEW agreement
 Allow/Continue that finishes HIS ask      
 script the terminal side and test it      
 after each step: verify it landed         
```

## Steps

1. **Read first.** The repo's `kb/output/` checklists, when it keeps any — don't repeat an old mistake.
2. **Prerequisites yourself.** Curl the URLs the form will ask for (home, privacy, callback). Missing → build or
   fix it first, never hand Al a form that will be refused.
3. **Browser work in Chrome** (load the claude-in-chrome tools in one ToolSearch). New tab, fill every field.
   Save a page when the save is only part of the setup Al asked for (branding, drafts, settings he named).
4. **Carry it through.** Pickers, account choosers, tick boxes, Save, and the Allow/Continue that finishes the
   setup he named: click them. Stop only at the hard lines above, or at publish/go-live, submit for review,
   delete, or anything that sends or posts that his message didn't already ask for.
5. **Never type** a password, key, token or code (safety rule). Login screens are his. Keys go through
   his password manager, never chat.
6. **Terminal side ready.** Any command after his click (re-login, restart, deploy) is a one-word or one-line
   command, tested, and named in the list.
7. **Hand over ONE list**, numbered, nothing else:
   ```
   Your clicks (tabs are open):
   1. Google Cloud → Audience → "Publish app" → Confirm
   2. Then type: ! <command>   (opens Google; pick your account, Allow)
   ```
8. **After he says done: verify it yourself** (page state, API call, a test run) and report RAN, not assumed.
9. **Log it** in the repo's `kb/raw/<date>-<topic>.md` (what happened, mistakes included, no secrets).

## Don't

- A menu of options, "you could try", or a step that can't work (find the working route first).
- Asking him to repeat a step you could check yourself.
- Asking him for something he already told you, or handing back a choice with one right answer.
- Half-doing a step ("I opened it, now you pick X") when X is known.
- Leaving him to find a button: the tab must already be on it.
