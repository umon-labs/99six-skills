// prove.mjs: shows line-check can fail. Known-unclear lines must FAIL and known-clear lines must PASS.
// The unclear ones are Al's own examples (18 Dec 2026); the clear ones are lines he approved.
// Run: node prove.mjs    exit 1 = the check no longer tells them apart
import { check } from "./line-check.mjs";
const BAD = ["You know 6 weeks ahead, but the search starts in the last one.", "Same work, but each vacancy words it differently.",
  "It finds the people who searched that phrase.", "Launch day is when it happens."];
const GOOD = ["An ATS is the software that reads your CV before a person does.", "You need a different CV for every vacancy you apply to.",
  "On launch day, we make sure Google can find your new site.", "Lots of web shops get slow right when they get busy."];
const res = check([...BAD, ...GOOD].map((text, i) => ({ label: i < BAD.length ? "bad" : "good", text })));
let wrong = 0;
for (const r of res) { const ok = r.pass === (r.label === "good"); if (!ok) wrong++; console.log(`${ok ? "ok   " : "WRONG"} ${r.label} -> ${r.pass ? "PASS" : "FAIL"} (${r.askedBy}/${r.readers} asked)  ${r.text}`); }
console.log(`[line-check-prove] event=done wrong=${wrong}`); process.exit(wrong ? 1 : 0);
