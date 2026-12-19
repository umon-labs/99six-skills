// Grades the AI test (QUESTIONS env, default ./questions.json): which answers an AI gave from the live site
// contain the facts a right answer needs, and which say something they must not. Prints the score per category
// and every miss with what was missing. Al, 10 Dec 2026.
//   QUESTIONS=<site>/ai-test/questions.json node ai-test-grade.mjs <answers.json> [more answers.json ...]    (each: { "<id>": "<answer>" })
import { readFileSync } from 'node:fs';

const { questions } = JSON.parse(readFileSync(process.env.QUESTIONS ?? 'questions.json', 'utf8'));
const answers = Object.assign({}, ...process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8'))));

/** Lower case, one kind of space, no space after the euro sign, so "€ 149", "€149" and "€ 149" are one. */
const norm = (s) => String(s).toLowerCase().replace(/[  ]/g, ' ').replace(/€\s+/g, '€').replace(/\s+/g, ' ');
/** A short word ("ja", "no", "5") must stand alone, or "no" would match "nog" and "5" would match "15". */
const has = (text, alt) => {
  const a = norm(alt);
  if (a.length > 3) return text.includes(a);
  return new RegExp(`(^|[^\\p{L}\\p{N}])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(text);
};

const byCat = {};
const misses = [];
for (const q of questions) {
  const raw = answers[q.id];
  const text = norm(raw ?? '');
  const missing = raw === undefined ? ['(no answer)'] : q.must.filter((group) => !group.some((alt) => has(text, alt))).map((g) => g.join(' | '));
  const wrong = (q.mustNot ?? []).filter((bad) => has(text, bad));
  const pass = missing.length === 0 && wrong.length === 0;
  (byCat[q.cat] ??= { pass: 0, total: 0 }).total++;
  if (pass) byCat[q.cat].pass++;
  else misses.push({ id: q.id, q: q.q, missing, wrong, answer: raw ?? '' });
}

const total = Object.values(byCat).reduce((s, c) => ({ pass: s.pass + c.pass, total: s.total + c.total }), { pass: 0, total: 0 });
console.log(`AI test: ${total.pass} / ${total.total} right`);
for (const [cat, c] of Object.entries(byCat)) console.log(`  ${cat.padEnd(8)} ${c.pass} / ${c.total}`);
console.log('\nMisses:');
for (const m of misses) console.log(`#${m.id} ${m.q}\n   missing: ${m.missing.join('; ') || '-'}${m.wrong.length ? `   said: ${m.wrong.join('; ')}` : ''}\n   answer: ${m.answer.replace(/\s+/g, ' ').slice(0, 300)}`);
