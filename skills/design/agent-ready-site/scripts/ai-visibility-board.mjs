// The AI search visibility board (Al, 10 Dec 2026): all 100 questions, each "unasked" until its search has run
// and come back, then "asked" with what came back. Reads the live log the search agents append to after every
// single search (visibility-log.jsonl in AI_TEST_DIR), never their reports, so nothing shows as asked early.
//   AI_TEST_DIR=<site>/ai-test node ai-visibility-board.mjs   prints the board, writes visibility-board.md
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The folder that holds visibility-queries.txt and visibility-log.jsonl (default: the current folder).
const dir = new URL(`file://${resolve(process.env.AI_TEST_DIR ?? '.')}/`);
const queries = readFileSync(new URL('visibility-queries.txt', dir), 'utf8').trim().split('\n').map((l) => {
  const m = /^(\d+)\. (.+)$/.exec(l.trim());
  return { n: +m[1], q: m[2] };
});
const done = new Map();
for (const line of readFileSync(new URL('visibility-log.jsonl', dir), 'utf8').split('\n')) {
  if (!line.trim()) continue;
  try {
    const r = JSON.parse(line);
    done.set(+r.n, r);
  } catch {
    console.warn(`board: skipped a broken log line: ${line.slice(0, 80)}`);
  }
}
// Any site: a log line says whether our site was found in "found" (preferred) or in a field named after the brand
// (BRAND=umon → "umon"; Homevloot's 10 Dec log used "homevloot": read it with BRAND=homevloot).
const brandKey = process.env.BRAND;
const isFound = (r) => Boolean(r.found ?? (brandKey ? r[brandKey] : undefined));
const found = [...done.values()].filter(isFound).length;
const rows = queries.map(({ n, q }) => {
  const r = done.get(n);
  if (!r) return `| ${n} | ${q} | unasked | | |`;
  const hit = isFound(r) ? `**YES** #${r.position} ${r.page ?? ''}` : 'no';
  return `| ${n} | ${q} | asked | ${hit} | ${(r.top3 ?? []).join(', ')} |`;
});
const md = [
  `# AI search visibility board`,
  '',
  `Asked ${done.size} / ${queries.length} · our site found in ${found} of ${done.size} asked`,
  '',
  '| # | question (no brand name) | status | our site | top 3 domains |',
  '|---|---|---|---|---|',
  ...rows,
  '',
].join('\n');
writeFileSync(new URL('visibility-board.md', dir), md);
console.log(md.split('\n').slice(0, 3).join('\n'));
