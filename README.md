<p>
  <a href="https://99six.dev"><img alt="99six skills: the skills we build software with. npx 99six-skills" src="./assets/banner.png" width="100%"></a>
</p>

# 99six skills

Coding agents guess, patch the symptom and call it done. At [99six](https://99six.dev) we wrote a rule down every time ours did that. These are those rules: 31 skills and 5 agents we use every day to build and run software.

```bash
npx 99six-skills
```

A menu opens. Pick with space and press enter. The tools found on your machine are already ticked: Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode, Windsurf, Hermes, OpenClaw and others.

<p><img alt="The 99six skills menu in a terminal: groups as tabs, a list to pick from, then a choice of tool" src="./assets/menu.png" width="100%"></p>

## Other ways to install

Without the menu:

```bash
npx 99six-skills --list                       # everything in the pack
npx 99six-skills --all                        # everything, for every tool found on this machine
npx 99six-skills --skill gqnr --to codex      # one skill, for Codex
```

`--to` takes `claude`, `codex`, `cursor`, `gemini`, `copilot`, `opencode`, `windsurf`, `hermes`, `openclaw`, `project` (this folder only) or `all`. Leave it out and it installs for every tool it finds.

| Tool | Where the skills go |
|---|---|
| Claude Code | `~/.claude/skills`, agents in `~/.claude/agents` |
| Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode, Windsurf, Goose, Cline, Roo, Kiro, Amp and most others | `~/.agents/skills`, the folder they share |
| Hermes | `~/.hermes/skills` |
| OpenClaw | `~/.openclaw/skills` |

If you already have a skill with the same name it is left alone. Add `--force` to replace it: your old one is moved to a `.99six-backup` folder first.

As a Claude Code plugin, which updates itself:

```bash
claude plugin marketplace add umon-labs/99six-skills
claude plugin install 99six-skills@99six
```

With the [skills](https://github.com/vercel-labs/skills) installer:

```bash
npx skills@latest add umon-labs/99six-skills
```

Use one way per tool. Two together give you every skill twice.

## Where to start

Five skills cover most days:

- [`gqnr`](./skills/thinking/gqnr/SKILL.md): start a message with "gqnr" and the agent explains without touching your code.
- [`evidence-mode`](./skills/thinking/evidence-mode/SKILL.md): every claim about your code is marked RAN (it ran the command) or READ (it read the source).
- [`one-shot-debugger`](./skills/engineering/one-shot-debugger/SKILL.md): five steps that find the cause of a bug before any fix is written.
- [`session-handoff`](./skills/thinking/session-handoff/SKILL.md): ends a long session with a document the next session picks up from.
- [`design-review`](./skills/design/design-review/SKILL.md): 101 measured checks on a live page for the signs of an AI-made design.

## Thinking: how the agent talks and plans with you

| Skill | What it does |
|---|---|
| [`gqnr`](./skills/thinking/gqnr/SKILL.md) | "Genuine question, not a remark." The agent explains and changes nothing until you say go. |
| [`brainrot`](./skills/thinking/brainrot/SKILL.md) | Explains the last answer again in plain words, and gives you the name for the thing. |
| [`evidence-mode`](./skills/thinking/evidence-mode/SKILL.md) | Marks every claim RAN or READ, and lists what it did not check. |
| [`promptelings`](./skills/thinking/promptelings/SKILL.md) | Turns "I want this outcome" into a goal prompt with a test for done. |
| [`improving-prompts`](./skills/thinking/improving-prompts/SKILL.md) | Takes a prompt or agent brief you already have and makes it better before it runs. |
| [`range-and-refute`](./skills/thinking/range-and-refute/SKILL.md) | For problems with many good answers: makes a wide set of options, then tries to knock each one down. |
| [`session-handoff`](./skills/thinking/session-handoff/SKILL.md) | Writes the handoff document and the prompt that starts the next session. |
| [`handoff-fresh`](./skills/thinking/handoff-fresh/SKILL.md) | Runs the handoff and puts the kick-off prompt on your clipboard. |
| [`stage-for-me`](./skills/thinking/stage-for-me/SKILL.md) | The agent does a whole account or console setup in your browser. You only type passwords and pay. |

## Engineering

| Skill | What it does |
|---|---|
| [`one-shot-debugger`](./skills/engineering/one-shot-debugger/SKILL.md) | Observe, analyze, design, implement, validate. A fix needs a hypothesis that could have been proven wrong. |
| [`no-dark-code`](./skills/engineering/no-dark-code/SKILL.md) | Finds code that runs but that nobody can explain, in ten patterns. |
| [`subtraction-test`](./skills/engineering/subtraction-test/SKILL.md) | Proves code is useless by removing it and measuring what gets worse. |
| [`implement`](./skills/engineering/implement/SKILL.md) | Builds a change with edge-case tests, a security pass and screenshots of the flows that matter. |
| [`orchestrate`](./skills/engineering/orchestrate/SKILL.md) ⚙ | One coordinator, several worker agents, and a reviewer that re-runs every claim. Comes with a schema for the build plan. |
| [`scout`](./skills/engineering/scout/SKILL.md) | Before a build: what the system does today, what must stay, what is unknown. |
| [`yamler`](./skills/engineering/yamler/SKILL.md) | Writes the build plan as a YAML file that passes the schema, then stops for your review. |
| [`build-overnight`](./skills/engineering/build-overnight/SKILL.md) | Starts a planned, multi-phase build that runs while you are away. |
| [`hookem`](./skills/engineering/hookem/SKILL.md) ⚙ | Keeps several Claude Code sessions going across a usage limit, and resumes them when it resets. |
| [`completion-gate`](./skills/engineering/completion-gate/SKILL.md) | The checklist a change passes before the agent may call it done. |
| [`structured-logging`](./skills/engineering/structured-logging/SKILL.md) | One log line at every database write, outside call, file operation and caught error. |
| [`documentation-standard`](./skills/engineering/documentation-standard/SKILL.md) | What a file header, a public function and a "why" comment must say. |
| [`project-claude-md`](./skills/engineering/project-claude-md/SKILL.md) | How to write a repo's own CLAUDE.md, and what belongs in it. |

## Design

| Skill | What it does |
|---|---|
| [`design-craft`](./skills/design/design-craft/SKILL.md) | The order for design work: several painted variants first, you pick, then the build, shown side by side with the painting. |
| [`design-review`](./skills/design/design-review/SKILL.md) ⚙ | Measures a live page on 101 points (radius, contrast, type, spacing, hover and press, loading states). Every point has a broken and a good proof page. |
| [`one-stage`](./skills/design/one-stage/SKILL.md) ⚙ | App screens you never scroll: things open where they are, and a check fails when anything scrolls or is cut off. |
| [`line-check`](./skills/design/line-check/SKILL.md) ⚙ | Readers who see only your headline list the questions it leaves open. A line that needs its context fails. |
| [`spacing-audit`](./skills/design/spacing-audit/SKILL.md) | Finds padding, margin and gap values that are off the 4/8 scale. |
| [`pixel-parity`](./skills/design/pixel-parity/SKILL.md) | Builds a screen from a design and checks it matches, without breaking what already worked. |
| [`agent-ready-site`](./skills/design/agent-ready-site/SKILL.md) ⚙ | Makes a website readable for ChatGPT, Claude and browser agents, and passes Cloudflare's agent-ready scan. |

## Words

| Skill | What it does |
|---|---|
| [`gift-and-ungift`](./skills/words/gift-and-ungift/SKILL.md) | For the moment a reader must decide: let them picture the result as theirs, then hand the choice back. |
| [`voice-direction`](./skills/words/voice-direction/SKILL.md) | Directing an ElevenLabs voice-over: model, settings, writing for speech, picking takes. Put your own voice id in. |

## Agents

Subagents for Claude Code. Each one runs a whole job in its own context and reports back.

| Agent | What it does |
|---|---|
| [`SirDesignsalot`](./agents/SirDesignsalot.md) | The design agent. Runs the design skills in order and hands back clickable prototypes with a check that can fail. |
| [`one-shot-debugger`](./agents/one-shot-debugger.md) | Takes a bug and works the five debugging steps, so your own session stays clean. |
| [`dark-code-auditor`](./agents/dark-code-auditor.md) | Audits a whole repo, or your uncommitted changes, for code nobody can explain. |
| [`build-conductor`](./agents/build-conductor.md) | Drives a YAML build plan phase by phase: implement, review, debug, QA. It writes the status back to the plan. |
| [`build-planner`](./agents/build-planner.md) | Plans a big build in its own context and writes the YAML plan. It never builds. |

## What the ⚙ skills need

- Node 20 or newer.
- `design-review`, `one-stage` and `agent-ready-site` drive a browser with Playwright. Run them from a project that has it, or set `PLAYWRIGHT_FROM=/path/to/package.json`.
- `line-check` calls the `claude` command for its readers.
- `orchestrate` has a plan validator: run `npm install` once in its `plan-schema` folder.
- Their commands point at `~/.claude/skills/<name>/`, which is where the Claude Code install puts them.

## Who is Al?

The skills come straight from our own setup, so they talk about "Al". Al runs 99six. Each skill tells your agent to read "Al" as "the person you are working for".

A few skills name skills from other packs (`verification-before-completion`, `systematic-debugging` and `writing-plans` are in [obra/superpowers](https://github.com/obra/superpowers)). They work without them.

## Make them yours

Each skill is one folder with a `SKILL.md`. Open it, change what doesn't fit how you work, and keep the reasons next to the rules: an agent follows a rule better when it knows why the rule exists.

`npm test` checks that every skill and agent is installable and listed, and runs the menu's tests.

## 99six

We are an independent software studio in the Netherlands. We build and run websites, software and platforms. [Start a project at 99six.dev](https://99six.dev).

MIT license.
