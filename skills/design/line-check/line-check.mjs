#!/usr/bin/env node
// line-check.mjs: fails a headline, hook or slide line that a stranger cannot understand on its own.
// Why: Al, 18 Dec 2026, on two Umon covers: "You know 6 weeks ahead" (know what?) and "Same work, but each
//      vacancy words it differently" (what is same work?): "it's unclear, can we build a check for these sentences?"
// How: every line is read cold by READERS separate model calls that see only the lines (no picture, no post, no brand
//      context). Each reader lists the questions they MUST ask before they know what the line claims. A line fails
//      when at least MIN_ASK readers had to ask. Regex hints are printed next to it; they point at the likely word
//      but never decide (a pointer word is fine when its noun is in the same line).
// Input: a text file, one line each. "[label] text" gives it a name. A question may carry its answer on the next
//        line, starting with "> "; the two are then judged together (Al approved "WTF is an ATS?" + its answer).
// Length: Al, 18 Dec 2026, on the first clear-but-long rewrites: "slab of text, no one reads". With --max-words N a line
//         longer than N words fails too (covers: 9). Clear AND short; the picture may carry context via the "> " row.
// Run:  node line-check.mjs lines.txt [--known "Umon,99six"] [--max-words 9] [--json out.json]     exit 1 = a line fails
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const READERS = 3;   // separate cold reads per run
const MIN_ASK = 2;   // a line fails when this many readers had to ask something
const MODEL = "opus"; // copy is judged by at least Opus (Al, 9 Dec 2026)

// Likely culprits, shown as hints only.
const HINTS = [
  ["points at something", /\b(it|its|this|that|these|those|they|them|one|ones|here|there|then|such)\b/i],
  ["compares with nothing", /\b(same|different|differently|other|another|else|more|less|better|worse|faster|slower|earlier|later|first|last|next|again|still|also)\b/i],
  ["verb without its object", /\b(know|knows|knew|see|sees|check|checks|find|finds|get|gets|need|needs|want|wants)\b(?=\s*([,.!?]|$|\s(ahead|early|late|first|now|before|after|inside|already)\b))/i],
  ["unexplained short form", /\b[A-Z]{2,5}\b/],
];

export function parse(text) {
  const out = [];
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    if (l.startsWith("> ") && out.length) { out.at(-1).answer = l.slice(2).trim(); continue; }
    const m = l.match(/^\[([^\]]+)\]\s*(.+)$/);
    out.push({ label: m ? m[1] : String(out.length + 1), text: m ? m[2] : l });
  }
  return out;
}

function readOnce(lines, known) {
  const list = lines.map((l, i) => `${i + 1}. ${l.text}${l.answer ? "  (the same slide then says: " + l.answer + ")" : ""}`).join("\n");
  const prompt = `You are scrolling on your phone. You have never heard of the company behind these lines and you see no picture, only the words. Each numbered line below comes from a DIFFERENT post, so read each one as if it were the only thing on your screen.

For each line: first say in your own plain words what it claims. Then list the questions you MUST have answered before you can say what it claims. Only these count:
- an action with nothing it acts on ("you know" - know what?)
- a word that points at or compares with something that is not in the line ("same work" - same as what? "the last one" - the last what? "it" - what?)
- a thing or person the line is about that is never named ("the search" - which search? "same work" - whose work?)
- a short form or term a normal adult would not know, unless the line explains it
Test every word like same, other, more, last, first, it, this, that, one: is the thing it points at or compares with written IN the line? If you would have to guess, that is a question.
Do NOT ask for proof, numbers, how it works, why, or what comes next. A line may leave you curious, as long as what it says is complete.${known ? `\nThese are product names, do not ask what they are: ${known}.` : ""}

Lines:
${list}

Answer with JSON only: [{"n":1,"says":"...","questions":["..."]}] with an empty questions list when the line is complete.`;
  const r = spawnSync("claude", ["-p", "--model", MODEL, "--system-prompt", "You are a careful, literal reader. You answer with JSON only.",
    "--setting-sources", "", "--strict-mcp-config", "--tools", "", "--output-format", "json"], { input: prompt, encoding: "utf8", timeout: 180000 });
  if (r.status !== 0) throw new Error(`reader failed: ${(r.stderr || r.stdout || "").slice(0, 300)}`);
  const res = JSON.parse(r.stdout).result;
  return JSON.parse(res.slice(res.indexOf("["), res.lastIndexOf("]") + 1));
}

export function check(lines, known = "") {
  const reads = Array.from({ length: READERS }, () => readOnce(lines, known));
  return lines.map((l, i) => {
    const mine = reads.map((r) => r.find((x) => x.n === i + 1)).filter(Boolean);
    const asked = mine.filter((x) => x.questions?.length);
    return { ...l, pass: asked.length < MIN_ASK, askedBy: asked.length, readers: mine.length,
      questions: [...new Set(asked.flatMap((x) => x.questions))], says: mine[0]?.says ?? "",
      hints: HINTS.filter(([, re]) => re.test(l.text)).map(([name, re]) => `${name}: "${l.text.match(re)[0]}"`) };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) { console.error("usage: node line-check.mjs lines.txt [--known \"Umon,99six\"] [--json out.json]"); process.exit(2); }
  const arg = (k) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : "");
  const results = check(parse(readFileSync(file, "utf8")), arg("--known"));
  const max = Number(arg("--max-words")) || 0;
  for (const r of results) { const n = r.text.trim().split(/\s+/).length; if (max && n > max) { r.pass = false; r.questions.push(`too long: ${n} words, at most ${max}`); } }
  for (const r of results) {
    console.log(`${r.pass ? "PASS" : "FAIL"}  [${r.label}] ${r.text}`);
    if (!r.pass) { for (const q of r.questions) console.log(`        ? ${q}`); for (const h of r.hints) console.log(`        hint  ${h}`); }
  }
  if (arg("--json")) writeFileSync(arg("--json"), JSON.stringify(results, null, 1));
  const fails = results.filter((r) => !r.pass).length;
  console.log(`[line-check] event=done lines=${results.length} fails=${fails} readers=${READERS} min_ask=${MIN_ASK}`);
  process.exit(fails ? 1 : 0);
}
