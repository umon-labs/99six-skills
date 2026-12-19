# What survived checking

Checked 2026-09-25 against the installed Claude Code and the official docs. The video in
[opus-tips.md](opus-tips.md) is right about the shape of three things and wrong about the
detail of all three. Where they disagree, this file wins.

Anchors RAN in the main session: `claude --version` → **2.1.282 (Claude Code)**;
`claude --help` → `--effort <level>` accepts **low, medium, high, xhigh, max**. The doc
readings below were done by a delegated agent, which named its paths; treat them as READ,
not as something anyone executed.

## 1 · AGENTS.md — real, and more configurable than the video said

The video: "if there is no CLAUDE.md, it reads AGENTS.md instead."

Actually: it is a setting, `/config` → Project instructions, stored at
`pluginConfigs["agents-md@builtin"].options.instructionFiles`, needing **v2.1.277+**.

| Value | Behaviour |
|---|---|
| `claude-md-or-agents-md` (default) | AGENTS.md only when no CLAUDE.md or CLAUDE.local.md exists here or in any parent |
| `claude-md-and-agents-md` | Both, merged, CLAUDE.md first |
| `claude-md` | AGENTS.md ignored |
| `managed-only` | AGENTS.md ignored |

Read: `code.claude.com/docs/en/memory.md`. Off entirely below v2.1.277, with the
`agents-md` plugin disabled, or, below v2.1.281, on Bedrock and telemetry-disabled
sessions. The merged mode is the one the video never mentions and the one worth having
when a repo must serve several agent tools at once.

Worth knowing for the admin pack: its `CLAUDE.md` is literally the single line
`@AGENTS.md`, an explicit import, so that file loads through the import no matter how the
setting is set.

## 2 · "Start at medium" — wrong as a general rule

The video: medium is the recommended default.

Actually: the documented default is **per model**, not one number.

| Model | Documented default effort |
|---|---|
| Opus 5.5 | medium |
| Opus 4.7 | xhigh |
| every other supported model | high |

Read: `code.claude.com/docs/en/model-config.md`. So "start at medium" is the Opus 5.5
default restated, not advice that travels. Telling Al to set medium while he is on
Fable 5.1, Opus 5 or Sonnet 5 would be **lowering** effort from that model's default of
high, which is the opposite of what the tip intends. Set effort with `/effort`, the
`--effort` flag, `effortLevel` in settings, or `CLAUDE_CODE_EFFORT_LEVEL`. Note also that
`ultracode` is a separate Claude Code setting and not an effort level, whatever the video
implies.

## 3 · Effort changes and the prompt cache — wrong as stated, and gated

The video: changing effort mid-conversation used to wipe the cache, and that is now fixed,
in beta.

Actually, per `code.claude.com/docs/en/prompt-caching.md`: on **most** models an effort
change mid-session still invalidates the whole cache, and Claude Code asks for
confirmation first while the cache is still warm. Keeping the cache is the **exception**,
and it needs all of: the model being Opus 5.5 or Fable 5.1, an API key or Claude
subscription, and not being on Bedrock, Vertex, a Claude apps gateway or a HIPAA org
config.

So this is not a general fix and must never be sold to Al as free. On a model outside that
list, switching effort mid-thread still costs a full re-read.

## Still unchecked

Everything else in the catalogue: the banked usage resets, the reasoning-extraction
refusal, the re-opening of settled answers, the early stop on long runs, time budgets,
the two words "time matters", the design defaults, and the crop-and-zoom advice. None of
them were tested here. They are reasonable prompt hygiene either way, which is why the
skill uses them, but no one should quote them as Anthropic's documented position.
