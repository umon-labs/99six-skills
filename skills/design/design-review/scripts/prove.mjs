#!/usr/bin/env node
/**
 * prove.mjs: proves every design-check point catches what it claims.
 *
 * Serves ../proofs/ on a free local port and runs design-check's check() on each page, for that page's point only:
 *   proofs/<id>-bad.html  must FAIL <id>  (the rule is broken on purpose)
 *   proofs/<id>-good.html must PASS <id>  (the same thing done right)
 *   proofs/<id>-bad-2.html, <id>-good-2.html ... further pages for a point with more than one way to break or keep it
 * A page holding the comment <!-- phone --> runs at phone size. Exits 1 when any page gets the wrong verdict.
 *
 * Usage: PLAYWRIGHT_FROM=~/git/99six/tools/capture/package.json node prove.mjs [DR7 DR26 ...]
 * Adding a point: write both pages first, see the bad one FAIL, then build the test until the good one PASSes.
 */
import http from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, chromium, NAMES } from './design-check.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'proofs');
const pick = process.argv.slice(2);
const pages = readdirSync(dir).filter(f => /^DR\d+-(bad|good)(-\d+)?\.html$/.test(f)).map(f => { const [id, kind, n] = f.replace('.html', '').split('-'); return { f, id, kind, tag: n ? `${kind}-${n}` : kind }; })
  .filter(p => !pick.length || pick.includes(p.id)).sort((a, b) => parseInt(a.id.slice(2)) - parseInt(b.id.slice(2)) || a.kind.localeCompare(b.kind));

const server = http.createServer((req, res) => { try { const body = readFileSync(join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '').replace(/\.\./g, '')));
  res.writeHead(200, { 'content-type': /\.html$/.test(req.url) ? 'text/html' : /\.svg$/.test(req.url) ? 'image/svg+xml' : /\.png$/.test(req.url) ? 'image/png' : 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const wrong = []; let i = 0;
// Four pages at a time: each check() gets its own browser context, so they don't see each other.
const run = async () => { while (i < pages.length) { const p = pages[i++];
  const phone = readFileSync(join(dir, p.f), 'utf8').includes('<!-- phone -->');
  const want = p.kind === 'bad' ? 'FAIL' : 'PASS';
  let got, found = [];
  try { const r = (await check(browser, base + p.f, { phone, only: [p.id] }))[p.id]; got = r?.verdict || 'none'; found = r?.found || []; } catch (e) { got = 'ERROR'; found = [e.message.split('\n')[0]]; }
  p.line = `${got === want ? 'ok  ' : 'WRONG'} ${p.id.padEnd(4)} ${p.tag.padEnd(6)} ${got.padEnd(4)} (want ${want})${found[0] ? '  ' + found[0].slice(0, 90) : ''}`;
  if (got !== want) wrong.push(`${p.id} ${p.tag}`); } };
try { await Promise.all([run(), run(), run(), run()]); } finally { await browser.close(); server.close(); }
for (const p of pages) console.log(p.line);
const proved = new Set(pages.map(p => p.id)), missing = Object.keys(NAMES).filter(id => !proved.has(id));
console.log(`\n${wrong.length ? 'WRONG' : 'OK'}: ${pages.length - wrong.length} of ${pages.length} proof pages give the expected verdict across ${proved.size} points${wrong.length ? ' (' + wrong.join(', ') + ')' : ''}.`);
if (!pick.length) console.log(`No proof pages yet: ${missing.join(', ') || 'none'}.`);
process.exitCode = wrong.length ? 1 : 0;
