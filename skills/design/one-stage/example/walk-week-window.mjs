// Check for week-window.html: walks every move and fails when anything scrolls or is cut off.
// Run: node ~/.claude/skills/one-stage/example/walk-week-window.mjs   (add --break to see it fail on a broken page)
// @build yaml/day-reshape.yaml · P5.T2 · 2026-12-15
// @why Al's rule "scrolling is not the way" needs a check that can fail; the page's own __check() is the measure.
// Playwright comes from the project you run this in, or from PLAYWRIGHT_FROM=<a package.json that has playwright>.
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || `${process.cwd()}/package.json`)('playwright');
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const broken = process.argv.includes('--break');
let body = readFileSync(path.join(here, 'week-window.html'), 'utf8');
// --break: a round-up card too small for its words, so "cut off" must show up
if (broken) body = body.replace('.deck{position:absolute;', '.deck{max-height:40px;position:absolute;');
// the published page gets a doctype around it; do the same here so the layout is the same
const dir = mkdtempSync(path.join(tmpdir(), 'moves-'));
const file = path.join(dir, 'index.html');
writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${body}</body></html>`);

const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
const errors = [];
for (const vp of [{ width: 1180, height: 720 }, { width: 400, height: 760 }]) {
  const page = await browser.newPage({ viewport: vp });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + file);
  const wait = ms => page.waitForTimeout(ms);
  const step = async (name, shot) => {
    await wait(750);
    const r = await page.evaluate(() => window.__check());
    const ok = r.scrolls.length === 0 && r.cut.length === 0;
    results.push(ok);
    console.log(`${ok ? 'PASS' : 'FAIL'} ${vp.width}px ${name}${ok ? '' : ' ' + JSON.stringify(r)}`);
    if (shot && vp.width > 600) await page.screenshot({ path: path.join(here, `moves-${shot}.png`) });
  };
  await step('week', 'week');
  await page.locator('.week.now .day.today .dh').click();
  await step('day opened', 'day');
  if (vp.width > 600) {
    await page.locator('.week.now .day.today .blk', { hasText: 'Homepage layout' }).click();
    await page.locator('.dtl [data-q="gen"]').click();
    await page.locator('.dtl [data-q="card"][data-v="pro"]').click();
    await step('a to-do selected, its details on the right', 'detail');
    const st = await page.locator('.dtl .ck').count(), tt = await page.locator('#dt-title').inputValue();
    const okD = st === 3 && tt === 'Homepage layout';
    results.push(okD); console.log(`${okD ? 'PASS' : 'FAIL'} details show the pressed to-do with 3 steps (${tt}, ${st})`);
    const a = await page.locator('.week.now .day.today .blk').nth(4).boundingBox(), b = await page.locator('.week.now .day.today .blk').nth(0).boundingBox();
    await page.mouse.move(a.x + 40, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + 50, a.y, { steps: 4 }); await page.mouse.move(b.x + 50, b.y + b.height / 2, { steps: 12 }); await page.mouse.up(); await wait(300);
    const first = await page.locator('.week.now .day.today .blk .tt').first().textContent();
    results.push(first === 'Client call at 2'); console.log(`${first === 'Client call at 2' ? 'PASS' : 'FAIL'} dragging the last to-do to the top sorts it first (${first})`);
  }
  await page.locator('.week.now .day.today .ru').click();
  await step('round-up card', 'roundup');
  await page.keyboard.press('2'); await page.keyboard.press('1'); await page.keyboard.press('3');
  await step('three answers');
  const moved = await page.locator('.week.now .day[data-d="2"] .blk').count();
  results.push(moved === 3); console.log(`${moved === 3 ? 'PASS' : 'FAIL'} ${vp.width}px key 2 moved a to-do to Wednesday (${moved} blocks there)`);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.locator('[data-z="month"]').click();
  await step('month', 'month');
  await page.locator('.week[data-w="3"]').click();
  await step('week before, from the month');
  await page.keyboard.press('ArrowRight');
  await page.locator('[data-sheet="cards"]').click();
  await step('cards');
  await page.locator('#cardTiles .tile').nth(1).click();
  await step('one card opened', 'card');
  await page.keyboard.press('Escape');
  await page.locator('[data-sheet="export"]').click();
  await step('export', 'export');
  await page.keyboard.press('Escape');
  await page.locator('[data-sheet="settings"]').click();
  await step('settings');
  await page.locator('#setTiles .tile').nth(1).click();
  await step('one settings group opened', 'settings');
  await page.keyboard.press('Escape');
  await page.locator('[data-sheet="guide"]').click();
  await page.keyboard.press('ArrowRight');
  await step('how it works, step 2', 'guide');
  await page.keyboard.press('Escape');
  await page.locator('#bookBtn').click();
  await step('book lane');
  if (vp.width > 600) {
    await page.locator('.week.now .day[data-d="0"] .bk').click();
    await step('one day to book', 'book');
    await page.keyboard.press('Escape');
    await page.locator('#add-4-3').fill('Write the release note 1h');
    await page.locator('#add-4-3').press('Enter');
    const n = await page.locator('.week.now .day[data-d="3"] .blk').count();
    results.push(n === 2); console.log(`${n === 2 ? 'PASS' : 'FAIL'} typed to-do lands in Thursday (${n} blocks there)`);
  }
  await page.close();
}
await browser.close();
if (errors.length) console.log('PAGE ERRORS', errors);
const fails = results.filter(r => !r).length + errors.length;
console.log(fails ? `${fails} FAILED of ${results.length}` : `All ${results.length} checks passed.`);
process.exit(fails ? 1 : 0);
