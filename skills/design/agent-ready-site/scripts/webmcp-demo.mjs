// Demo: a site's WebMCP tools, live, without turning on Chrome's test flag.
// A separate test Chromium gets a small stand-in for the browser's modelContext API (it only records what the page
// registers), loads the live site, lists the tools the page offers, runs two of them, and shows the result on screen.
// Usage: node ~/.claude/skills/agent-ready-site/scripts/webmcp-demo.mjs [origin] [out-dir]
import { createRequire } from 'node:module';
// Playwright from any repo that has it: PLAYWRIGHT_FROM=/path/to/repo (default: the folder you run it in).
const require = createRequire((process.env.PLAYWRIGHT_FROM ?? process.cwd()) + "/package.json");
const { chromium } = require('playwright');

const origin = process.argv[2];
if (!origin) { console.error('usage: node webmcp-demo.mjs https://site [out-dir]   (QUERY=word for the search tool)'); process.exit(2); }
const out = process.argv[3] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.addInitScript(() => {
  window.__tools = [];
  Object.defineProperty(navigator, 'modelContext', { value: { registerTool: (t) => (window.__tools.push(t), Promise.resolve()) } });
});
await page.goto(origin + '/', { waitUntil: 'networkidle' });
const names = await page.evaluate(() => window.__tools.map((t) => `${t.name}: ${t.description}`));
const run = async (name, input) => page.evaluate(async ([n, i]) => (await window.__tools.find((t) => t.name === n).execute(i)).content[0].text, [name, input]);
// Any site: run the first tool whose name has "search" with QUERY (default "price"), and the first other tool that
// needs no input. Tool names come from what the page registered, never from a list in this script.
const query = process.env.QUERY ?? 'price';
const tools = await page.evaluate(() => window.__tools.map((t) => ({ name: t.name, req: (t.inputSchema?.required ?? []).length })));
if (!tools.length) { console.log(`NO WEBMCP TOOLS registered on ${origin} (item 9 not built)`); await browser.close(); process.exit(1); }
const searchTool = tools.find((t) => /search/i.test(t.name));
const otherTool = tools.find((t) => t !== searchTool && t.req === 0);
const calls = [];
if (searchTool) calls.push([`${searchTool.name}({query:"${query}"})`, await run(searchTool.name, { query })]);
if (otherTool) calls.push([`${otherTool.name}()`, await run(otherTool.name, {})]);
console.log('TOOLS THE PAGE REGISTERED:\n' + names.join('\n'));
for (const [c, out] of calls) console.log(`\nRAN ${c}:\n` + out.split('\n').slice(0, 6).join('\n'));
await page.evaluate(([n, cs]) => {
  const d = document.createElement('pre');
  d.style.cssText = 'position:fixed;inset:24px;z-index:99999;background:#1b1626;color:#f4effa;font:13px/1.5 ui-monospace,monospace;padding:24px;overflow:auto;white-space:pre-wrap;border-radius:8px';
  d.textContent = `What an AI agent in this browser sees on ${location.host}\n\nTOOLS (${n.length})\n${n.join('\n')}` +
    cs.map(([c, out]) => `\n\nAGENT CALLS ${c}\n${out.split('\n').slice(0, 6).join('\n')}`).join('');
  document.body.append(d);
}, [names, calls]);
await page.screenshot({ path: `${out}/webmcp-live.png` });
await browser.close();
