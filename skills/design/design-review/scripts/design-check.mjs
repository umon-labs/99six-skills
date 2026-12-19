#!/usr/bin/env node
/**
 * design-check.mjs: measures the design-review points a script can measure, on a live page.
 *
 * Spec: ~/.claude/skills/design-review/SKILL.md, table "The points". Each point has an id (DR1, DR2…), a test
 * that runs in the page, and a verdict: PASS, FAIL (with the elements that broke it) or LOOK (a script can only
 * point; a person judges). Exits 1 when any point FAILs, so it can gate a merge.
 *
 * Usage:
 *   PLAYWRIGHT_FROM=<a package.json that has playwright> node design-check.mjs <url> [--phone] [--json] [--only DR7,DR26]
 *   --phone  checks at 402 x 874 (an iPhone) instead of 1440 x 900.
 *   --json   prints the full result as JSON (for a report or another script).
 *   --only   prints just these points and skips the slow interaction tests for the others.
 * Example: PLAYWRIGHT_FROM=~/git/99six/tools/capture/package.json node design-check.mjs http://127.0.0.1:8890/site/ --phone
 * Also a module: prove.mjs imports check() and runs it on proofs/<id>-bad.html and <id>-good.html.
 *
 * Where the tests live: PAGE (static, one look at the loaded page), ANIM (the animation log after one scroll
 * through), and check() (hover, press, tap, typing, slowed network). Each returns { verdict, found: [strings] }
 * and says in a comment what it cannot see. Every point needs a failing and a passing proof page.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url);
export const { chromium } = require('playwright');


// Runs inside the page. Shared helpers come first, then one function per point.
const PAGE = () => {
  const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 4 && r.height > 4 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const label = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const px = v => parseFloat(v) || 0;
  // Any CSS colour string -> [r,g,b,a] 0..1, or null when it isn't a colour. rgb()/rgba() is read from the text.
  // Anything else is painted on a 1px canvas and read back: Chrome reports oklch(), color() and color-mix() results
  // in their own notation, and reading those digits as rgb gave near-black for every colour (18 Nov, DR77/DR80).
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), painted = new Map(), UNSET = '#010203';
  const rgba = c => { if (/^rgba?\(/.test(c)) { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b, a = 1] = m.map(Number); return [r / 255, g / 255, b / 255, +a]; }
    if (!painted.has(c)) { let v = null; paint.fillStyle = UNSET; paint.fillStyle = c;   // a string that isn't a colour leaves fillStyle as it was
      if (paint.fillStyle !== UNSET) { paint.clearRect(0, 0, 1, 1); paint.fillRect(0, 0, 1, 1); const d = paint.getImageData(0, 0, 1, 1).data; v = [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255]; }
      painted.set(c, v); }
    return painted.get(c); };
  // sRGB -> OKLCH (Björn Ottosson's OKLab), enough to compare lightness and chroma.
  const oklch = ([r, g, b]) => {
    const lin = u => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4);
    const [R, G, B] = [lin(r), lin(g), lin(b)];
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return { L, C: Math.hypot(a, bb), H: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360 };
  };
  const all = [...document.querySelectorAll('body *')].filter(visible);
  const cssText = [...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules].map(r => r.cssText); } catch { return []; } }).join('\n')
    + [...document.querySelectorAll('[style]')].map(e => e.getAttribute('style')).join('\n');
  const out = {};

  // DR1 concentric radius: a rounded box inside a rounded box should have radius = outer radius - the gap between them.
  // Cannot see: radii set on a pseudo-element.
  {
    const found = [];
    for (const el of all) {
      const box = el.getBoundingClientRect();
      const R = Math.min(px(getComputedStyle(el).borderTopLeftRadius), box.height / 2, box.width / 2); if (R < 8) continue;
      for (const kid of el.children) {
        if (!visible(kid)) continue;
        const k = kid.getBoundingClientRect();
        // The radius you see: a 999px pill is only as round as half its height.
        const r = Math.min(px(getComputedStyle(kid).borderTopLeftRadius), k.height / 2, k.width / 2); if (r < 4) continue;
        const dx = k.left - box.left, dy = k.top - box.top, gap = Math.min(dx, dy);
        // Only a box tucked into the outer top-left corner, the same distance from both edges, shares its curve.
        if (gap < 0 || gap > R || Math.abs(dx - dy) > 3) continue;
        const want = Math.max(0, R - gap);
        if (Math.abs(r - want) > Math.max(4, want * 0.35)) found.push(`${label(kid)} radius ${Math.round(r)}px in ${label(el)} ${Math.round(R)}px, gap ${Math.round(gap)}px (want ~${Math.round(want)}px)`);
      }
    }
    out.DR1 = { verdict: found.length ? 'FAIL' : 'PASS', found };
  }

  // DR2 alpha borders: a border on a coloured or photo background reads right only when it lets the background
  // through. Flags opaque, colourless (grey) borders. Accent-coloured borders are a choice and pass.
  {
    const found = [];
    for (const el of all) {
      const s = getComputedStyle(el); if (px(s.borderTopWidth) < 1 || s.borderTopStyle === 'none') continue;
      const c = rgba(s.borderTopColor); if (!c || c[3] < 1) continue;
      if (oklch(c).C < 0.03) found.push(`${label(el)} border ${s.borderTopColor}`);
    }
    out.DR2 = { verdict: found.length ? 'FAIL' : 'PASS', found: [...new Set(found)] };
  }

  // DR3 OKLCH palettes: options that sit side by side as equals (pills, tabs, chips in one row) should be equally
  // bright, or one shouts. Groups siblings with the same tag and class and a coloured fill; flags a lightness spread
  // over 0.15 in OKLCH.
  {
    const found = [], seen = new Set();
    for (const el of all) {
      const p = el.parentElement; if (!p || seen.has(p)) continue; seen.add(p);
      const fills = [...p.children].filter(visible).map(k => { const t = k.matches('label') && k.lastElementChild ? k.lastElementChild : k; const c = rgba(getComputedStyle(t).backgroundColor); return c && c[3] > 0.5 ? oklch(c) : null; }).filter(Boolean).filter(o => o.C > 0.05);
      if (fills.length < 3) continue;
      const Ls = fills.map(o => o.L), spread = Math.max(...Ls) - Math.min(...Ls);
      if (spread > 0.15) found.push(`${label(p)}: ${fills.length} coloured fills, OKLCH lightness ${Math.min(...Ls).toFixed(2)}–${Math.max(...Ls).toFixed(2)}`);
    }
    out.DR3 = { verdict: found.length ? 'FAIL' : 'PASS', found };
  }

  // DR4 OKLCH gradients: a gradient between two far-apart hues mixed in sRGB goes grey in the middle. Flags
  // gradients with two coloured stops more than 60 degrees apart and no "in oklch".
  {
    const found = [];
    for (const el of all) {
      const g = getComputedStyle(el).backgroundImage; if (!g.includes('gradient') || /in oklch|in oklab/.test(g)) continue;
      const stops = (g.match(/rgba?\([^)]+\)/g) || []).map(rgba).filter(c => c && c[3] > 0.3).map(oklch).filter(o => o.C > 0.05);
      for (let i = 1; i < stops.length; i++) { const d = Math.abs(stops[i].H - stops[i - 1].H); if (Math.min(d, 360 - d) > 60) { found.push(`${label(el)} hue jump ${Math.round(Math.min(d, 360 - d))}°`); break; } }
    }
    out.DR4 = { verdict: found.length ? 'FAIL' : 'PASS', found };
  }

  // DR5 matched icon weight: line icons of one size should share one stroke width, scaled to their size.
  // A stroke with vector-effect: non-scaling-stroke is drawn at its own width whatever the box is stretched to,
  // so it is not scaled here (4 Dec 2026: three truss drawings, all 2px on screen, were read as 1.6, 2.5, 2.6).
  {
    const ws = [];
    for (const svg of document.querySelectorAll('svg')) {
      if (!visible(svg)) continue;
      const path = svg.querySelector('[stroke-width],path,line,polyline,circle'); if (!path) continue;
      const s = getComputedStyle(path); if (s.stroke === 'none' || !px(s.strokeWidth)) continue;
      const vb = svg.viewBox?.baseVal?.width || 24, size = svg.getBoundingClientRect().width || vb;
      const scale = s.vectorEffect === 'non-scaling-stroke' ? 1 : size / vb;
      ws.push({ el: label(svg), w: Math.round(px(s.strokeWidth) * scale * 10) / 10 });
    }
    const kinds = [...new Set(ws.map(x => x.w))];
    out.DR5 = { verdict: kinds.length > 2 ? 'FAIL' : 'PASS', found: kinds.length > 2 ? [`${ws.length} line icons, ${kinds.length} drawn stroke widths: ${kinds.sort((a, b) => a - b).join(', ')} px`] : [] };
  }

  // DR6 masked edges: a row that scrolls sideways should fade at its cut edge (mask-image), not stop hard.
  {
    const found = [];
    for (const el of all) {
      const s = getComputedStyle(el);
      if (!/(auto|scroll)/.test(s.overflowX) || el.scrollWidth <= el.clientWidth + 8) continue;
      const masked = [el, el.parentElement].some(e => e && /gradient/.test(getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage || ''));
      if (!masked) found.push(`${label(el)} scrolls sideways with a hard edge`);
    }
    out.DR6 = { verdict: found.length ? 'FAIL' : 'PASS', found };
  }

  // DR8 dark-mode depth: on a dark page a card is lifted by a lighter surface, not a shadow (dark shadows vanish).
  // Flags cards (radius and padding) on a dark parent whose fill is not lighter than what is behind it.
  {
    const found = [];
    const bgOf = e => { for (let x = e; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c && c[3] > 0.5) return c; } return [1, 1, 1, 1]; };
    for (const el of all) {
      const s = getComputedStyle(el); if (px(s.borderTopLeftRadius) < 12 || px(s.paddingTop) < 12) continue;
      const own = rgba(s.backgroundColor); if (!own || own[3] < 0.5) continue;
      const behind = bgOf(el.parentElement); const Lb = oklch(behind).L; if (Lb > 0.4) continue;   // light page: not this point
      if (oklch(own).L <= Lb + 0.02 && s.boxShadow !== 'none') found.push(`${label(el)} sits on a dark ground with a shadow but no lighter fill`);
    }
    out.DR8 = { verdict: found.length ? 'FAIL' : 'PASS', found };
  }

  // DR9 dynamic viewport: full-height blocks in 100vh get cut by a phone browser's bars; use 100svh/100dvh.
  {
    const hits = (cssText.match(/[^{};]*\b100vh\b/g) || []).map(t => t.trim().slice(-80));
    out.DR9 = { verdict: hits.length ? 'FAIL' : 'PASS', found: hits.slice(0, 8) };
  }

  // ---------- typography (Al, 17 Nov: "10 niche typography hacks" + "fonts if you want it to look AI-generated") ----------
  const textEls = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1));
  // DR11 AI-default fonts: the faces that read as AI-made (Geist, Space Grotesk, Bricolage Grotesque, Instrument Sans,
  // JetBrains Mono, Space Mono, and since "20 signs your design is AI slop", 18 Nov, Instrument Serif). Checks the
  // face each text element actually asks for first.
  {
    const AI = /\b(geist|space grotesk|bricolage grotesque|instrument sans|instrument serif|jetbrains mono|space mono)\b/i;
    const hits = new Set(); for (const e of textEls) { const f = getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim(); if (AI.test(f)) hits.add(f); }
    out.DR11 = { verdict: hits.size ? 'FAIL' : 'PASS', found: [...hits].map(f => f + ' is an AI-default face') };
  }
  // DR12 curly quotes: straight ' and " in running text look typed by a machine. Skips code, inputs and scripts.
  {
    const found = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) { const p = n.parentElement; if (!p || p.closest('code,pre,script,style,textarea') || !visible(p)) continue;
      if (/["']/.test(n.textContent)) found.push(`${label(p)}: "${n.textContent.trim().slice(0, 50)}"`); }
    out.DR12 = { verdict: found.length ? 'FAIL' : 'PASS', found };
  }
  // DR13 underline offset: an underline glued to the letters cuts through descenders; set text-underline-offset.
  {
    const found = all.filter(e => getComputedStyle(e).textDecorationLine.includes('underline') && getComputedStyle(e).textUnderlineOffset === 'auto').map(label);
    out.DR13 = { verdict: found.length ? 'FAIL' : 'PASS', found: [...new Set(found)] };
  }
  // DR14 fluid type: headings should scale with the screen (clamp() or viewport units), not jump at breakpoints.
  {
    // A size can also be fluid through a token: font-size: var(--fs-x) where --fs-x holds the clamp() (4 Dec 2026:
    // a site whose every size came from tokens read as "no fluid type"). Only tokens that a font-size reads count.
    const FLUID = /clamp\(|\d+(\.\d+)?(vw|vi|cqi)\b/i;
    const fluidTokens = new Set([...cssText.matchAll(/(--[\w-]+)\s*:([^;}]*)/g)].filter(m => FLUID.test(m[2])).map(m => m[1]));
    const fluid = /font(-size)?\s*:[^;]*(clamp\(|\d+(\.\d+)?(vw|vi|cqi))/i.test(cssText)
      || [...cssText.matchAll(/font(?:-size)?\s*:([^;}]*)/gi)].some(m => [...m[1].matchAll(/var\(\s*(--[\w-]+)/g)].some(v => fluidTokens.has(v[1])));
    out.DR14 = { verdict: fluid ? 'PASS' : 'FAIL', found: fluid ? [] : ['no font-size uses clamp() or vw anywhere'] };
  }
  // DR15 auto hyphenation: narrow paragraphs (under 340px) ragged with long words read better with hyphens:auto.
  {
    const found = all.filter(e => e.matches('p') && e.getBoundingClientRect().width < 340 && e.textContent.length > 80 && getComputedStyle(e).hyphens !== 'auto').map(label);
    out.DR15 = { verdict: found.length ? 'FAIL' : 'PASS', found: [...new Set(found)].slice(0, 10) };
  }
  // DR16 small-caps acronyms: runs of 3+ capitals inside a sentence (text that also has lower case) shout; set them
  // in small caps (font-variant-caps on the acronym's own element, e.g. <abbr>). Reads each text node's own parent.
  // Cannot see: a face whose capitals are already small; acronyms Al wants loud (brand names in caps).
  {
    const found = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) { const e = n.parentElement, t = n.textContent; if (!e || !visible(e) || e.closest('h1,h2,h3,button,nav,code,pre,script,style')) continue;
      const st = getComputedStyle(e); if (st.textTransform === 'uppercase' || st.fontVariantCaps !== 'normal') continue;
      const m = t.match(/\b[A-Z]{3,}\b/g), sentence = /[a-z]{2,}/.test(e.closest('p,li,dd,td,blockquote,figcaption,span,div')?.textContent || t);
      if (m && sentence) found.push(`${label(e)}: ${[...new Set(m)].slice(0, 3).join(', ')}`); }
    out.DR16 = { verdict: found.length ? 'FAIL' : 'PASS', found: [...new Set(found)].slice(0, 10) };
  }
  // ---------- UX and motion (Al, 17 Nov: "20 principles of UX & animation") ----------
  const hits = all.filter(e => e.matches('a[href],button,[role=button],input:not([type=hidden]),select,label,summary'));
  // DR17 Fitts / bigger hit areas: anything you tap should be at least 44 x 44 px (Apple's minimum).
  {
    const found = hits.filter(e => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map(e => { const r = e.getBoundingClientRect(); return `${label(e)} ${Math.round(r.width)}x${Math.round(r.height)}`; });
    out.DR17 = { verdict: found.length ? 'FAIL' : 'PASS', found: [...new Set(found)] };
  }
  // DR18 Hick / Miller: more than 7 equal choices side by side slows the pick. Counts tappable siblings in one group.
  {
    const found = [], seen = new Set();
    for (const e of hits) { const p = e.parentElement; if (!p || seen.has(p)) continue; seen.add(p);
      const n = [...p.children].filter(k => k.matches('a[href],button,label,[role=button]') && visible(k)).length; if (n > 7) found.push(`${label(p)}: ${n} choices`); }
    out.DR18 = { verdict: found.length ? 'FAIL' : 'PASS', found };
  }
  // DR19 snappy timing + Doherty: feedback on a tap within 400 ms; hover and press transitions under 300 ms.
  // DR20 slow in and slow out: movement eases; a linear transition on transform looks mechanical.
  {
    const slow = [], linear = [];
    for (const e of hits) { const s = getComputedStyle(e); const durs = s.transitionDuration.split(',').map(d => parseFloat(d) * (d.includes('ms') ? 1 : 1000));
      if (Math.max(...durs) > 300) slow.push(`${label(e)} ${Math.max(...durs)}ms`);
      if (/transform|all/.test(s.transitionProperty) && /\blinear\b/.test(s.transitionTimingFunction)) linear.push(label(e)); }
    out.DR19 = { verdict: slow.length ? 'FAIL' : 'PASS', found: [...new Set(slow)] };
    out.DR20 = { verdict: linear.length ? 'FAIL' : 'PASS', found: [...new Set(linear)] };
  }

  // ---------- the 20 design terms and the by-eye rules made measurable (Al, 17 Nov evening) ----------
  // Each block is wrapped, so a test that throws on an odd page reports itself and the others still run.
  const T = (id, fn) => { try { out[id] = fn(); } catch (e) { out[id] = { verdict: 'LOOK', found: ['test error: ' + e.message] }; } };
  const heads = all.filter(e => e.matches('h1,h2,h3,.display'));
  const paras = all.filter(e => e.matches('p') && e.textContent.trim().length > 40);
  const lineRects = e => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].reduce((ls, b) => { if (!ls.length || Math.abs(ls.at(-1) - b.top) > 3) ls.push(b.top); return ls; }, []); };
  // DR21 kerning: headings keep the font's kerning on.
  T('DR21', () => { const f = heads.filter(e => getComputedStyle(e).fontKerning === 'none').map(label); return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });
  // DR23 tabular numbers: text that is a number (score, time, price, distance) uses tabular figures so it doesn't jitter.
  T('DR23', () => { const f = textEls.filter(e => /^\s*[+\-]?[\d.,:]+\s*(pts|km|m|s|sec|%|€|x)?\s*$/i.test(e.textContent) && !/tabular/.test(getComputedStyle(e).fontVariantNumeric)).map(e => `${label(e)} "${e.textContent.trim()}"`); return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; });
  // DR25 tracking: small capitals need air (letter-spacing > 0); big headlines sit tight (≤ 0).
  T('DR25', () => { const f = [];
    for (const e of textEls) { const st = getComputedStyle(e), fs = px(st.fontSize), ls = st.letterSpacing === 'normal' ? 0 : px(st.letterSpacing), caps = st.textTransform === 'uppercase' || (/^[^a-z]*$/.test(e.textContent.trim()) && (e.textContent.match(/[A-Z]/g) || []).length >= 4);
      if (caps && fs < 20 && ls <= 0) f.push(`${label(e)} ${fs}px capitals, letter-spacing ${ls}`);
      if (fs > 48 && ls > 0) f.push(`${label(e)} ${fs}px headline, letter-spacing +${ls}`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; });
  // DR27 x-height: body faces with a small x-height read small; measured on a rendered "x".
  T('DR27', () => { const c = document.createElement('canvas').getContext('2d'), f = new Set();
    for (const e of paras) { const st = getComputedStyle(e); c.font = `${st.fontWeight} 100px ${st.fontFamily}`; const xh = c.measureText('x').actualBoundingBoxAscent / 100; if (xh < 0.45) f.add(`${st.fontFamily.split(',')[0]} x-height ${xh.toFixed(2)} em`); }
    return { verdict: f.size ? 'FAIL' : 'PASS', found: [...f] }; });
  // DR28 leading: body 1.35–1.8 times the size, headlines 0.8–1.25.
  T('DR28', () => { const f = [];
    for (const e of paras) { const st = getComputedStyle(e), r = px(st.lineHeight) / px(st.fontSize); if (st.lineHeight !== 'normal' && (r < 1.35 || r > 1.8)) f.push(`${label(e)} body leading ${r.toFixed(2)}`); }
    for (const e of heads) { const st = getComputedStyle(e), r = px(st.lineHeight) / px(st.fontSize); if (st.lineHeight !== 'normal' && (r < 0.8 || r > 1.25)) f.push(`${label(e)} headline leading ${r.toFixed(2)}`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; });
  // DR29 origin-aware animation: popups and menus grow from what opened them, not from their own centre.
  T('DR29', () => { const f = all.filter(e => e.matches('[role=dialog],[role=menu],[popover],dialog,.menu,.popover,.dropdown') && getComputedStyle(e).transformOrigin.split(' ').every((v, i, a) => Math.abs(px(v) - (i ? e.offsetHeight : e.offsetWidth) / 2) < 2)).map(label); return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });
  // DR30 widow: no heading or paragraph ends with one word alone on its last line.
  T('DR30', () => { const f = [];
    for (const e of [...heads, ...paras]) { const t = e.textContent.trim(); if (t.split(/\s+/).length < 4 || lineRects(e).length < 2) continue;
      const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let last = null; for (let n; (n = walker.nextNode());) if (n.textContent.trim()) last = n; if (!last) continue;
      const words = [...last.textContent.matchAll(/\S+/g)]; if (words.length < 2) continue;
      const rect = m => { const r = document.createRange(); r.setStart(last, m.index); r.setEnd(last, m.index + m[0].length); return r.getBoundingClientRect().top; };
      if (Math.abs(rect(words.at(-1)) - rect(words.at(-2))) > 3) f.push(`${label(e)} ends with "${words.at(-1)[0]}" alone`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });
  // DR31 safe area: bars and buttons fixed to the top or bottom edge keep clear of the notch and home bar.
  T('DR31', () => { const fixed = all.filter(e => getComputedStyle(e).position === 'fixed' && (e.getBoundingClientRect().bottom > innerHeight - 4 || e.getBoundingClientRect().top < 4));
    const ok = /safe-area-inset/.test(cssText); return { verdict: fixed.length && !ok ? 'FAIL' : 'PASS', found: fixed.length && !ok ? fixed.map(label) : [] }; });
  // DR33 line length: 45–75 characters a line on a wide screen, at least 30 on a phone.
  T('DR33', () => { const f = [], min = innerWidth < 600 ? 30 : 45;
    // Measured on the full lines: a paragraph's last line is short by nature, and averaging it in failed every
    // two-line paragraph on a phone (4 Dec 2026). Characters a full line = all characters x the mean width of the
    // lines before the last / the width of all lines.
    for (const e of paras) { const r = document.createRange(); r.selectNodeContents(e);
      const lines = [...r.getClientRects()].reduce((ls, b) => { const l = ls.at(-1); if (l && Math.abs(l.top - b.top) <= 3) { l.w += b.width; } else ls.push({ top: b.top, w: b.width }); return ls; }, []);
      if (lines.length < 2) continue;
      // A line that ends at a forced break (<br>) is a last line as well.
      const breaks = [...e.querySelectorAll('br')].map(b => b.getBoundingClientRect().top);
      const fullLines = lines.slice(0, -1).filter(l => !breaks.some(t => Math.abs(t - l.top) <= 3));
      if (!fullLines.length) continue;
      const all = lines.reduce((t, l) => t + l.w, 0), full = fullLines.reduce((t, l) => t + l.w, 0) / fullLines.length;
      const avg = all ? e.textContent.trim().length * full / all : 0;
      if (avg > 85 || avg < min) f.push(`${label(e)} ~${Math.round(avg)} characters a line`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });
  // DR34 affordance: anything you can tap shows the pointer.
  T('DR34', () => { const f = hits.filter(e => !e.matches('input,select,label') && getComputedStyle(e).cursor !== 'pointer').map(label); return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; });
  // DR35 combobox: a text field with suggestions has a label a screen reader can read.
  T('DR35', () => { const f = [...document.querySelectorAll('input[list]')].filter(i => !(i.labels && i.labels.length) && !i.getAttribute('aria-label') || !document.getElementById(i.getAttribute('list'))).map(label); return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });
  // DR37 staging the focus + progressive disclosure: the first screen has one loud action.
  T('DR37', () => { const loud = hits.filter(e => { const r = e.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) return false; const c = rgba(getComputedStyle(e).backgroundColor); return c && c[3] > 0.8 && oklch(c).C > 0.08; });
    return { verdict: loud.length > 1 ? 'FAIL' : 'PASS', found: loud.length > 1 ? [`${loud.length} loud actions on the first screen: ${loud.map(label).join(', ')}`] : [] }; });
  // DR42 Jakob's law: the logo sits top-left and takes you home.
  T('DR42', () => { const a = [...document.querySelectorAll('header a, nav a, a')].find(x => visible(x) && x.getBoundingClientRect().top < 120); const r = a?.getBoundingClientRect();
    const ok = a && r.left < innerWidth / 3 && /^(\/|\.\/|#top|#|https?:\/\/[^/]+\/?)$/.test(a.getAttribute('href') || ''); return { verdict: ok ? 'PASS' : 'FAIL', found: ok ? [] : ['no home link at top-left'] }; });
  // DR43 frequency of use: the main action is on the first screen.
  T('DR43', () => { const seen = hits.some(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && e.matches('button,.btn,[type=submit]'); }); return { verdict: seen ? 'PASS' : 'FAIL', found: seen ? [] : ['no button on the first screen'] }; });
  // DR44 superscript spacing: a superscript must not stretch its line.
  T('DR44', () => { const f = all.filter(e => e.matches('sup') && getComputedStyle(e).lineHeight !== '0px').map(label); return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });
  // DR45 line-clamped titles: a title that can run long clamps to 2 lines instead of a one-line ellipsis.
  T('DR45', () => { const f = all.filter(e => e.matches('h1,h2,h3,h4,.title') && getComputedStyle(e).textOverflow === 'ellipsis' && getComputedStyle(e).whiteSpace === 'nowrap').map(label); return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });
  // DR46 anticipation and follow-through moved to ANIM below: it now reads the motion the page really ran.

  // ---------- overlap and space (Al, 17 Nov: "you are bad at knowing when things overlap, spaces and all that") ----------
  // DR47 overlap: text must not sit on other text or on a button, and buttons must not sit on each other.
  // Compares the boxes of leaf text and tappable elements; ignores a parent with its own child, and boxes that only
  // touch (under 4px overlap). Cannot see: text over busy photos (that is contrast, not overlap).
  // 30 Nov 2026 (v12): an element the browser does not render (the answer of a closed <details>, anything under
  // content-visibility:hidden) still has a box, and that box lay over the next question: 13 false overlaps on a page
  // with five closed questions and none a visitor could see. checkVisibility() is the browser's own answer.
  const rendered = e => (typeof e.checkVisibility === 'function' ? e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true);
  T('DR47', () => { const items = [...new Set([...textEls.filter(e => !e.children.length || e.matches('button,a')), ...hits])].filter(visible).filter(rendered).slice(0, 400);
    const f = []; const box = e => e.getBoundingClientRect();
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], b = items[j];
      if (a.contains(b) || b.contains(a)) continue; const A = box(a), B = box(b);
      const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
      if (w > 4 && h > 4) f.push(`${label(a)} overlaps ${label(b)} by ${Math.round(w)}x${Math.round(h)}px`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f.slice(0, 20) }; });
  // DR48 clipped text: text cut off at its box edge (wider or taller than the box that hides overflow), or a page
  // wider than the screen.
  T('DR48', () => { const f = [];
    for (const e of textEls) { const st = getComputedStyle(e); if (st.textOverflow === 'ellipsis' || st.webkitLineClamp !== 'none') continue;
      if ((/(hidden|clip)/.test(st.overflowX) && e.scrollWidth > e.clientWidth + 2) || (/(hidden|clip)/.test(st.overflowY) && e.scrollHeight > e.clientHeight + 2)) f.push(`${label(e)} text cut off`); }
    if (document.documentElement.scrollWidth > innerWidth + 1) f.push(`page is ${document.documentElement.scrollWidth - innerWidth}px wider than the screen`);
    // 30 Nov 2026 (v12): a box that is WHOLLY off the screen is parked there on purpose (a spam-trap field at -9999px,
    // a skip link): nothing a visitor sees is cut. Only a box that straddles an edge counts; a page that is too wide
    // is the line above.
    for (const e of textEls) { const r = e.getBoundingClientRect(); if (r.right <= 0 || r.left >= innerWidth) continue; if (r.right > innerWidth + 1 || r.left < -1) f.push(`${label(e)} runs off the screen edge`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)].slice(0, 20) }; });
  // DR49 breathing room between tap targets: two tappable things side by side or stacked need 8px between them,
  // or a thumb hits the wrong one.
  T('DR49', () => { const f = []; const hs = hits.filter(visible).slice(0, 200);
    for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) { const a = hs[i], b = hs[j]; if (a.contains(b) || b.contains(a)) continue;
      const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
      const gx = Math.max(B.left - A.right, A.left - B.right), gy = Math.max(B.top - A.bottom, A.top - B.bottom);
      const sideBySide = gy < 0 && gx >= 0 && gx < 8, stacked = gx < 0 && gy >= 0 && gy < 8;
      if (sideBySide || stacked) f.push(`${label(a)} and ${label(b)} only ${Math.round(sideBySide ? gx : gy)}px apart`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)].slice(0, 20) }; });
  // DR50 spacing scale: gaps, paddings and margins come from one scale (multiples of 4px). Many odd values mean the
  // spacing was eyeballed piece by piece. Fails when over a quarter of the distinct values are off the grid.
  T('DR50', () => { const vals = new Set();
    for (const e of all) { const st = getComputedStyle(e); for (const k of ['paddingTop', 'paddingLeft', 'marginTop', 'marginBottom', 'rowGap', 'columnGap']) { const v = px(st[k]); if (v > 0) vals.add(Math.round(v)); } }
    const off = [...vals].filter(v => v % 4 !== 0 && v > 2);
    return { verdict: vals.size && off.length / vals.size > 0.25 ? 'FAIL' : 'PASS', found: off.length ? [`${off.length} of ${vals.size} spacing values off the 4px grid: ${off.sort((a, b) => a - b).slice(0, 15).join(', ')}px`] : [] }; });


  // ---------- by-eye rules made measurable (17 Nov, third pass). Each says what it cannot see. ----------
  // DR10 multiply blending: a sticker or screenshot with a flat light background, laid over a photo or video, should
  // sit into it (mix-blend-mode: multiply or darken) instead of showing a white box. Real measurement: reads the
  // image's four corner pixels on a canvas (flat + light = it has a background), finds a photo under it with
  // elementsFromPoint. Cannot see: cross-origin images that taint the canvas (skipped), backgrounds that are not flat.
  T('DR10', () => { const f = [];
    const corners = img => { try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 32, 32);
      return [[1, 1], [30, 1], [1, 30], [30, 30]].map(([a, b]) => [...x.getImageData(a, b, 1, 1).data]); } catch { return null; } };
    const flatLight = img => { const k = corners(img); if (!k) return false; const okA = k.every(p => p[3] > 240), light = k.every(p => Math.min(p[0], p[1], p[2]) > 205);
      const range = Math.max(...[0, 1, 2].map(ch => Math.max(...k.map(p => p[ch])) - Math.min(...k.map(p => p[ch])))); return okA && light && range < 14; };
    const isPhoto = e => e.matches('video') || (e.matches('img') && !flatLight(e)) || /url\(.*\.(jpe?g|webp|avif|png)/i.test(getComputedStyle(e).backgroundImage);
    for (const img of all.filter(e => e.matches('img') && e.complete && e.naturalWidth)) {
      if (!flatLight(img)) continue; const r = img.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) { img.scrollIntoView({ block: 'center', behavior: 'instant' }); }
      const r2 = img.getBoundingClientRect(); const stack = document.elementsFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2);
      const me = stack.indexOf(img), pi = stack.findIndex((e, i) => i > me && me >= 0 && !img.contains(e) && !e.contains(img) && isPhoto(e)), photo = stack[pi];
      if (photo && stack.slice(me + 1, pi).some(e => { const c = rgba(getComputedStyle(e).backgroundColor); return c && c[3] > 0.9; })) continue;   // sits on an opaque box, not on the photo
      if (!photo) continue; let blend = 'normal'; for (let x = img, i = 0; x && i < 4; x = x.parentElement, i++) { const m = getComputedStyle(x).mixBlendMode; if (m !== 'normal') { blend = m; break; } }
      if (!/multiply|darken/.test(blend)) f.push(`${/^data:/.test(img.currentSrc) ? 'inline image' : (img.currentSrc || '').split('/').pop().slice(0, 40)} has a flat light background over ${label(photo)} with blend ${blend}`); }
    scrollTo(0, 0); return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR22 optical centre: an icon alone in a round or square button sits on the button's centre by its ink, not its
  // box (a play triangle centred by its box looks pushed left). Real measurement: samples the SVG shapes' outlines
  // (getPointAtLength, mapped to the screen), takes the area centroid of filled shapes or the length centroid of
  // strokes, and compares it to the button's centre. Proxy part: ink centroid stands in for the optical centre.
  // Cannot see: icon fonts, <img> icons, shapes with holes (counted as filled).
  T('DR22', () => { const f = [];
    for (const b of hits.filter(e => e.matches('button,[role=button],a') && !e.textContent.trim() && e.querySelectorAll('svg').length === 1)) {
      const geo = [...b.querySelectorAll('svg path,svg polygon,svg polyline,svg circle,svg rect,svg line,svg ellipse')].filter(g => g.getTotalLength && getComputedStyle(g).display !== 'none');
      let fx = 0, fy = 0, fw = 0, sx = 0, sy = 0, sw = 0;
      for (const g of geo) { const L = g.getTotalLength(); if (!L) continue; const M = g.getScreenCTM(); const st = getComputedStyle(g);
        const pts = Array.from({ length: 64 }, (_, i) => { const p = g.getPointAtLength(L * i / 64); return new DOMPoint(p.x, p.y).matrixTransform(M); });
        const filled = st.fill !== 'none' && !/,\s*0\)$/.test(st.fill);
        if (filled) { let A = 0, X = 0, Y = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], c = p.x * q.y - q.x * p.y; A += c; X += (p.x + q.x) * c; Y += (p.y + q.y) * c; }
          if (Math.abs(A) > 1) { fx += X / (3 * A) * Math.abs(A / 2); fy += Y / (3 * A) * Math.abs(A / 2); fw += Math.abs(A / 2); } }
        else for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], d = Math.hypot(q.x - p.x, q.y - p.y); sx += (p.x + q.x) / 2 * d; sy += (p.y + q.y) / 2 * d; sw += d; } }
      const [cx, cy] = fw ? [fx / fw, fy / fw] : sw ? [sx / sw, sy / sw] : [null, null]; if (cx === null) continue;
      const r = b.getBoundingClientRect(), off = Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2));
      if (off > Math.max(1.5, 0.05 * Math.min(r.width, r.height))) f.push(`${label(b)} icon ink sits ${off.toFixed(1)}px off the button's centre`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR51 text-box trim on buttons and pills: the capitals sit in the vertical middle of a button or pill (what
  // `text-box: trim-both cap alphabetic` gives). Real measurement: finds the baseline and cap height of the label
  // from the font's metrics (canvas measureText) and compares the space above the capitals with the space below the
  // baseline. Cannot see: labels that wrap, labels drawn as images.
  T('DR51', () => { const f = [], ctx = document.createElement('canvas').getContext('2d');
    const pills = all.filter(e => e.matches('button,.btn,[role=button],a[class*=btn],a[class*=button],[class*=pill],[class*=chip],[class*=badge],[class*=tag]'));
    for (const el of pills) { const st = getComputedStyle(el), r = el.getBoundingClientRect(); if (r.height > 72) continue;
      const bg = rgba(st.backgroundColor); if (!((bg && bg[3] > 0.3) || px(st.borderTopWidth) >= 1)) continue;
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let tn = null; for (let n; (n = w.nextNode());) if (n.textContent.trim()) { tn = n; break; } if (!tn) continue;
      if (el.textContent.trim().length > 40) continue; const rg = document.createRange(); rg.selectNodeContents(tn); const rects = [...rg.getClientRects()]; if (rects.length !== 1) continue;
      const ts = getComputedStyle(tn.parentElement); ctx.font = `${ts.fontStyle} ${ts.fontWeight} ${ts.fontSize} ${ts.fontFamily}`; const m = ctx.measureText('H');
      const fA = m.fontBoundingBoxAscent, fD = m.fontBoundingBoxDescent, rr = rects[0];
      const base = rr.top + (rr.height - (fA + fD)) / 2 + fA, capTop = base - m.actualBoundingBoxAscent;
      const above = capTop - (r.top + px(st.borderTopWidth)), below = (r.bottom - px(st.borderBottomWidth)) - base;
      if (Math.abs(above - below) > Math.max(2, 0.12 * r.height)) f.push(`${label(el)} "${el.textContent.trim().slice(0, 20)}": ${above.toFixed(1)}px above the capitals, ${below.toFixed(1)}px below the baseline`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; });

  // DR52 middle truncation for long names: a file name, email or handle that doesn't fit keeps its start and its
  // end ("holiday-ph…2024.jpg"); cutting the end loses the part that tells them apart. Real measurement: text with an
  // end ellipsis that is actually cut (CSS) or ends in "…" with a longer title, and looks like a name (has @ . / _ or
  // a number). Cannot see: whether a cut sentence is a name; ordinary titles belong to DR45.
  T('DR52', () => { const f = [], name = t => /[@/\\_]|\.\w{2,4}\b|\d{2,}|\w-\w/.test(t);
    for (const e of textEls) { const st = getComputedStyle(e), t = e.textContent.trim();
      const cssCut = st.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1;
      const jsCut = /…$|\.\.\.$/.test(t) && (e.title || e.getAttribute('aria-label') || '').length > t.length;
      if ((cssCut && name(t)) || (jsCut && name(e.title || e.getAttribute('aria-label')))) f.push(`${label(e)} "${t.slice(0, 30)}" is cut at the end`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR56 solid 3D drawing (proxy): every shadow on the page agrees on one light direction. Measures the x/y offset
  // of each box-shadow, text-shadow and drop-shadow() and fails when two point more than 45° apart. What the test
  // cannot see: real 3D (renders, WebGL) and highlights painted into images; it only checks the light is consistent.
  T('DR56', () => { const sh = [];
    const split = v => v.split(/,(?![^(]*\))/).map(s => s.trim());
    const offs = (v, el, kind) => { for (const s of split(v)) { if (/inset/.test(s)) continue; const n = s.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g); if (!n || n.length < 2) continue;
      const x = parseFloat(n[0]), y = parseFloat(n[1]); if (Math.hypot(x, y) > 1.5) sh.push({ a: Math.atan2(y, x) * 180 / Math.PI, x, y, el: `${label(el)} ${kind}` }); } };
    for (const e of all) { const st = getComputedStyle(e); if (st.boxShadow !== 'none') offs(st.boxShadow, e, 'box-shadow'); if (st.textShadow !== 'none') offs(st.textShadow, e, 'text-shadow');
      for (const m of st.filter.matchAll(/drop-shadow\(([^()]*(\([^)]*\))?[^()]*)\)/g)) offs(m[1], e, 'drop-shadow'); }
    let worst = null; for (let i = 0; i < sh.length; i++) for (let j = i + 1; j < sh.length; j++) { const d = Math.abs(sh[i].a - sh[j].a), dd = Math.min(d, 360 - d); if (dd > 45 && (!worst || dd > worst.dd)) worst = { dd, a: sh[i], b: sh[j] }; }
    return { verdict: worst ? 'FAIL' : 'PASS', found: worst ? [`light from two sides: ${worst.a.el} (${worst.a.x},${worst.a.y}) vs ${worst.b.el} (${worst.b.x},${worst.b.y}), ${Math.round(worst.dd)}° apart`] : [] }; });

  // DR57 overall appeal (proxy): a page that looks made sticks to a small set of corner radii, font sizes and
  // colours. Counts the distinct ones in use (colours grouped when closer than 0.04 in OKLCH). Limits: 5 radii,
  // 10 font sizes, 6 text colours, 10 fills. What the test cannot see: whether the page is beautiful; only that it
  // is consistent, which is the part slop gets wrong.
  T('DR57', () => { const radii = new Set(), sizes = new Set(), tc = [], fc = [];
    const near = (list, o) => list.some(q => Math.hypot(q.L - o.L, (q.C - o.C), q.C > 0.03 && o.C > 0.03 ? Math.min(Math.abs(q.H - o.H), 360 - Math.abs(q.H - o.H)) / 360 : 0) < 0.04);
    for (const e of all) { const st = getComputedStyle(e), r = e.getBoundingClientRect(), rad = px(st.borderTopLeftRadius);
      if (rad > 0 && rad < Math.min(r.width, r.height) / 2 - 1) radii.add(Math.round(rad));
      const bg = rgba(st.backgroundColor); if (bg && bg[3] > 0.5) { const o = oklch(bg); if (!near(fc, o)) fc.push(o); } }
    for (const e of textEls) { const st = getComputedStyle(e); sizes.add(Math.round(px(st.fontSize))); const c = rgba(st.color); if (c && c[3] > 0.5) { const o = oklch(c); if (!near(tc, o)) tc.push(o); } }
    const f = []; if (radii.size > 5) f.push(`${radii.size} corner radii: ${[...radii].sort((a, b) => a - b).join(', ')}px`);
    if (sizes.size > 10) f.push(`${sizes.size} font sizes: ${[...sizes].sort((a, b) => a - b).join(', ')}px`);
    if (tc.length > 6) f.push(`${tc.length} text colours`); if (fc.length > 10) f.push(`${fc.length} fill colours`);
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR58 glows not cut off (Al, 17 Nov: "glows are cut off" on Fastr's medals). A box-shadow reaches past its box,
  // but a parent that clips (overflow other than visible, mask-image, clip-path) cuts it with a straight edge. For
  // each element fully inside a clipping parent, its visible glow (spread + half the blur + offset; the outer half of
  // a blur is near-transparent) must fit inside that parent with 4px to spare. What the test cannot see: filter
  // drop-shadow, glows drawn in images, and an element half scrolled out of a scroller (a scroller cuts it anyway).
  T('DR58', () => { const f = [];
    const shadows = s => s === 'none' ? [] : s.split(/,(?![^(]*\))/).filter(x => !/inset/.test(x)).map(x => {
      const n = (x.replace(/rgba?\([^)]*\)|#[0-9a-f]+\b/gi, '').match(/-?[\d.]+(?=px)/g) || []).map(parseFloat);
      const [ox = 0, oy = 0, blur = 0, spread = 0] = n; return { ox, oy, reach: spread + blur / 2 }; }).filter(s => s.reach > 4);
    for (const e of all) { const sh = shadows(getComputedStyle(e).boxShadow); if (!sh.length) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      for (let a = e.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) { const st = getComputedStyle(a);
        const clips = st.overflowX !== 'visible' || st.overflowY !== 'visible' || (st.maskImage && st.maskImage !== 'none') || (st.webkitMaskImage && st.webkitMaskImage !== 'none') || st.clipPath !== 'none';
        if (!clips) continue; const c = a.getBoundingClientRect();
        if (r.left < c.left || r.right > c.right || r.top < c.top || r.bottom > c.bottom) break;   // not fully inside: scrolled out
        const cut = [];
        for (const s of sh) {
          if (r.top + s.oy - s.reach < c.top - 4) cut.push(`top ${Math.round(c.top - (r.top + s.oy - s.reach))}px`);
          if (r.bottom + s.oy + s.reach > c.bottom + 4) cut.push(`bottom ${Math.round(r.bottom + s.oy + s.reach - c.bottom)}px`);
          if (r.left + s.ox - s.reach < c.left - 4) cut.push(`left ${Math.round(c.left - (r.left + s.ox - s.reach))}px`);
          if (r.right + s.ox + s.reach > c.right + 4) cut.push(`right ${Math.round(r.right + s.ox + s.reach - c.right)}px`); }
        if (cut.length) f.push(`${label(e)} glow cut by ${label(a)} (${[...new Set(cut)].join(', ')})`);
        break; } }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)].slice(0, 20) }; });

  // ---------- "20 tips to unslop AI designs" (Al, 18 Nov 2026) ----------
  // Five tips were already points: design system = DR57 + DR50, inner radius = DR1, align by eye = DR22, tabular
  // nums = DR23, animate useful feedback = DR40, DR7, DR60. The other fifteen are DR68–DR82; four of those sit next
  // to an older point that covers half the tip (DR76 with DR37/DR43, DR78 with DR5, DR81 with DR30, DR82 with DR26).
  // DR82, loading states, needs a tap and lives in check().
  const words = t => (t.toLowerCase().match(/[a-zà-ÿ]{3,}/g) || []).map(w => w.replace(/s$/, ''));   // "Features" and "feature" count as one word
  const ownText = e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
  const tappable = e => !!e.closest('a[href],button,[role=button],summary');
  const colours = s => s.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g) || [];
  // WCAG contrast between two opaque colours, and one colour laid over another.
  const lum = c => { const f = u => (u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3]));
  // Everything that paints an area: pictures, and boxes with a fill or a background image.
  const painters = all.filter(e => { const st = getComputedStyle(e), c = rgba(st.backgroundColor); return e.matches('img,video,canvas,iframe,svg') || st.backgroundImage !== 'none' || (c && c[3] > 0.05); }).map(e => ({ e, r: e.getBoundingClientRect() }));
  // The colour behind an element: its ancestors' fills blended over white (from itself up when `self`, else from its
  // parent up). null when it can't be known: a picture or gradient is behind it, or a painted box that isn't one of
  // its ancestors covers its centre (the script can't tell which of the two is on top).
  const ground = (el, self = true) => { const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, layers = [];
    if (painters.some(p => p.e !== el && !p.e.contains(el) && !el.contains(p.e) && x > p.r.left && x < p.r.right && y > p.r.top && y < p.r.bottom)) return null;
    for (let a = self ? el : el.parentElement; a; a = a.parentElement) { const st = getComputedStyle(a); if (st.backgroundImage !== 'none') return null;
      const c = rgba(st.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] > 0.99) break; } }
    return layers.reverse().reduce((under, c) => over(c, under), [1, 1, 1]); };

  // DR68 no filler badges (proxy): a small boxed line above a page or section headline (h1, h2) that you can't tap
  // ("New", "AI-powered", "Introducing") is the first thing an AI page adds, and it says nothing the headline
  // doesn't. One that links somewhere passes; chips on a card's own title (h3) are that card's facts and are left
  // alone. What the test cannot see: a badge that carries a fact of its own; say so in one line then.
  T('DR68', () => { const big = all.filter(e => e.matches('h1,h2')), f = [];
    const boxed = e => { const st = getComputedStyle(e), c = rgba(st.backgroundColor); return e.getBoundingClientRect().height <= 44 && ((c && c[3] > 0.05) || (px(st.borderTopWidth) >= 1 && st.borderTopStyle !== 'none')); };
    for (const e of textEls) { const t = ownText(e); if (!t || t.length > 40 || t.split(' ').length > 5 || tappable(e) || e.closest('h1,h2,h3,h4,.display,label,code,kbd')) continue;
      const pill = boxed(e) ? e : e.parentElement && e.parentElement.textContent.trim().length <= 40 && boxed(e.parentElement) ? e.parentElement : null; if (!pill) continue;
      const r = pill.getBoundingClientRect(), h = big.find(h => { const b = h.getBoundingClientRect(), gap = b.top - r.bottom; return gap >= 0 && gap < 64 && r.left < b.right && r.right > b.left; });
      if (h) f.push(`${label(pill)} "${t}" above ${label(h)}`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; });

  // DR69 no redundant labels: a label that repeats what sits right under it adds nothing. Flags a short line above
  // a headline made only of the headline's own words ("Pricing" over "Simple pricing"), and a field label that says
  // what its placeholder says. What the test cannot see: a label that repeats a picture or an icon.
  T('DR69', () => { const f = [];
    for (const h of heads) { const p = h.previousElementSibling; if (!p || !visible(p) || p.matches('h1,h2,h3,h4')) continue;
      const a = words(p.textContent), b = new Set(words(h.textContent)); if (a.length && a.length <= 4 && a.every(w => b.has(w))) f.push(`"${p.textContent.trim()}" repeats its headline "${h.textContent.trim().slice(0, 50)}"`); }
    for (const i of document.querySelectorAll('input[placeholder],textarea[placeholder]')) { const l = i.labels && i.labels[0]; if (!l || !visible(l) || !visible(i)) continue;
      const a = words(l.textContent).join(' '); if (a && a === words(i.placeholder).join(' ')) f.push(`label "${l.textContent.trim()}" repeats its placeholder`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR70 no random italics: one word of a headline set in italics is an AI tell. A headline is all upright or all
  // italic. The title of a work in <cite> passes, and so does a boxed tag inside the headline (a chip with its own
  // fill or border is a label next to the words, not one of them).
  T('DR70', () => { const f = [];
    for (const h of heads) { const it = [], up = [], w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      const inTag = el => { for (let a = el; a && a !== h; a = a.parentElement) { const st = getComputedStyle(a), c = rgba(st.backgroundColor); if ((c && c[3] > 0.05) || px(st.borderTopWidth) >= 1) return true; } return false; };
      for (let n; (n = w.nextNode());) { const t = n.textContent.trim(); if (!t || n.parentElement.closest('cite') || inTag(n.parentElement)) continue; (/italic|oblique/.test(getComputedStyle(n.parentElement).fontStyle) ? it : up).push(t); }
      if (it.length && up.length) f.push(`${label(h)}: "${it.join(' ')}" in italics`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR71 mono only where needed: a monospaced face is for code, keys and numbers. On labels, headings and running
  // text it reads as AI-made. Measures the face itself (in a monospace, "iiiiii" is as wide as "MMMMMM"), so a
  // fallback face counts as what it really is. What the test cannot see: text drawn in a picture.
  T('DR71', () => { const c = document.createElement('canvas').getContext('2d'), mono = new Map(), f = new Set();
    const isMono = st => { const k = st.fontFamily + st.fontWeight; if (!mono.has(k)) { c.font = `${st.fontStyle} ${st.fontWeight} 40px ${st.fontFamily}`; const wide = c.measureText('MMMMMM').width; mono.set(k, Math.abs(c.measureText('iiiiii').width - wide) < wide * 0.01); } return mono.get(k); };
    for (const e of textEls) { if (e.closest('code,pre,kbd,samp,var,tt,textarea,input,[class*=code],[class*=terminal]')) continue; const t = ownText(e);
      if (!/[A-Za-zÀ-ÿ]{3}/.test(t) || /[{}()<>=;_$\\/]|--|\w\.\w/.test(t)) continue;   // numbers, and text that looks like code or a path
      const st = getComputedStyle(e); if (isMono(st)) f.add(`${label(e)} "${t.slice(0, 30)}" in ${st.fontFamily.split(',')[0].replace(/["']/g, '')}`); }
    return { verdict: f.size ? 'FAIL' : 'PASS', found: [...f].slice(0, 20) }; });

  // DR72 show the actual product (proxy): the first two screens hold something to look at that could be the product:
  // a picture, video, canvas, embed, or a box named like a mock (phone, device, screen, demo, preview, browser). A
  // hero of words on a gradient fails. What the test cannot see: whether the picture is the product or stock art.
  T('DR72', () => { const seen = all.some(e => { const r = e.getBoundingClientRect(); if (r.top > innerHeight * 2 || r.width < 200 || r.height < 150) return false;
      return e.matches('img,video,canvas,iframe,svg,model-viewer') || /url\(/.test(getComputedStyle(e).backgroundImage) || /mock|phone|device|screen|demo|preview|browser/i.test((typeof e.className === 'string' ? e.className : '') + ' ' + e.id); });
    return { verdict: seen ? 'PASS' : 'FAIL', found: seen ? [] : ['nothing to look at on the first two screens: no picture, video or mock of the product'] }; });

  // DR73 enlarge the main feature: a grid of same-size cards gives every feature the same weight, so none reads as
  // the main one. Takes 3–12 siblings of one tag and class that each hold a heading and sit in 2+ columns; fails
  // when all are one width and none is 1.5x taller than the shortest. Cards that are one big link (a list of posts
  // or products) and the steps of an ordered list (a sequence) are skipped. What the test cannot see: whether the
  // group is features or a set of real equals, like prices; say so in one line when it is.
  T('DR73', () => { const f = [], done = new Set(), key = k => k.tagName + '.' + (typeof k.className === 'string' ? k.className : '');
    const isLink = k => { const a = k.matches('a[href]') ? k : k.querySelector('a[href]'); if (!a) return false; const ar = a.getBoundingClientRect(), kr = k.getBoundingClientRect(); return ar.width > kr.width * 0.9 && ar.height > kr.height * 0.9; };
    for (const e of all) { const p = e.parentElement; if (!p || done.has(p) || p.matches('ol')) continue; done.add(p);
      const cards = [...p.children].filter(k => visible(k) && key(k) === key(e) && k.querySelector('h2,h3,h4,h5,strong') && k.textContent.trim().length > 30);
      if (cards.length < 3 || cards.length > 12 || cards.some(isLink)) continue;
      const rs = cards.map(k => k.getBoundingClientRect()), w = rs.map(r => r.width), h = rs.map(r => r.height); if (new Set(rs.map(r => Math.round(r.left))).size < 2) continue;
      if (Math.max(...w) / Math.min(...w) < 1.03 && Math.max(...h) / Math.min(...h) < 1.5) f.push(`${cards.length} cards of one size in ${label(p)} (${Math.round(w[0])}px wide each): make the main one bigger`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR74 group with spacing: things that belong together sit closer than things that don't. A heading must be nearer
  // to the block it heads than to the block above it, and a field label nearer to its own field than to what's
  // above it. A short line above a heading is that heading's own kicker and is left alone.
  T('DR74', () => { const f = [];
    const gaps = (prev, mid, next) => { if (!prev || !next || !visible(prev) || !visible(next)) return null; const a = prev.getBoundingClientRect(), m = mid.getBoundingClientRect(), b = next.getBoundingClientRect(), up = m.top - a.bottom, down = b.top - m.bottom; return up >= 0 && down >= 0 ? { up, down } : null; };
    for (const h of all.filter(e => e.matches('h2,h3,h4'))) { const p = h.previousElementSibling; if (!p || p.textContent.trim().length < 40) continue;
      const g = gaps(p, h, h.nextElementSibling); if (g && g.up < g.down - 2) f.push(`${label(h)} "${h.textContent.trim().slice(0, 30)}": ${Math.round(g.up)}px above, ${Math.round(g.down)}px below (it sits closer to the block before it than to its own)`); }
    for (const l of all.filter(e => e.matches('label') && e.control && !e.contains(e.control))) { const before = l.previousElementSibling || (l.parentElement.contains(l.control) ? l.parentElement.previousElementSibling : null);
      const g = gaps(before, l, l.control); if (g && g.up < g.down - 2) f.push(`${label(l)} "${l.textContent.trim().slice(0, 30)}": ${Math.round(g.up)}px above, ${Math.round(g.down)}px to its own field`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR75 specific headlines (proxy): a headline says what this thing does, in its own words. Reads h1 and h2 against
  // a list of stock phrases ("Seamless", "All-in-one", "The future of") and of bare section names ("Features",
  // "How it works"), English and Dutch. What the test cannot see: a vague headline made of words not on the list.
  T('DR75', () => { const STOCK = /\b(welcome to|elevate your|(unlock|unleash) (the|your) (full |true )?(power|potential)|supercharge|revolutioni[sz]|transform(ing)? (your|the way)|the future of|next[- ]gen(eration)?|next level|seamless|effortless|all[- ]in[- ]one|one[- ]stop|cutting[- ]edge|state[- ]of[- ]the[- ]art|game[- ]chang|world[- ]class|best[- ]in[- ]class|reimagin|redefin|empower|streamline|made (simple|easy)|simplified|innovative|solutions?|everything you need|welkom bij|ontdek de kracht|de toekomst van|naadloos|moeiteloos|alles[- ]in[- ](één|een)|oplossingen)/i;
    const BARE = /^(our |key |powerful |onze )?(features|benefits|why (choose )?us|how it works|testimonials|what (our customers|people) say|services|solutions|about us|overview|welcome|introduction|diensten|voordelen|hoe het werkt|over ons|waarom (kiezen voor )?ons)[.:!]?$/i;
    const f = all.filter(e => e.matches('h1,h2')).map(h => { const t = h.textContent.replace(/\s+/g, ' ').trim(), m = t.match(STOCK);
      return BARE.test(t) ? `${label(h)} "${t}" is a section name, not a headline` : m ? `${label(h)} "${t.slice(0, 60)}": "${m[0]}" is a stock phrase` : null; }).filter(Boolean);
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR76 the CTA stands out: DR43 asks for a button on the first screen and DR37 for no more than one loud one; this
  // asks that the strongest one's fill has 3:1 or more against what's behind it. What the test cannot see: the
  // ground when it's a picture or a gradient, and a gradient fill (a filled button passes in both cases).
  T('DR76', () => { const acts = hits.filter(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && e.matches('button,.btn,[type=submit],[role=button],a[class*=button],a[class*=cta]'); });
    if (!acts.length) return { verdict: 'PASS', found: ['no button on the first screen (DR43 covers that)'] };
    const best = acts.map(e => { const st = getComputedStyle(e), c = rgba(st.backgroundColor), g = ground(e, false);
      return { e, k: /gradient/.test(st.backgroundImage) ? 21 : !c || c[3] < 0.5 ? 1 : g ? ratio(over(c, g), g) : 21 }; }).sort((a, b) => b.k - a.k)[0];
    return best.k >= 3 ? { verdict: 'PASS', found: [] } : { verdict: 'FAIL', found: [`no action on the first screen stands out: the strongest, ${label(best.e)}, is ${best.k.toFixed(1)}:1 against its ground (want 3:1)`] }; });

  // DR77 an accent colour: a page of only black, white and grey has nothing to lead the eye. Something the page
  // draws itself (a fill, text, a border, an icon, a gradient stop) must carry colour: OKLCH chroma 0.1 or more.
  // Pictures don't count. What the test cannot see: whether the accent is used with intent.
  T('DR77', () => { const loud = s => colours(s).map(rgba).some(c => c && c[3] > 0.5 && oklch(c).C >= 0.1);
    const hit = all.some(e => { if (e.matches('img,video,canvas,iframe')) return false; const st = getComputedStyle(e);
      return loud(st.backgroundColor) || loud(st.backgroundImage) || loud(st.color) || (px(st.borderTopWidth) >= 1 && loud(st.borderTopColor)) || (!!e.closest('svg') && (loud(st.fill) || loud(st.stroke))); });
    return { verdict: hit ? 'PASS' : 'FAIL', found: hit ? [] : ['no accent colour: every fill, text, border and icon on the page is grey'] }; });

  // DR78 one icon style: line icons next to filled icons look collected from two sets (DR5 checks the line weight).
  // Reads each small SVG (up to 40px): drawn with strokes only, or with fills only. Fails where both kinds sit
  // together: 3+ icons within three levels of one box, at least one of each. A page may keep a filled set in one
  // place (medals) and a line set in another. Brand marks in links that leave the site are skipped.
  // What the test cannot see: icon fonts, icons in pictures.
  T('DR78', () => { const kind = new Map(), groups = new Map(), told = new Set(), f = [];
    for (const svg of document.querySelectorAll('svg')) { if (!visible(svg) || svg.getBoundingClientRect().width > 40) continue; const a = svg.closest('a[href]'); if (a && a.host && a.host !== location.host) continue;
      const shapes = [...svg.querySelectorAll('path,line,polyline,polygon,circle,rect,ellipse')].map(s => getComputedStyle(s)); if (!shapes.length) continue;
      const stroked = shapes.filter(s => s.stroke !== 'none' && px(s.strokeWidth) > 0).length;
      if (stroked === shapes.length) kind.set(svg, 'line'); else if (!stroked && shapes.some(s => s.fill !== 'none')) kind.set(svg, 'filled'); }
    for (const svg of kind.keys()) for (let a = svg.parentElement, up = 0; a && up < 3; a = a.parentElement, up++) groups.set(a, [...(groups.get(a) || []), svg]);
    for (const [box, icons] of groups) { const line = icons.filter(s => kind.get(s) === 'line').length, filled = icons.length - line;
      if (icons.length < 3 || !line || !filled || icons.some(s => told.has(s))) continue;   // told: one mixed group is reported once, not again at every box around it
      icons.forEach(s => told.add(s)); f.push(`${label(box)}: ${line} line and ${filled} filled icons together`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR79 no embellishments (proxy): decoration that says nothing. Flags the kinds a script can name: an emoji that
  // leads a heading or button (it stands in for an icon: "🚀 Get started"), a sparkle or star glyph anywhere in
  // one, and text filled with a gradient. An emoji inside or after the words is the writer's voice and passes.
  // What the test cannot see: blobs, floating shapes and background patterns. Glows are left alone: they are Al's
  // own, and DR58 checks them.
  T('DR79', () => { const f = [], LEADS = /^\s*\p{Emoji_Presentation}/u, SPARKLE = /[✦✧★☆✨]/u;
    for (const e of all.filter(e => e.matches('h1,h2,h3,h4,button,.btn,[role=button]'))) { const m = e.textContent.match(LEADS) || e.textContent.match(SPARKLE); if (m) f.push(`${label(e)} "${e.textContent.trim().slice(0, 30)}": "${m[0].trim()}" is decoration`); }
    for (const e of textEls) { const st = getComputedStyle(e); if (/text/.test(st.webkitBackgroundClip || st.backgroundClip) && /gradient/.test(st.backgroundImage)) f.push(`${label(e)} "${ownText(e).slice(0, 30)}": gradient-filled text`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; });

  // DR80 text contrast (WCAG AA): 4.5:1 for text, 3:1 for big text (24px, or 18.66px bold). The ground is the fills
  // behind the text, blended (see ground()). Text inside something still faded out (opacity under 0.2: a section
  // that reveals on scroll) is skipped here; check() reads this point again after the scroll, when it has faded in.
  // What the test cannot see: text over a picture, video or gradient or over a box that isn't its parent (all
  // skipped), and placeholder text.
  T('DR80', () => { const f = [], hex = c => '#' + c.slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); let judged = 0, unseen = 0;
    for (const e of textEls.slice(0, 800)) { if (e.closest('[aria-hidden=true],[disabled]')) continue;
      let seeThrough = 1; for (let a = e; a; a = a.parentElement) seeThrough *= +getComputedStyle(a).opacity; if (seeThrough < 0.2) { unseen++; continue; }
      const st = getComputedStyle(e), c = rgba(st.webkitTextFillColor || st.color), g = c && c[3] > 0.05 && ground(e); if (!g) { unseen++; continue; }
      const shown = over([c[0], c[1], c[2], c[3] * seeThrough], g), k = ratio(shown, g), fs = px(st.fontSize), need = fs >= 24 || (fs >= 18.66 && +st.fontWeight >= 700) ? 3 : 4.5; judged++;
      if (k < need - 0.05) f.push(`${label(e)} "${ownText(e).slice(0, 30)}": ${k.toFixed(1)}:1 (${hex(shown)} on ${hex(g)}), needs ${need}:1`); }
    // A pass says how much it could judge, so a page of text over pictures doesn't pass unseen.
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? [...new Set(f)].slice(0, 20) : [`${judged} texts judged, ${unseen} not (faded out, or over a picture, gradient or another box)`] }; });

  // DR81 balanced headline wrap: a headline on 2+ lines breaks into lines of about one length (text-wrap: balance
  // does it). Fails when its shortest line is under 40 % of its longest. A headline with its own <br> or block
  // parts is the writer's break and passes. Lines are measured from the words only: a dot or icon set after the
  // headline is not a line (Fastr's "Tap the runners" + a 5px dot read as two lines, 18 Nov). DR30 catches the
  // one-word last line.
  T('DR81', () => { const f = [];
    for (const h of heads) { if (h.querySelector('br') || [...h.children].some(k => !/^inline/.test(getComputedStyle(k).display))) continue;
      const r = document.createRange(), lines = [], texts = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      for (let n; (n = texts.nextNode());) { if (!n.textContent.trim()) continue; r.selectNodeContents(n);
        for (const b of r.getClientRects()) { if (b.width < 1) continue; const mid = b.top + b.height / 2, l = lines.find(l => mid > l.top && mid < l.bottom);
          if (l) { l.left = Math.min(l.left, b.left); l.right = Math.max(l.right, b.right); } else lines.push({ top: b.top, bottom: b.bottom, left: b.left, right: b.right }); } }
      if (lines.length < 2) continue; const w = lines.map(l => l.right - l.left);
      if (Math.min(...w) < Math.max(...w) * 0.4) f.push(`${label(h)} "${h.textContent.trim().slice(0, 40)}": lines of ${w.map(Math.round).join(', ')}px`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // ---------- "20 signs your design is AI slop" (Al, 18 Nov, evening) ----------
  // Three signs were already points: excessive italics = DR70, excessive mono fonts = DR71, and Instrument Serif
  // joined DR11's list of faces. The other seventeen are DR83–DR99. Seven sit next to an older point that covers
  // part of the sign (DR83 with DR68, DR87 with DR57, DR88 with DR2, DR90 with DR69, DR93 with DR68 and DR69, DR97
  // with DR25, DR98 with DR4 and DR79).
  // A small box of its own: a fill or a visible top border, no taller than maxH.
  const boxOf = (x, maxH) => { const st = getComputedStyle(x), c = rgba(st.backgroundColor), b = rgba(st.borderTopColor); return x.getBoundingClientRect().height <= maxH && ((c && c[3] > 0.05) || (px(st.borderTopWidth) >= 1 && st.borderTopStyle !== 'none' && !!b && b[3] > 0.05)); };
  const SKIP_CODE = 'code,pre,kbd,samp,var,tt,textarea,input,select,[class*=code],[class*=terminal],[class*=snippet]';
  // A corner radius in px, whether the page wrote it in px or in % of the box.
  const radius = (st, r) => { const raw = st.borderTopLeftRadius; return /%/.test(raw) ? px(raw) / 100 * r.width : px(raw); };

  // DR83 few tags and pills (proxy; DR68 is the pill above a headline): small boxed words that can't be tapped
  // ("React", "Beta", "Popular") pile up on AI pages. Fails on a row of 3+ in one box, or more than 6 on the page.
  // A chip you can tap (a filter), a marked word inside a sentence and a tag in a table are left alone.
  // What the test cannot see: whether a tag carries a fact (a distance, a price); say so in one line when it does.
  T('DR83', () => { const tags = new Map();
    for (const e of textEls) { const t = ownText(e); if (!t || t.length > 24 || t.split(' ').length > 3 || !/\p{L}{2}/u.test(t)) continue;
      if (tappable(e) || e.closest('h1,h2,h3,h4,.display,label,table,nav,[role=row],[role=tab],[role=status],' + SKIP_CODE) || ownText(e.parentElement)) continue;
      const pill = boxOf(e, 36) ? e : e.parentElement.textContent.trim() === e.textContent.trim() && boxOf(e.parentElement, 36) ? e.parentElement : null;
      if (!pill || pill.getBoundingClientRect().width > 240 || getComputedStyle(pill).cursor === 'pointer') continue; tags.set(pill, t); }
    const f = [], rows = new Map(); for (const p of tags.keys()) rows.set(p.parentElement, [...(rows.get(p.parentElement) || []), p]);
    for (const [box, ps] of rows) if (ps.length >= 3) f.push(`${label(box)}: a row of ${ps.length} tags that can't be tapped (${ps.slice(0, 3).map(p => '"' + tags.get(p) + '"').join(', ')})`);
    if (tags.size > 6) f.push(`${tags.size} tags and pills that can't be tapped (${[...tags.values()].slice(0, 5).map(t => '"' + t + '"').join(', ')}…): keep the ones that carry a fact`);
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR84 no tight tracking ("negative kerning"): letters pulled together until they touch. Text of 24px and up may
  // sit as tight as -0.04em (DR25 wants big headlines at 0 or tighter); smaller text no tighter than -0.01em, where
  // squeezing costs legibility. Tailwind's tracking-tighter (-0.05em) on a headline and tracking-tight (-0.025em)
  // on body text are the two usual culprits.
  T('DR84', () => { const f = new Set();
    for (const e of textEls) { const st = getComputedStyle(e); if (st.letterSpacing === 'normal' || e.closest(SKIP_CODE)) continue; const fs = px(st.fontSize), em = px(st.letterSpacing) / fs, floor = fs >= 24 ? -0.04 : -0.01;
      if (em < floor - 0.001) f.add(`${label(e)} ${Math.round(fs)}px text, letter-spacing ${em.toFixed(3)}em (tighter than ${floor}em)`); }
    return { verdict: f.size ? 'FAIL' : 'PASS', found: [...f].slice(0, 20) }; });

  // DR85 no over-detailed mock UI (proxy): a made-up dashboard built in HTML with dozens of labels nobody can read.
  // Detail is measured as text drawn under 10px (its font size times any scale on it): 12+ of those in one box no
  // taller than a screen and a half fail. What the test cannot see: detail inside a picture or video, and a busy
  // mock whose text happens to be 10px or more.
  T('DR85', () => { const tiny = [], count = new Map();
    for (const e of textEls) { if (e.closest('svg,sup,sub')) continue; const k = e.offsetHeight ? e.getBoundingClientRect().height / e.offsetHeight : 1, size = px(getComputedStyle(e).fontSize) * k; if (size < 10) tiny.push({ e, size }); }
    for (const { e } of tiny) for (let a = e.parentElement, up = 0; a && a !== document.body && up < 10; a = a.parentElement, up++) count.set(a, (count.get(a) || 0) + 1);
    const area = a => { const r = a.getBoundingClientRect(); return r.width * r.height; };
    const box = [...count].filter(([a, n]) => n >= 12 && a.getBoundingClientRect().height <= innerHeight * 1.5).sort((x, y) => area(x[0]) - area(y[0]))[0];
    return box ? { verdict: 'FAIL', found: [`${label(box[0])} holds ${box[1]} texts drawn under 10px (smallest ${Math.min(...tiny.map(t => t.size)).toFixed(1)}px): more detail than anyone can read`] } : { verdict: 'PASS', found: [] }; });

  // DR86 few dividers: a line between everything is what a page gets when spacing wasn't trusted to group things.
  // Counts the rules that run 60 % of the screen's width or more: <hr>, a box 2px high with a fill, and a box whose
  // only border is its top or bottom. Fails at 4+ when that is more than one a screen of page. The rows of one list
  // (3+ siblings of one tag, each with its own line) are one decision and count once; tables are skipped.
  T('DR86', () => { const seen = c => { const v = rgba(c); return !!v && v[3] > 0.05; }, wide = innerWidth * 0.6, lines = [], lists = new Set();
    for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (r.width < wide || e.closest('table')) continue; const st = getComputedStyle(e); if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity < 0.05) continue;
      const top = px(st.borderTopWidth) >= 1 && st.borderTopStyle !== 'none' && seen(st.borderTopColor), bottom = px(st.borderBottomWidth) >= 1 && st.borderBottomStyle !== 'none' && seen(st.borderBottomColor), sides = px(st.borderLeftWidth) >= 1 || px(st.borderRightWidth) >= 1;
      const rule = e.matches('hr') || (r.height <= 2 && r.height > 0 && seen(st.backgroundColor)); if (!rule && (sides || !(top || bottom))) continue;
      if (!rule && r.height < 200 && [...e.parentElement.children].filter(k => k.tagName === e.tagName).length >= 3) { if (lists.has(e.parentElement)) continue; lists.add(e.parentElement); }
      lines.push(e); }
    const screens = Math.max(1, document.documentElement.scrollHeight / innerHeight);
    return lines.length >= 4 && lines.length > screens ? { verdict: 'FAIL', found: [`${lines.length} divider lines on ${screens.toFixed(1)} screens of page (${lines.slice(0, 4).map(label).join(', ')}…): more than one a screen, let spacing group things`] } : { verdict: 'PASS', found: [] }; });

  // DR87 few opacities of one colour ("colour shades & opacities"; DR57 counts the colours themselves): white at
  // 5, 10, 20, 40, 60 and 80 % is a palette nobody chose. Reads every text colour, fill and border; fails when one
  // colour shows at 5 or more different opacities (rounded to 5 %). Four is a system: text, quiet text, a border,
  // a hover fill. What the test cannot see: an element faded with the `opacity` property, and shadows.
  T('DR87', () => { const by = new Map(), add = c => { const v = rgba(c); if (!v || v[3] < 0.03 || v[3] > 0.97) return; const k = v.slice(0, 3).map(u => Math.round(u * 255)).join(', '); by.set(k, (by.get(k) || new Set()).add(Math.round(v[3] * 20) / 20)); };
    for (const e of all) { const st = getComputedStyle(e); add(st.backgroundColor); if (px(st.borderTopWidth) >= 1 && st.borderTopStyle !== 'none') add(st.borderTopColor); }
    for (const e of textEls) add(getComputedStyle(e).color);
    const f = [...by].filter(([, a]) => a.size >= 5).map(([k, a]) => `rgb(${k}) at ${a.size} opacities (${[...a].sort((x, y) => x - y).map(x => Math.round(x * 100) + ' %').join(', ')}): pick three or four steps`);
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR88 few outlined containers ("containers with borders"; DR2 checks the border's colour): a thin line around
  // every card is the default look of a generated page. Counts boxes of 120 x 60 or more with a 1–2px border on all
  // four sides that aren't controls (buttons, fields, links, tables, dialogs). Fails when one sits inside another,
  // or at 6 or more on the page. What the test cannot see: whether a fill or a shadow would have done the job.
  T('DR88', () => { const edge = (st, s) => { const w = px(st[`border${s}Width`]), c = rgba(st[`border${s}Color`]); return w >= 1 && w <= 2 && st[`border${s}Style`] !== 'none' && !!c && c[3] > 0.05; };
    const boxes = all.filter(e => { const r = e.getBoundingClientRect(); if (r.width < 120 || r.height < 60 || (!e.firstElementChild && e.textContent.trim().length < 20)) return false;
      if (e.matches('table,td,th,img,video,canvas,iframe,pre,code,svg,input,textarea,select,button,a,label,summary,fieldset,dialog') || tappable(e)) return false;
      const st = getComputedStyle(e); return ['Top', 'Right', 'Bottom', 'Left'].every(s => edge(st, s)); });
    const set = new Set(boxes), nested = boxes.filter(e => { for (let a = e.parentElement; a; a = a.parentElement) if (set.has(a)) return true; return false; }), f = [];
    if (nested.length) f.push(`${nested.length} outlined ${nested.length > 1 ? 'boxes sit' : 'box sits'} inside another outlined box (${nested.slice(0, 3).map(label).join(', ')})`);
    if (boxes.length >= 6) f.push(`${boxes.length} containers drawn with an outline (${boxes.slice(0, 4).map(label).join(', ')}…): separate with space or a fill`);
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR89 simple diagrams (proxy): a diagram explains one thing; a generated one labels everything. Reads each
  // inline SVG of 240px or wider that isn't a chart: more than 12 text labels or more than 10 arrows fail.
  // What the test cannot see: diagrams built from HTML boxes, drawn on canvas or shipped as a picture.
  T('DR89', () => { const f = [];
    for (const svg of document.querySelectorAll('svg')) { if (!visible(svg) || svg.getBoundingClientRect().width < 240 || svg.closest('[class*=chart],[class*=plot],[data-chart]') || /chart|plot/i.test(svg.getAttribute('class') || '')) continue;
      const labels = svg.querySelectorAll('text').length, arrows = [...svg.querySelectorAll('path,line,polyline')].filter(s => { const st = getComputedStyle(s); return st.markerEnd !== 'none' || st.markerStart !== 'none'; }).length;
      if (labels > 12 || arrows > 10) f.push(`${label(svg)}: a diagram with ${labels} labels and ${arrows} arrows (keep it to 12 labels and 10 arrows)`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR90 no verbose, redundant text (proxy; DR69 is the label that repeats its headline, and the words themselves
  // are the attention-order skill's job). Three forms a script can measure: the line under the page's headline
  // runs over 30 words; a paragraph under a heading is mostly that heading's own words (60 % or more); one
  // sentence of 6+ words stands on the page twice. What the test cannot see: padding that uses new words.
  T('DR90', () => { const f = [], count = t => (t.trim().match(/\S+/g) || []).length, h1 = all.find(e => e.matches('h1'));
    const lead = h1 && all.find(e => e.matches('p') && (h1.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) && e.getBoundingClientRect().top < innerHeight * 1.5);
    if (lead && count(lead.textContent) > 30) f.push(`the line under the headline runs ${count(lead.textContent)} words ("${lead.textContent.trim().slice(0, 40)}…"): say it in 30 or fewer`);
    for (const h of heads) { const p = h.nextElementSibling; if (!p || !p.matches('p') || !visible(p)) continue; const a = words(p.textContent), b = new Set(words(h.textContent));
      if (b.size >= 2 && a.length >= 2 && a.filter(w => b.has(w)).length / a.length >= 0.6) f.push(`"${p.textContent.trim().slice(0, 50)}" says its heading "${h.textContent.trim().slice(0, 40)}" again`); }
    const said = new Map(); for (const e of textEls) { if (e.closest('[aria-hidden=true],nav,footer,' + SKIP_CODE)) continue;
      for (const s of ownText(e).split(/(?<=[.!?])\s+/)) { const k = s.toLowerCase().replace(/[^a-zà-ÿ0-9 ]/g, '').replace(/\s+/g, ' ').trim(); if (k.split(' ').length >= 6) said.set(k, (said.get(k) || new Set()).add(e)); } }
    for (const [k, es] of said) if (es.size > 1) f.push(`the same sentence stands on the page ${es.size} times: "${k.slice(0, 50)}"`);
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f.slice(0, 20) }; });

  // DR91 no code breadcrumbs: code dressing on things that aren't code ("// features", "~/work", "<Hero />",
  // "[ 01 ]", "init()", "src/app/page.tsx"). Reads short texts outside code elements. Real code belongs in <code>,
  // where this test doesn't look. What the test cannot see: the same dressing inside a picture.
  T('DR91', () => { const f = new Set(), CRUMB = /^(\/\/|\/\*|~\/|\.\/|\$ |>_|❯)|^<\/?[A-Za-z][\w.]*\s*\/?>$|^\{\s*[\w .-]+\s*\}$|^\[\s*[\w .\/-]*[A-Za-z0-9]{2}[\w .\/-]*\s*\]$|^[\w.-]+(\/[\w.-]+)+\.(tsx?|jsx?|py|rs|go|css|json|md|ya?ml|sh)$|^[\w.]+\(\)$|=>/;
    for (const e of textEls) { if (e.closest('sup,' + SKIP_CODE)) continue; const t = ownText(e); if (t && t.length <= 60 && CRUMB.test(t)) f.add(`${label(e)} "${t.slice(0, 40)}": code dressing outside a code block`); }
    return { verdict: f.size ? 'FAIL' : 'PASS', found: [...f].slice(0, 20) }; });

  // DR92 no section numbering: "01", "02", "03" over the sections of a page that isn't a sequence. Reads short
  // texts ("01", "(02)", "03 /", "01 / 04", "02 — Pricing") and numbers set by CSS counters with a leading zero.
  // Fails at two or more: one alone can be a score or a date. Steps in an ordered list are a real sequence and
  // pass, and so do tables and clocks.
  T('DR92', () => { const hit = new Map(), NUM = /^\(?0\d\)?\s*[.:\/|—–-]?$|^0\d\s*[\/|—–-]\s*0?\d{1,2}$|^0\d\s*[.\/|—–:-]\s+\S/;
    for (const e of textEls) { if (e.closest('ol,table,time,' + SKIP_CODE)) continue; const t = ownText(e); if (t.length <= 60 && NUM.test(t)) hit.set(e, t); }
    for (const e of all) { if (e.closest('ol,table')) continue; for (const part of ['::before', '::after']) { const c = getComputedStyle(e, part).content; if (c && c !== 'none' && c !== 'normal' && (/decimal-leading-zero/.test(c) || /^"\(?0\d\)?[.\/]?\s*"$/.test(c))) hit.set(e, c); } }
    const f = [...hit].map(([e, t]) => `${label(e)} "${String(t).slice(0, 30)}"`);
    return f.length >= 2 ? { verdict: 'FAIL', found: [`${f.length} numbered labels (${f.slice(0, 4).join(', ')}): sections aren't steps, and real steps go in an ordered list`] } : { verdict: 'PASS', found: [] }; });

  // DR93 no eyebrows: a small label over every headline ("Features" over "Everything you need"). Takes each h1
  // and h2 and the thing right above it: a line of up to 5 words, set at 60 % of the headline's size or less,
  // within 48px, that can't be tapped. Fails when two or more headlines wear one; a single kicker passes and is
  // named. A boxed one is DR68's, one that repeats the headline DR69's, one in capitals DR97's.
  T('DR93', () => { const f = [];
    for (const h of all.filter(e => e.matches('h1,h2'))) { const hs = px(getComputedStyle(h).fontSize), hr = h.getBoundingClientRect();
      const prev = h.previousElementSibling || (h.parentElement && h.parentElement.firstElementChild === h && h.parentElement.matches('hgroup,header,div') ? h.parentElement.previousElementSibling : null);
      if (!prev || !visible(prev) || prev.matches('h1,h2,h3,h4,nav,time,figure,img,picture,svg,label,ul,ol,form') || tappable(prev) || prev.querySelector('a[href],button,img,video,svg,input')) continue;
      const t = prev.textContent.replace(/\s+/g, ' ').trim(), pr = prev.getBoundingClientRect(), leaf = [prev, ...prev.querySelectorAll('*')].find(x => ownText(x)); if (!leaf || !t || t.length > 40 || t.split(' ').length > 5) continue;
      if (px(getComputedStyle(leaf).fontSize) > hs * 0.6 || hr.top - pr.bottom > 48 || hr.top < pr.bottom - 2 || boxOf(prev, 44) || boxOf(leaf, 44)) continue;
      f.push(`"${t}" above ${label(h)} "${h.textContent.trim().slice(0, 30)}"`); }
    return f.length >= 2 ? { verdict: 'FAIL', found: [`${f.length} headlines wear an eyebrow (${f.slice(0, 4).join('; ')}): let the headline say it`] } : { verdict: 'PASS', found: f.length ? [`one small line above a headline (${f[0]}): a single kicker passes`] : [] }; });

  // DR94 no dithering: pictures reduced to a few flat tones that flip from pixel to pixel (the retro 1-bit look).
  // Reads three 64 x 64 blocks of each picture and canvas of 120px or more at its own resolution: a block with 4
  // tones or fewer where a fifth of the neighbouring pixels differ sharply is dithered. A box named "dither" fails
  // too. What the test cannot see: CSS background pictures, video, pictures from another site (said in the pass
  // line), and dither softened by scaling or compression.
  T('DR94', () => { const f = [], cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d', { willReadFrequently: true }); let unseen = 0;
    for (const e of all) if (/dither/i.test((typeof e.className === 'string' ? e.className : '') + ' ' + e.id)) f.push(`${label(e)} is named as dithered`);
    for (const e of all.filter(e => e.matches('img,canvas'))) { const r = e.getBoundingClientRect(), w = e.naturalWidth || e.width, h = e.naturalHeight || e.height; if (r.width < 120 || r.height < 120 || w < 64 || h < 64) continue;
      let hit = false; try { for (const [u, v] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.7]]) { cx.clearRect(0, 0, 64, 64); cx.drawImage(e, Math.floor((w - 64) * u), Math.floor((h - 64) * v), 64, 64, 0, 0, 64, 64);
          const d = cx.getImageData(0, 0, 64, 64).data, tones = new Set(); let flips = 0;
          for (let i = 0; i < d.length; i += 4) { tones.add((d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | d[i + 2] >> 5); if ((i / 4) % 64 && Math.abs(d[i] + d[i + 1] + d[i + 2] - d[i - 4] - d[i - 3] - d[i - 2]) > 180) flips++; }
          if (tones.size <= 4 && flips / (64 * 63) >= 0.2) hit = true; } } catch { unseen++; continue; }
      if (hit) f.push(`${label(e)}: a dithered picture (a few flat tones, flipping pixel to pixel)`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? [...new Set(f)] : unseen ? [`${unseen} pictures from another site could not be read`] : [] }; });

  // DR95 no ASCII images: a picture drawn in characters. Reads every block that keeps its line breaks (<pre>, or
  // white-space: pre): 3+ lines and 40+ characters, of which 12 or more are box, block or braille characters, or
  // 60 % or more aren't letters or digits. Real code is about a third signs and passes. What the test cannot see:
  // ASCII art rendered on a canvas or shipped as a picture.
  T('DR95', () => { const f = [], told = [];
    for (const e of all) { if (e.matches('textarea,input')) continue; const st = getComputedStyle(e); if (!e.matches('pre') && !/^pre/.test(st.whiteSpace) && st.whiteSpaceCollapse !== 'preserve') continue; if (told.some(t => t.contains(e))) continue;
      const lines = e.textContent.split('\n').filter(l => l.trim()), chars = lines.join('').replace(/\s/g, ''); if (lines.length < 3 || chars.length < 40) continue;
      const drawn = (chars.match(/[─-▟⠀-⣿]/g) || []).length, signs = (chars.match(/[^\p{L}\p{N}]/gu) || []).length / chars.length;
      if (drawn >= 12 || signs >= 0.6) { told.push(e); f.push(`${label(e)}: a picture drawn in characters (${lines.length} lines, ${Math.round(signs * 100)} % signs${drawn ? ', ' + drawn + ' box or block characters' : ''})`); } }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f }; });

  // DR96 few icon tiles (proxy for "squircles"): every feature's icon in a rounded-square tile, the app-icon shape.
  // Counts boxes of 24–96px, about square, with a fill or border and a corner radius of 15–45 % of their side (or
  // corner-shape: squircle), that hold only an icon, an emoji or one or two letters. Three or more fail; the app's
  // own icon, once or twice, passes. Round holders and buttons are left alone. What the test cannot see: tiles
  // inside a picture, and squircles cut with a mask or clip-path.
  T('DR96', () => { const tiles = all.filter(e => { if (e.matches('img,video,canvas,svg,input,button,a') || tappable(e)) return false; const r = e.getBoundingClientRect(); if (r.width < 24 || r.width > 96 || r.width / r.height < 0.85 || r.width / r.height > 1.18) return false;
      const st = getComputedStyle(e), c = rgba(st.backgroundColor); if (!((c && c[3] > 0.05) || /gradient/.test(st.backgroundImage) || px(st.borderTopWidth) >= 1)) return false;
      // Chrome reports every corner as superellipse(n): 1 is the plain round corner, 2 the squircle, more is squarer.
      const shape = st.cornerTopLeftShape || st.cornerShape || '', n = +(shape.match(/superellipse\(([\d.]+)\)/) || [])[1], bent = /squircle/.test(shape) || (n > 1 && n < 10), k = radius(st, r) / r.width;
      if (k < 0.15 || (!bent && k >= 0.45)) return false;
      const t = e.textContent.trim(); return [...t].length <= 2 && !!(t || e.querySelector('svg,img,[class*=icon]')); });
    return tiles.length >= 3 ? { verdict: 'FAIL', found: [`${tiles.length} icons in rounded-square tiles (${tiles.slice(0, 4).map(label).join(', ')}…): the app-icon shape on every feature`] } : { verdict: 'PASS', found: [] }; });

  // DR97 no all-caps subtitles (DR25 only asks that small capitals get air; Al, 15 Nov: spaced capitals are "a
  // typical Claude telltale giveaway"): small labels and subtitles set in capitals. Reads text under 20px with 6+
  // letters that shows in capitals, by text-transform or typed that way. Big display headlines, buttons, links,
  // navigation, table headers and <abbr> are left alone. What the test cannot see: capitals inside a picture.
  T('DR97', () => { const f = new Set();
    for (const e of textEls) { if (tappable(e) || e.closest('nav,abbr,th,' + SKIP_CODE)) continue; const t = ownText(e), st = getComputedStyle(e); if ((t.match(/\p{L}/gu) || []).length < 6 || px(st.fontSize) >= 20) continue;
      if (st.textTransform === 'uppercase' || (t === t.toUpperCase() && t !== t.toLowerCase())) f.add(`${label(e)} "${t.slice(0, 30)}" in capitals at ${Math.round(px(st.fontSize))}px`); }
    return { verdict: f.size ? 'FAIL' : 'PASS', found: [...f].slice(0, 20) }; });

  // DR98 no gradient backgrounds (DR4 checks how a gradient is mixed, DR79 gradient-filled text): the purple-to-blue
  // wash behind a page or a section. Reads the page and every box 60 % of the screen wide and 300px high or more:
  // a gradient with two stops (over 15 % opaque) more than 0.12 apart in OKLab fails. A shift within one colour, a
  // glow (one colour fading to nothing) and a scrim over a picture or video pass. What the test cannot see:
  // gradients in pictures, and blurred colour blobs (glows are Al's own; DR58 checks them).
  T('DR98', () => { const f = [], lab = c => { const o = oklch(c), h = o.H * Math.PI / 180; return [o.L, o.C * Math.cos(h), o.C * Math.sin(h)]; };
    const media = all.filter(e => e.matches('img,video,canvas,iframe')).map(e => e.getBoundingClientRect());
    for (const e of [document.documentElement, document.body, ...all]) { const r = e.getBoundingClientRect(); if (r.width < innerWidth * 0.6 || r.height < 300) continue; const bg = getComputedStyle(e).backgroundImage; if (!/gradient\(/.test(bg) || /url\(/.test(bg)) continue;
      const covered = media.reduce((s, m) => s + Math.max(0, Math.min(m.right, r.right) - Math.max(m.left, r.left)) * Math.max(0, Math.min(m.bottom, r.bottom) - Math.max(m.top, r.top)), 0); if (covered > r.width * r.height * 0.5) continue;
      const stops = colours(bg).map(rgba).filter(c => c && c[3] > 0.15).map(lab); let far = 0;
      for (const a of stops) for (const b of stops) far = Math.max(far, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      if (far > 0.12) f.push(`${label(e)} (${Math.round(r.width)} x ${Math.round(r.height)}): a gradient for a background, its colours ${far.toFixed(2)} apart in OKLab`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: f.slice(0, 20) }; });

  // DR99 no periods in titles: a headline is not a sentence in a paragraph ("Ship faster." "Built for teams.").
  // Reads h1–h4: fails when the text ends with a full stop, or when the headline's last thing is a small round
  // filled dot (a period drawn as a shape). "?", "!", "…" and an abbreviation ("Inc.") pass.
  T('DR99', () => { const f = [], ABBR = /\b(inc|co|ltd|etc|jr|sr|vs|no|st|b\.v|n\.v|a\.m|p\.m)\.$/i;
    for (const h of all.filter(e => e.matches('h1,h2,h3,h4,.display,[role=heading]'))) { const t = h.textContent.replace(/\s+/g, ' ').trim(); if (!t) continue;
      if (/[^.]\.$/.test(t) && !ABBR.test(t)) { f.push(`${label(h)} "${t.slice(-40)}": ends with a period`); continue; }
      const last = h.lastElementChild; if (!last || last.textContent.trim() || (last.nextSibling && last.nextSibling.textContent.trim())) continue;
      const r = last.getBoundingClientRect(), st = getComputedStyle(last), c = rgba(st.backgroundColor);
      if (r.width >= 2 && r.width <= px(getComputedStyle(h).fontSize) * 0.35 && Math.abs(r.width - r.height) <= 1.5 && c && c[3] > 0.5 && radius(st, r) >= r.width * 0.45) f.push(`${label(h)} "${t.slice(-40)}": ends with a drawn dot (a period in shape)`); }
    return { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)].slice(0, 20) }; });
  return out;
};

// Runs in the page before any of its own scripts: logs every animation and transition as it starts (with its
// keyframes), counts View Transitions, and sums layout shift. DR24, DR32, DR38, DR46, DR53, DR54 read it.
const INIT = () => {
  window.__cls = 0; try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch {}
  window.__anims = [];
  const rec = (el, a, kind) => { try { const t = a.effect.getTiming(), kf = a.effect.getKeyframes();
    window.__anims.push({ el, kind, name: a.animationName || a.transitionProperty || a.id || '', start: performance.now() + (kind === 'css-animation' ? 0 : (t.delay || 0)), kf, easing: t.easing, iterations: t.iterations, duration: t.duration,
      props: [...new Set(kf.flatMap(k => Object.keys(k)).filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)))] }); } catch {} };
  document.addEventListener('animationstart', e => { for (const a of e.target.getAnimations()) if (a.animationName === e.animationName) rec(e.target, a, 'css-animation'); }, true);
  document.addEventListener('transitionrun', e => { for (const a of e.target.getAnimations()) if (a.transitionProperty === e.propertyName) rec(e.target, a, 'css-transition'); }, true);
  const animate = Element.prototype.animate; Element.prototype.animate = function (...args) { const a = animate.apply(this, args); rec(this, a, 'waapi'); return a; };
  window.__vt = 0; if (document.startViewTransition) { const vt = document.startViewTransition.bind(document); document.startViewTransition = (...a) => { window.__vt++; return vt(...a); }; }
};

// Reads the animation log after the page has loaded and been scrolled top to bottom.
const ANIM = () => {
  const out = {}, MOTION = /^(transform|translate|scale|rotate|opacity|clip-path|filter|offset-distance)$/;
  const label = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const log = window.__anims.filter(a => a.props.some(p => MOTION.test(p)));
  // Overshoot: a cubic-bezier with a y outside 0..1, or a linear() spring that passes 1 or 0.
  const overshoots = e => { if (!e) return false; for (const m of e.matchAll(/cubic-bezier\(([^)]*)\)/g)) { const [, y1, , y2] = m[1].split(',').map(Number); if (y1 < 0 || y1 > 1 || y2 < 0 || y2 > 1) return true; }
    for (const m of e.matchAll(/linear\(([^)]*)\)/g)) if (m[1].split(',').some(s => { const v = parseFloat(s); return v > 1.001 || v < -0.001; })) return true; return false; };
  // DR32 stagger: 3+ siblings that make an entrance start one after another (20–150 ms apart), not all in the same
  // frame. Real measurement from animationstart/transitionrun times. Cannot see: motion tweened by JS writing
  // inline styles every frame (GSAP, rAF), and entrances that happened before the page was loaded.
  { const byParent = new Map(); for (const a of log) { if (a.iterations === Infinity || !a.el.parentElement) continue; const p = a.el.parentElement;
      if (!byParent.has(p)) byParent.set(p, new Map()); const m = byParent.get(p); if (!m.has(a.el) || m.get(a.el) > a.start) m.set(a.el, a.start); }
    const f = []; for (const [p, m] of byParent) { const s = [...m.values()].sort((a, b) => a - b); if (s.length < 3) continue; const burst = s.filter(t => t - s[0] < 1500); if (burst.length < 3) continue;
      if (burst.at(-1) - burst[0] < 16) f.push(`${burst.length} children of ${label(p)} start moving in the same frame`); }
    out.DR32 = { verdict: f.length ? 'FAIL' : 'PASS', found: f }; }
  // DR53 moving in arcs: something that travels on both axes (over 24 px each) follows a curve, not a ruler line.
  // Real measurement on the keyframes: the translate of every pose, checked for lying on one straight line. A parent
  // moving x and a child moving y (the usual arc trick) show as two one-axis moves and pass. Cannot see: JS motion.
  { const f = []; const pt = (k, prop) => { const v = k[prop]; if (!v || v === 'none') return null; try { if (prop === 'translate') { const [x = '0', y = '0'] = v.split(/\s+/); return /%/.test(v) ? null : [parseFloat(x), parseFloat(y)]; } const m = new DOMMatrixReadOnly(v); return [m.m41, m.m42]; } catch { return null; } };
    for (const a of log) for (const prop of ['transform', 'translate']) { if (!a.props.includes(prop)) continue; const P = a.kf.map(k => pt(k, prop)).filter(Boolean); if (P.length < 2) continue;
      const [x0, y0] = P[0], [x1, y1] = P.at(-1), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (Math.abs(dx) < 24 || Math.abs(dy) < 24) continue;
      const off = Math.max(...P.map(([x, y]) => Math.abs((x - x0) * dy - (y - y0) * dx) / L)); if (off < Math.max(2, 0.03 * L)) f.push(`${label(a.el)} moves ${Math.round(dx)},${Math.round(dy)}px in a straight line`); }
    out.DR53 = { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; }
  // DR54 pose to pose (proxy): a motion with 3+ key poses eases into and out of each pose. All-linear segments read
  // as a slideshow, not posed motion. What the test cannot see: whether the poses themselves are well chosen.
  { const f = []; for (const a of log) { if (a.kf.length < 3 || a.iterations === Infinity) continue; const segs = a.kf.slice(0, -1).map(k => k.easing || 'linear');
      if (segs.every(e => e === 'linear') && (a.easing || 'linear') === 'linear') f.push(`${label(a.el)} runs ${a.kf.length} poses all linear (${a.name || a.kind})`); }
    out.DR54 = { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)] }; }
  // DR46 anticipation and follow-through: a page that moves has at least one motion that overshoots and settles
  // (spring-like curve, or a pose that passes the end). Fails when 3+ things move and none overshoots.
  // Cannot see: overshoot done in JS physics (rAF springs) that writes inline styles.
  { const css = [...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules].map(r => r.cssText); } catch { return []; } }).join('\n');
    const scale = v => { try { return v && v !== 'none' ? new DOMMatrixReadOnly(v).a : 1; } catch { return 1; } };
    const passes = a => a.kf.length > 2 && a.props.includes('transform') && (() => { const s = a.kf.map(k => scale(k.transform)), end = s.at(-1); return s.slice(1, -1).some(v => (v - end) * (s[0] - end) < -0.0001); })();
    const moving = log.filter(a => a.props.some(p => /transform|translate|scale|rotate/.test(p)));
    const spring = log.some(a => overshoots(a.easing) || a.kf.some(k => overshoots(k.easing)) || passes(a)) || overshoots(css);
    out.DR46 = { verdict: moving.length >= 3 && !spring ? 'FAIL' : 'PASS', found: moving.length >= 3 && !spring ? [`${moving.length} things move, none overshoots and settles`] : [] }; }

  // Every style rule in the page's own sheets, media queries included (cross-origin sheets can't be read).
  const rules = []; const walk = list => { for (const r of list) { if (r.cssRules && !(r instanceof CSSKeyframesRule)) walk(r.cssRules); rules.push(r); } };
  for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch {} }
  const scaleOf = k => { if (k.scale && k.scale !== 'none') return parseFloat(k.scale); if (k.transform && k.transform !== 'none') { try { const m = new DOMMatrixReadOnly(k.transform); return Math.hypot(m.a, m.b); } catch {} } return null; };
  // DR59 scale from 0.97 (Al's animation hacks, 17 Nov): an entrance that grows from scale(0) looks like a cartoon;
  // things appear from just under full size (0.9 to 1) with a fade. A press shrinks to about 0.97, never below 0.9.
  // Real: reads the first and last pose of every animation and transition that ran, and :active rules.
  // Cannot see: JS that writes scale every frame; elements under 24px (dots, sparks) are skipped on purpose.
  { const f = []; for (const a of window.__anims) { if (a.iterations === Infinity || !a.el.isConnected) continue; const r = a.el.getBoundingClientRect(); if (r.width < 24 || r.height < 24) continue;
      const s0 = scaleOf(a.kf[0] || {}), s1 = scaleOf(a.kf.at(-1) || {}); if (s0 !== null && s0 < 0.9 && (s1 === null || s1 >= 0.95)) f.push(`${label(a.el)} grows in from scale(${+s0.toFixed(2)})`); }
    for (const r of rules) if (r.selectorText && /:active/.test(r.selectorText) && r.style) { const s = scaleOf({ scale: r.style.scale, transform: r.style.transform }); if (s !== null && s < 0.9) f.push(`${r.selectorText.slice(0, 40)} shrinks to scale(${+s.toFixed(2)}) when pressed`); }
    out.DR59 = { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)].slice(0, 20) }; }
  // DR63 transform, not left: moving things with left/top/right/bottom/margin makes the browser redo the layout every
  // frame (it stutters); transform and translate don't. Real: the animations that ran plus every transition and
  // @keyframes rule in the page's CSS. Width/height are allowed (DR62 wants smooth heights).
  { const BAD = /^(left|top|right|bottom|inset|margin|margin-(left|top|right|bottom)|marginLeft|marginTop|marginRight|marginBottom)$/; const f = [];
    for (const a of window.__anims) { const p = a.props.find(x => BAD.test(x)); if (p) f.push(`${label(a.el)} animates ${p}`); }
    for (const r of rules) { if (r instanceof CSSKeyframesRule) { for (const k of r.cssRules) for (const p of k.style) if (BAD.test(p)) { f.push(`@keyframes ${r.name} moves ${p}`); break; } }
      else if (r.style && r.style.transitionProperty) { const p = r.style.transitionProperty.split(',').map(s => s.trim()).find(x => BAD.test(x)); if (p) f.push(`${(r.selectorText || '').slice(0, 40)} transitions ${p}`); } }
    out.DR63 = { verdict: f.length ? 'FAIL' : 'PASS', found: [...new Set(f)].slice(0, 20) }; }
  // DR64 instant theme switch, the static half: a transition on every element (* or html *, body *) makes a theme
  // switch fade the whole page through muddy in-between colours. The tap half runs in check().
  { const f = []; for (const r of rules) { if (!r.selectorText || !r.style) continue;
      if (!r.selectorText.split(',').some(s => /^\s*(\*|html \*|body \*|:root \*|\*::before|\*::after)\s*$/.test(s))) continue;
      const tp = r.style.transitionProperty, td = r.style.transitionDuration; if (!tp || !td || td.split(',').every(d => parseFloat(d) === 0)) continue;
      if (/\b(all|color|background|background-color|border-color|fill)\b/.test(tp)) f.push(`${r.selectorText.slice(0, 30)} gives every element a colour transition (${tp.slice(0, 40)})`); }
    out.DR64 = { verdict: f.length ? 'FAIL' : 'PASS', found: f }; }
  return out;
};

export const NAMES = {
  DR1: 'Concentric radius', DR2: 'Alpha borders', DR3: 'OKLCH palettes', DR4: 'OKLCH gradients', DR5: 'Matched icon weight',
  DR6: 'Masked edges', DR7: 'Blurred icon swaps', DR8: 'Dark-mode depth', DR9: 'Dynamic viewport', DR10: 'Multiply blending',
  DR11: 'No AI-default fonts', DR12: 'Curly quotes', DR13: 'Underline offset', DR14: 'Fluid type', DR15: 'Auto hyphenation',
  DR16: 'Small-caps acronyms', DR17: 'Big hit areas (Fitts)', DR18: 'Few choices (Hick, Miller)', DR19: 'Snappy timing (Doherty)', DR20: 'Slow in, slow out',
  DR21: 'Kerning', DR22: 'Optical centre', DR23: 'Tabular numbers', DR24: 'Layout shift', DR25: 'Tracking', DR26: 'Optimistic update',
  DR27: 'x-height', DR28: 'Leading', DR29: 'Origin-aware animation', DR30: 'No widows', DR31: 'Safe area', DR32: 'Stagger',
  DR33: 'Line length', DR34: 'Affordance (pointer)', DR35: 'Combobox labelled', DR36: 'Interruptible animation', DR37: 'One loud action (staging)',
  DR38: 'Shared element transitions', DR39: 'Reserved bold width', DR40: 'Press feedback',
  DR41: 'Forgiving input (Postel)', DR42: 'Logo top-left home (Jakob)', DR43: 'Main action on first screen', DR44: 'Superscript spacing',
  DR45: 'Line-clamped titles', DR46: 'Anticipation and follow-through',
  DR47: 'Nothing overlaps', DR48: 'Nothing cut off', DR49: 'Room between tap targets', DR50: 'Spacing on a 4px scale',
  DR51: 'Text-box trim', DR52: 'Middle truncation', DR53: 'Moving in arcs', DR54: 'Pose to pose', DR55: 'Secondary action',
  DR56: 'Solid 3D drawing (one light)', DR57: 'Overall appeal (few radii, sizes, colours)', DR58: 'Glows not cut off',
  DR59: 'Scale from 0.97', DR60: 'Shake on error', DR61: 'Directional slides', DR62: 'Smooth height: auto', DR63: 'Transform, not left',
  DR64: 'Instant theme switch', DR65: 'Tooltip skip delay', DR66: 'Velocity springs', DR67: 'Rubber banding',
  DR68: 'No filler badges', DR69: 'No redundant labels', DR70: 'No random italics', DR71: 'Mono only where needed', DR72: 'Shows the product',
  DR73: 'Main feature is bigger', DR74: 'Grouped with spacing', DR75: 'Specific headlines', DR76: 'The CTA stands out', DR77: 'An accent colour',
  DR78: 'One icon style', DR79: 'No embellishments', DR80: 'Text contrast (WCAG AA)', DR81: 'Balanced headline wrap', DR82: 'Loading states',
  DR83: 'Few tags and pills', DR84: 'No tight tracking', DR85: 'No over-detailed mock UI', DR86: 'Few dividers', DR87: 'Few opacities of one colour',
  DR88: 'Few outlined containers', DR89: 'Simple diagrams', DR90: 'No verbose, redundant text', DR91: 'No code breadcrumbs', DR92: 'No section numbering',
  DR93: 'No eyebrows', DR94: 'No dithering', DR95: 'No ASCII images', DR96: 'Few icon tiles (squircles)', DR97: 'No all-caps subtitles',
  DR98: 'No gradient backgrounds', DR99: 'No periods in titles',
  DR100: 'Grows out, shrinks back', DR101: 'Nothing above the top bar'
};

const err = e => ({ verdict: 'LOOK', found: ['test error: ' + String(e.message || e).split('\n')[0]] });
const raf = () => new Promise(r => requestAnimationFrame(r));   // used inside page functions only (serialised)

/**
 * check(browser, url, { phone, only }) -> { DR1: { verdict, found }, ... }
 * Opens the page, runs the static points, scrolls it once, then the points that need a real hover, press, tap,
 * typing or a slowed network. `only` (a list of ids) skips the slow interaction tests nobody asked for.
 * Safety: no request other than a GET ever leaves the browser. They get a fake empty "200 {}" answer instead of
 * failing, so the page shows what it does after a real save (an aborted save made pages run their error path, and
 * the swipe page's error reset was judged a 116px jump by DR66).
 */
export async function check(browser, url, { phone = false, only = null } = {}) {
  const want = id => !only || only.includes(id);
  const ctx = await browser.newContext({ viewport: phone ? { width: 402, height: 874 } : { width: 1440, height: 900 }, deviceScaleFactor: phone ? 3 : 1, serviceWorkers: 'block' });
  let held = false;   // DR26, DR82: while true, every request waits 2 s and is then dropped (never reaches the server)
  await ctx.route('**/*', async r => { if (held) { await new Promise(s => setTimeout(s, 2000)); return r.abort().catch(() => {}); }
    if (r.request().method() !== 'GET') return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); return r.continue(); });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage(); page.on('dialog', d => d.dismiss().catch(() => {}));
  const H = phone ? 874 : 900;
  const fresh = async () => { await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => page.goto(url, { waitUntil: 'load' })); await page.waitForTimeout(800); };
  const res = {};
  try {
    await fresh();
    Object.assign(res, await page.evaluate(PAGE));
    const cls = await page.evaluate(() => window.__cls || 0);
    res.DR24 = { verdict: cls > 0.1 ? 'FAIL' : 'PASS', found: cls > 0.1 ? [`layout shift ${cls.toFixed(3)} (keep under 0.1)`] : [] };
    // Scroll top to bottom once so scroll-triggered entrances run, then read the animation log.
    await page.evaluate(async () => { const raf = () => new Promise(r => setTimeout(r, 120)); for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.7) { scrollTo(0, y); await raf(); } await new Promise(r => setTimeout(r, 700)); scrollTo(0, 0); await raf(); });
    Object.assign(res, await page.evaluate(ANIM));
    // DR58 again after the scroll: many glows only switch on when their section scrolls in (Fastr's medals get theirs
    // from a reveal class, and the first read passed while the glow was off). The worse of the two reads counts.
    // DR80 too: text in a section that fades in on scroll can't be judged before it has (the first read skips it).
    if (want('DR58') || want('DR80')) try { await page.waitForTimeout(1200); const again = await page.evaluate(PAGE);
      for (const id of ['DR58', 'DR80']) { const a = again[id]; if (!a) continue;
        if (a.verdict === 'FAIL') res[id] = { verdict: 'FAIL', found: [...new Set([...(res[id]?.verdict === 'FAIL' ? res[id].found : []), ...a.found])] };
        else if (id === 'DR80' && res.DR80?.verdict === 'PASS') res.DR80 = a; }   // both passed: keep the later count, it judged the faded-in text too
    } catch {}

    // DR39 reserved bold width: hovering a link or tab must not move what sits next to it.
    if (want('DR39')) try { const f = [];
      for (const h of (await page.$$('nav a, header a, [role=tab]')).slice(0, 10)) {
        const before = await h.evaluate(e => { const n = e.nextElementSibling; return n ? n.getBoundingClientRect().left : null; });
        if (before === null || !(await h.isVisible())) continue; await h.hover(); await page.waitForTimeout(150);
        const after = await h.evaluate(e => e.nextElementSibling.getBoundingClientRect().left);
        if (Math.abs(after - before) > 1) f.push(`${await h.evaluate(e => e.textContent.trim().slice(0, 30))} moves its neighbour ${Math.round(after - before)}px on hover`); }
      await page.mouse.move(0, 0); res.DR39 = { verdict: f.length ? 'FAIL' : 'PASS', found: f };
    } catch (e) { res.DR39 = err(e); }

    // DR40 press feedback (exaggerated feedback, squash and stretch): pressing a button changes it within 100 ms.
    if (want('DR40')) try { const f = [];
      // By index, not by handle: a press can change the page. A menu that opens on press then covers every other
      // button, and the next one was reported as "doesn't react" while a person could not even reach it (99six,
      // 2026-11-28). A button that something else lies over gets a fresh page first; one still covered is skipped.
      const SEL40 = 'button, .btn, [role=button]';
      const coveredAt = e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(t && (t === e || e.contains(t) || t.contains(e))); };
      for (let bi = 0; bi < 8; bi++) { let b = (await page.$$(SEL40))[bi]; if (!b) break;
        if (await b.isVisible() && await b.evaluate(coveredAt)) { await fresh(); b = (await page.$$(SEL40))[bi]; if (!b || (await b.isVisible() && await b.evaluate(coveredAt))) continue; }
        if (!(await b.isVisible())) continue; const box = await b.boundingBox(); if (!box || box.y < 0 || box.y > H) continue;
        if (await b.evaluate(e => e.matches(':disabled, [aria-disabled=true]'))) continue;   // a disabled button rightly doesn't react
        const look = () => b.evaluate(e => { const s = getComputedStyle(e); return [s.transform, s.backgroundColor, s.boxShadow, s.opacity].join('|'); });
        const before = await look(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(100);
        const during = await look(); await page.mouse.move(0, 0); await page.mouse.up();
        if (during === before) f.push(`${await b.evaluate(e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30))} doesn't react when pressed`); }
      res.DR40 = { verdict: f.length ? 'FAIL' : 'PASS', found: f };
    } catch (e) { res.DR40 = err(e); }

    // DR55 secondary action: when a button or card with an icon reacts to hover, a second thing moves with it (the
    // icon nudges, or the lift brings a bigger shadow). Real hover; compares computed transform, shadow, opacity and
    // colour of the element and its children before and after. Proxy part: "a second thing changed" stands in for
    // "the secondary action supports the main one". Cannot see: secondary motion painted in canvas or video.
    if (want('DR55')) try { const f = [];
      for (const b of (await page.$$('a, button, [role=button], .card')).slice(0, 60)) {
        const ok = await b.evaluate(e => { const r = e.getBoundingClientRect(); return !!e.querySelector('svg,img,[class*=icon],[class*=arrow]') && r.width > 8 && r.height > 8 && r.top >= 0 && r.bottom <= innerHeight; }); if (!ok) continue;
        const snap = () => b.evaluate(e => [e, ...[...e.querySelectorAll('*')].slice(0, 30)].map(x => { const s = getComputedStyle(x); return [s.transform, s.boxShadow, s.opacity, s.backgroundColor, s.color, s.translate, s.scale, s.rotate].join('|'); }));
        const s0 = await snap(); await b.hover({ force: true, timeout: 2000 }).catch(() => {}); await page.waitForTimeout(350); const s1 = await snap(); await page.mouse.move(0, 0); await page.waitForTimeout(50);
        const self = s0[0] !== s1[0]; if (!self && s0.every((v, i) => v === s1[i])) continue;   // doesn't react to hover: DR40's business
        const kid = s0.slice(1).some((v, i) => v !== s1[i + 1]); const [a, c] = [s0[0].split('|'), s1[0].split('|')]; const liftAndShadow = (a[0] !== c[0] || a[5] !== c[5]) && a[1] !== c[1];
        if (!kid && !liftAndShadow) f.push(`${await b.evaluate(e => (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30))} reacts to hover alone, its icon stays still`);
        if (f.length >= 6) break; }
      res.DR55 = { verdict: f.length ? 'FAIL' : 'PASS', found: f };
    } catch (e) { res.DR55 = err(e); }

    // DR41 forgiving input (Postel's law): an email typed with spaces and capitals is still accepted.
    if (want('DR41')) try { const em = await page.$('input[type=email]');
      if (!em || !(await em.isVisible())) res.DR41 = { verdict: 'PASS', found: [] };
      else { await em.fill(' Me@Mail.COM '); const ok = await em.evaluate(e => e.checkValidity()); await em.fill('');
        res.DR41 = { verdict: ok ? 'PASS' : 'FAIL', found: ok ? [] : ['the email field refuses " Me@Mail.COM "'] }; }
    } catch (e) { res.DR41 = err(e); }

    // Tappable things that are safe to tap: not a submit, not a link to another page.
    const tappables = sel => page.$$eval(sel, (els) => els.map((e, i) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      const sub = e.matches('[type=submit]') || (e.tagName === 'BUTTON' && e.closest('form') && e.getAttribute('type') !== 'button');
      const away = e.tagName === 'A' && !/^#/.test(e.getAttribute('href') || '');
      return !sub && !away && r.width > 4 && r.height > 4 && s.visibility !== 'hidden' && s.display !== 'none' ? i : -1; }).filter(i => i >= 0));
    const nth = async (sel, i) => (await page.$$(sel))[i];

    // DR7 blurred icon swaps: an icon that changes on tap (Copy -> Copied, play -> pause) cross-fades through a
    // short blur instead of jumping. Real tap; samples the computed filter of the button and its children every frame
    // for 500 ms and the getAnimations() keyframes, and compares which icon is showing before and after.
    // Cannot see: icons drawn on canvas, swaps that happen after a network reply.
    if (want('DR7')) try { const f = []; let n = 0; const sel = 'button, [role=button]';
      for (const i of (await tappables(sel)).slice(0, 12)) { const b = await nth(sel, i); if (!b) continue;
        const o = await b.evaluate(async e => { if (!e.querySelector('svg,img')) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const raf = () => new Promise(r => requestAnimationFrame(r)); await raf();
          const vis = x => { const s = getComputedStyle(x), r = x.getBoundingClientRect(); return r.width > 0 && s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.5; };
          const sig = () => [...e.querySelectorAll('svg,img')].filter(vis).map(x => x.tagName === 'IMG' ? x.currentSrc : x.innerHTML.replace(/\s+/g, '').slice(0, 300)).join('#');
          const blurNow = () => { let b = 0; for (const x of [e, ...e.querySelectorAll('*')]) { const m = getComputedStyle(x).filter.match(/blur\(([\d.]+)px\)/); if (m) b = Math.max(b, +m[1]); }
            for (const a of e.getAnimations({ subtree: true })) for (const k of a.effect?.getKeyframes?.() || []) { const m = String(k.filter || '').match(/blur\(([\d.]+)px/); if (m) b = Math.max(b, +m[1]); } return b; };
          const s0 = sig(); let blur = 0; e.click(); const t0 = performance.now(); while (performance.now() - t0 < 500) { await raf(); blur = Math.max(blur, blurNow()); }
          return { swapped: s0 !== sig(), blur, name: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30) }; }).catch(() => null);
        if (o && o.swapped) n++; if (o && o.swapped && o.blur < 0.5) f.push(`${o.name || 'icon button'} swaps its icon with no blur`); }
      res.DR7 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : [`${n} icon swaps found`] }; await fresh();
    } catch (e) { res.DR7 = err(e); }

    // DR36 interruptible animation: tap a toggle, tap it again mid-way: the motion turns back from where it is, at
    // once and without a jump. Real taps; samples the moving element's box and opacity every frame.
    // Fails on a snap (one frame moves far more than any frame before) or on finishing first (keeps going >120 ms).
    // Cannot see: JS animations that start more than 8 frames after the tap, motion inside canvas.
    if (want('DR36')) try { const f = []; let n = 0; const sel = '[aria-expanded], [aria-pressed], summary, button, [role=button], [role=switch]';
      for (const i of (await tappables(sel)).slice(0, 10)) { const b = await nth(sel, i); if (!b) continue;
        const o = await b.evaluate(async e => { e.scrollIntoView({ block: 'center', behavior: 'instant' }); const raf = () => new Promise(r => requestAnimationFrame(r)); await raf();
          const st = () => [...e.attributes].filter(x => /^(class|aria-|data-state|open)/.test(x.name)).map(x => x.name + "=" + x.value).join(" ");
          // let motion the scroll itself started (a header turning solid) finish first, so it is not taken for the toggle
          for (let w = 0; w < 90 && document.getAnimations().some(a => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity); w++) await raf();
          const s0 = st(), before = new Set(document.getAnimations());
          // only motion the tap is about: the toggle itself, its parts, what it controls, or the panel right after it
          const ctl = document.getElementById(e.getAttribute("aria-controls") || ""), nx = e.nextElementSibling;
          const related = t => !!t && (e.contains(t) || t.contains(e) || (ctl && ctl.contains(t)) || (nx && nx.contains(t))); e.click(); let an = [];
          for (let k = 0; k < 8 && !an.length; k++) { await raf(); an = document.getAnimations().filter(a => !before.has(a) && related(a.effect?.target) && a.playState === 'running' && a.effect?.target && a.effect.getComputedTiming().duration >= 150 && a.effect.getComputedTiming().duration <= 1000 && a.effect.getComputedTiming().iterations !== Infinity); }
          if (!an.length) { return null; }
          const a = an.sort((x, y) => y.effect.getComputedTiming().duration - x.effect.getComputedTiming().duration)[0], tg = a.effect.target, dur = a.effect.getComputedTiming().duration;
          const val = () => { const r = tg.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, +getComputedStyle(tg).opacity * 100]; };
          const s1 = st(); const f1 = [val()]; let t0 = performance.now(); while (performance.now() - t0 < dur * 0.4) { await raf(); f1.push(val()); }
          e.click(); const f2 = []; t0 = performance.now(); while (performance.now() - t0 < Math.min(dur, 500)) { await raf(); f2.push({ t: performance.now() - t0, v: val() }); }
          return { what: (a.animationName || a.transitionProperty) + " on " + tg.tagName.toLowerCase(), f1, f2, toggle: s0 !== s1 && st() === s0, name: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30) }; }).catch(() => null);
        if (!o || !o.toggle || o.f1.length < 3) continue; n++;
        const k = [0, 1, 2, 3, 4].sort((x, y) => Math.abs(o.f1.at(-1)[y] - o.f1[0][y]) - Math.abs(o.f1.at(-1)[x] - o.f1[0][x]))[0];
        const v0 = o.f1[0][k], v1 = o.f1.at(-1)[k], dir = Math.sign(v1 - v0); if (Math.abs(v1 - v0) < 2) continue;
        const step1 = Math.max(...o.f1.slice(1).map((v, j) => Math.abs(v[k] - o.f1[j][k])));
        const seq = [v1, ...o.f2.map(x => x.v[k])], step2 = Math.max(...seq.slice(1).map((v, j) => Math.abs(v - seq[j])));
        const back = o.f2.find(x => dir * (x.v[k] - v1) < -1), ahead = o.f2.filter(x => x.t < 120).some(x => dir * (x.v[k] - v1) > 2);
        if (step2 > Math.max(4, 2.5 * step1)) f.push(`${o.name || 'toggle'} snaps when tapped again mid-way (${o.what}: ${Math.round(step2)} in one frame)`);
        else if (!back || back.t > 120 || ahead) f.push(`${o.name || 'toggle'} finishes its motion before it turns back (${o.what}, ${["x", "y", "width", "height", "opacity"][k]})`); }
      res.DR36 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : [`${n} toggles with motion found`] }; await fresh();
    } catch (e) { res.DR36 = err(e); }

    // DR38 shared element transitions: tapping a card or thumbnail that opens a bigger view moves that picture or
    // title into its new place (View Transitions, view-transition-name, or a FLIP animation) instead of cutting to it.
    // Real tap; looks for a newly shown element with the same image or text, and whether it travelled.
    // Cannot see: transitions into a new page load (cross-document view transitions).
    if (want('DR38')) try { const f = []; let n = 0; const sel = 'button, [role=button], a[href^="#"], [aria-haspopup], [aria-controls], [data-open], .card';
      for (const i of (await tappables(sel)).slice(0, 12)) { const b = await nth(sel, i); if (!b) continue;
        const o = await b.evaluate(async e => { const img = e.querySelector('img'); const key = img ? img.currentSrc : (e.querySelector('h1,h2,h3,h4,figcaption') || {}).textContent?.trim(); if (!key) return null;
          e.scrollIntoView({ block: 'center', behavior: 'instant' }); const raf = () => new Promise(r => requestAnimationFrame(r)); await raf();
          const vis = x => { const s = getComputedStyle(x), r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05; };
          const matches = () => [...document.querySelectorAll(img ? 'img' : 'h1,h2,h3,h4,figcaption,p')].filter(x => !e.contains(x) && (img ? x.currentSrc === key : x.textContent.trim() === key));
          const was = new Set(matches().filter(vis)); const old = (img || e).getBoundingClientRect(); const vt0 = window.__vt; const before = new Set(document.getAnimations());
          e.click(); const seen = []; let el = null, moved = false; const t0 = performance.now();
          while (performance.now() - t0 < 700) { await raf(); el = el || matches().find(x => vis(x) && !was.has(x)); if (el) seen.push(JSON.stringify(el.getBoundingClientRect())); }
          if (!el) return null; const fin = el.getBoundingClientRect();
          if (Math.hypot(fin.x - old.x, fin.y - old.y) < 40 && fin.width / old.width < 1.3) return null;
          moved = window.__vt > vt0 || getComputedStyle(el).viewTransitionName !== 'none' || new Set(seen).size >= 3 || document.getAnimations().some(a => !before.has(a) && a.effect?.target && (a.effect.target.contains(el) || el.contains(a.effect.target)) && a.effect.getKeyframes().some(k => k.transform && k.transform !== 'none'));
          return { moved, name: e.getAttribute('aria-label') || (img?.alt) || (/^data:/.test(key) ? 'inline image' : key.split('/').pop().slice(-30)) }; }).catch(() => null);
        if (o) n++; if (o && !o.moved) f.push(`${o.name} cuts to its bigger view with no shared move`);
        if (page.url().split('#')[0] !== url.split('#')[0]) await fresh(); }
      res.DR38 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : [`${n} taps that open a bigger view found`] }; await fresh();
    } catch (e) { res.DR38 = err(e); }

    // DR100 grows out, shrinks back (Al, 20 Nov: "the profile should grow out, never just pop into view cause then
    // the viewer has to search for their place again"): a thing that opens from a tap grows out of what was tapped,
    // and on close shrinks back into it. Real tap; logs the box of everything newly shown every frame for 800 ms
    // (and of each View Transition group), then closes it (Escape, a close button, or the toggle) and logs again.
    // "Grew out of the tap": the first box seen is under 60 % of the open one, and the straight line from the open
    // box through that first box reaches the tapped thing (about its place and size). Close is the same, backwards.
    // A menu or popover that sits against its button only has to move (grow there, shrink away), from any start size.
    // Left alone: a tap that scrolls the page, an accordion panel (DR62), a swap where something of the same
    // place went away (tabs, slides: DR61), anything under 160 x 100 (toasts, tooltips).
    // Cannot see: a view that opens as a new page load, opens on hover, or shows up later than 800 ms after the tap.
    if (want('DR100')) try { const f = []; let n = 0; const sel = 'button, [role=button], a[href^="#"], [aria-haspopup], [aria-controls], [data-open], .card';
      for (const i of (await tappables(sel)).slice(0, 12)) { const b = await nth(sel, i); if (!b) continue;
        const o = await b.evaluate(async e => { if (e.matches('[role=tab], summary')) return null;
          e.scrollIntoView({ block: 'center', behavior: 'instant' }); const raf = () => new Promise(r => requestAnimationFrame(r)); await raf();
          const box = x => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
          const vis = x => { const r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && x.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && +getComputedStyle(x).opacity > 0.05; };
          // let what the scroll itself started (a section fading in) finish first, so it is not taken for an opening
          for (let w = 0; w < 90 && document.getAnimations().some(a => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity); w++) await raf();
          const T = box(e), tc = [T[0] + T[2] / 2, T[1] + T[3] / 2], area = r => r[2] * r[3];
          // "was" = drawn before the tap, on the screen or off it: a section the tap scrolls to did not open.
          const drawn = x => { const r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && x.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && +getComputedStyle(x).opacity > 0.05; };
          const was = new Set([...document.body.querySelectorAll('*')].filter(drawn));
          let scrolled = false; const onScroll = () => { scrolled = true; }; addEventListener('scroll', onScroll, true);
          const bigWas = [...was].filter(x => !x.contains(e) && !e.contains(x)).map(x => ({ x, r: box(x) })).filter(o => o.r[2] >= 160 && o.r[3] >= 100);
          // The box of a View Transition group while it runs: the browser moves a snapshot, the real element stands still.
          const vtBoxes = () => { const out = []; for (const a of document.getAnimations()) { const p = a.effect?.pseudoElement; if (!p || !p.startsWith('::view-transition-group(') || p.includes('(root)')) continue;
            const s = getComputedStyle(document.documentElement, p), m = new DOMMatrixReadOnly(s.transform === 'none' ? '' : s.transform); out.push([p, [m.e, m.f, parseFloat(s.width), parseFloat(s.height)]]); } return out; };
          const log = (tracks, key, r) => { if (!tracks.has(key)) tracks.set(key, []); tracks.get(key).push(r); };
          // small = the box nearest the tap in time, big = the open box. True when the line from big through small reaches the tapped thing.
          const reaches = (small, big) => { if (area(small) > 0.6 * area(big)) return false;
            const pad = 24 + 0.1 * Math.hypot(big[0] + big[2] / 2 - tc[0], big[1] + big[3] / 2 - tc[1]);
            const kmax = big[2] - small[2] > 1 ? big[2] / (big[2] - small[2]) : big[3] - small[3] > 1 ? big[3] / (big[3] - small[3]) : 1;
            for (let j = 0; j <= 60; j++) { const k = 1 + (kmax - 1) * j / 60, S = big.map((v, q) => v + k * (small[q] - v)), cx = S[0] + S[2] / 2, cy = S[1] + S[3] / 2;
              if (S[2] <= T[2] * 1.5 + 8 && S[3] <= T[3] * 1.5 + 8 && cx >= T[0] - pad && cx <= T[0] + T[2] + pad && cy >= T[1] - pad && cy <= T[1] + T[3] + pad) return true; } return false; };
          const steps = t => new Set(t.map(r => r.map(Math.round).join())).size;

          const added = []; const mo = new MutationObserver(l => { for (const m of l) for (const x of m.addedNodes) if (x.nodeType === 1) added.push(x, ...x.querySelectorAll('*')); }); mo.observe(document.body, { childList: true, subtree: true });
          const hidden = [...document.body.querySelectorAll('*')].filter(x => !was.has(x) && !e.contains(x));
          const open = new Map(); e.click(); let t0 = performance.now();
          while (performance.now() - t0 < 800) { await raf(); for (const x of [...hidden, ...added]) if (!was.has(x) && !e.contains(x) && vis(x)) log(open, x, box(x)); for (const [p, r] of vtBoxes()) log(open, p, r); }
          mo.disconnect(); removeEventListener('scroll', onScroll, true);
          if (scrolled) return null;   // the tap scrolled the page: what shows up was revealed by the scroll, not opened by the tap
          const holds = x => (x.innerText || '').trim().length > 0 || !!x.querySelector('img,video,canvas,svg') || /^(IMG|VIDEO|CANVAS)$/.test(x.tagName);
          const shown = [...open.keys()].filter(x => typeof x !== 'string' && vis(x) && holds(x)).map(x => ({ x, r: box(x) })).filter(o => o.r[2] >= 160 && o.r[3] >= 100 && area(o.r) >= 2 * area(T)).sort((a, c) => area(c.r) - area(a.r));
          if (!shown.length) return null; const main = shown[0], F = main.r;
          const iou = (a, c) => { const w = Math.min(a[0] + a[2], c[0] + c[2]) - Math.max(a[0], c[0]), h = Math.min(a[1] + a[3], c[1] + c[3]) - Math.max(a[1], c[1]); return w <= 0 || h <= 0 ? 0 : w * h / (area(a) + area(c) - w * h); };
          // A swap (tab, slide, a picture cross-fading to the next), not an opening: something drawn in that place went away.
          // Its fade may still be running, so each fade is jumped to its end before reading.
          for (const o of bigWas) if (iou(o.r, F) >= 0.7) for (const a of o.x.getAnimations()) try { a.finish(); } catch {}
          if (bigWas.some(o => iou(o.r, F) >= 0.7 && !drawn(o.x))) return null;
          const gap = Math.max(0, F[0] - (T[0] + T[2]), T[0] - (F[0] + F[2]), F[1] - (T[1] + T[3]), T[1] - (F[1] + F[3]));
          const covers = tc[0] >= F[0] && tc[0] <= F[0] + F[2] && tc[1] >= F[1] && tc[1] <= F[1] + F[3];
          // Sits against its button (a menu, a popover): it is already at the tapped thing, so it may start near full
          // size (DR59's 0.97), but it still has to grow there and shrink away, never pop. Where it grows from is DR29's.
          const anchored = !covers && gap <= 16 && area(F) < 0.3 * innerWidth * innerHeight;
          const grew = [...open].some(([k, t]) => steps(t) >= 3 && (typeof k === 'string' ? area(t.at(-1)) >= 16000 : shown.some(o => o.x === k)) && (anchored || reaches(t[0], t.at(-1))));
          const name = (e.getAttribute('aria-label') || e.querySelector('img')?.alt || e.textContent || '').trim().slice(0, 30) || 'a tap';
          const res = { name, grew, popped: steps(open.get(main.x)) < 3 && ![...open].some(([k, t]) => typeof k === 'string' && steps(t) >= 3), close: 'none' };

          // Close it: Escape first, then a close button inside it, then the toggle itself.
          const look = () => vis(main.x) ? box(main.x).map(Math.round).join() + getComputedStyle(main.x).opacity : 'gone';
          const shut = new Map(), at0 = look(); let tries = 0, acted = 0; t0 = performance.now();
          const act = () => { tries++; acted = performance.now();
            if (tries === 1) { for (const tg of [document.activeElement, document]) tg?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); return; }
            if (tries === 2) { const x = [...main.x.querySelectorAll('[aria-label*="close" i], [aria-label*="sluit" i], [data-close], .close, button, [role=button]')].find(c => c.matches('[aria-label*="close" i], [aria-label*="sluit" i], [data-close], .close') || /^(×|✕|x|close|sluit|sluiten|back|terug|done|klaar)$/i.test(c.textContent.trim())); if (x) x.click(); return; }
            if (tries === 3 && e.matches('[aria-expanded=true]')) e.click(); };
          act();
          while (performance.now() - t0 < 1400) { await raf(); if (look() === at0 && tries < 3 && performance.now() - acted > 70) act();
            for (const o of shown) if (vis(o.x)) log(shut, o.x, box(o.x)); for (const [p, r] of vtBoxes()) log(shut, p, r);
            if (look() === 'gone' && !vtBoxes().length) break; }
          if (look() !== 'gone') return res;   // found no way to close it: only the opening is judged
          res.close = [...shut].some(([k, t]) => steps(t) >= 3 && (anchored || reaches(t.at(-1), t[0]))) ? 'shrank' : 'vanished';
          return res; }).catch(() => null);
        if (!o) continue; n++;
        if (!o.grew) f.push(o.popped ? `${o.name}: what it opens pops into view, nothing grows out of what was tapped` : `${o.name}: what it opens doesn't grow out of what was tapped (it comes from somewhere else, or starts near full size)`);
        if (o.close === 'vanished') f.push(`${o.name}: what it opened vanishes on close instead of shrinking back into what was tapped`);
        await fresh(); }
      res.DR100 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : [`${n} taps that open something found`] };
    } catch (e) { res.DR100 = err(e); }

    // DR101 nothing above the top bar (Al, 1 Dec 2026, iPhone, dark mode, in an in-app browser whose address bar
    // floats over the page: the end of a sentence and a "Plan een demo" button showed above the menu bar; "this
    // happens a lot when you make sites and builds that are open at the top"). Such a browser lets the page scroll
    // up under its own see-through bar but pins position: fixed to the line BELOW it, so a bar at top: 0 leaves a
    // strip above it where the page shows. Chromium can't draw that strip, so this stands in for it (a proxy): after
    // scrolling, each fixed or sticky bar across the top is moved down by the strip's height (140px at phone size:
    // a status bar plus a floating address bar) and the strip it leaves is hit-tested at nine points. Each must land
    // on the bar or on something of its own with an opaque ground (a ::before reaching up, say), never on the page.
    // At either size the bar must also reach the top edge (no gap above it) and have a ground of its own.
    // Cannot see: a strip taller than 140px, a bar that is not at least 90% of the width, a browser that tints the
    // strip itself (Safari with theme-color: it helps there, not in an in-app browser).
    if (want('DR101')) try {
      const r101 = await page.evaluate(async ({ INSET, H }) => {
        const f = [], seen = new Set(), wait = ms => new Promise(r => setTimeout(r, ms));
        // The alpha of a computed colour: rgb(), rgba(), and the modern forms with "/ a" (oklch, lab, color()).
        const alpha = c => { if (!c || c === 'transparent') return 0; const sl = /\/\s*([\d.]+)(%?)\s*\)$/.exec(c); if (sl) return sl[2] ? +sl[1] / 100 : +sl[1];
          const m = /^rgba\(([^)]+)\)$/.exec(c); return m ? +m[1].split(',')[3] : 1; };
        const ground = (e, p) => { const s = getComputedStyle(e, p); return alpha(s.backgroundColor) >= 0.95 || (s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage)); };
        const name = e => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
        const bars = () => [...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); if (s.position !== 'fixed' && s.position !== 'sticky') return false;
          const r = e.getBoundingClientRect(); return r.width >= innerWidth * 0.9 && r.height >= 24 && r.height <= 240 && r.bottom > 4 && r.top < 80 && s.visibility !== 'hidden' && +s.opacity > 0.5 && s.display !== 'none'; })
          .filter((e, i, a) => !a.some(o => o !== e && o.contains(e)));
        const max = document.documentElement.scrollHeight - innerHeight; let judged = 0;
        for (const y of [1.3, 2.3, 3.3].map(k => Math.min(max, Math.round(H * k))).filter((v, i, a) => v > 0 && a.indexOf(v) === i)) {
          scrollTo(0, y); await wait(500);   // the slide-in of a bar that shows on scroll (about 250 ms) has ended
          for (const bar of bars()) { judged++; const r = bar.getBoundingClientRect(), key = name(bar);
            if (r.top > 1 && !seen.has(key + 'gap')) { seen.add(key + 'gap'); f.push(`${key}: stands ${Math.round(r.top)}px below the top edge, the page shows above it`); }
            if (!ground(bar) && !seen.has(key + 'see')) { seen.add(key + 'see'); f.push(`${key}: has no solid ground of its own (${getComputedStyle(bar).backgroundColor}), the page shows through`); }
            if (!INSET) continue;
            const tag = 'dr101-' + Math.random().toString(36).slice(2), st = document.createElement('style'), was = bar.style.translate;
            bar.setAttribute('data-dr101', tag);
            st.textContent = `[data-dr101="${tag}"], [data-dr101="${tag}"] *, [data-dr101="${tag}"]::before, [data-dr101="${tag}"]::after { pointer-events: auto !important; }`;
            document.head.append(st); bar.style.translate = `0 ${INSET}px`; await wait(50);
            const top = bar.getBoundingClientRect().top, open = [];
            for (const px of [0.08, 0.5, 0.92]) for (const py of [3, INSET / 2, INSET - 3]) { if (py >= top) continue;
              const hit = document.elementFromPoint(innerWidth * px, py);
              const ok = hit && bar.contains(hit) && (hit !== bar ? ground(hit) : ground(bar, '::before') || ground(bar, '::after'));
              if (!ok) open.push(hit ? `${name(hit)} "${(hit.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"` : 'nothing (the page ground)'); }
            bar.style.translate = was; bar.removeAttribute('data-dr101'); st.remove();
            if (open.length && !seen.has(key + 'strip')) { seen.add(key + 'strip'); f.push(`${key}: in a ${INSET}px strip above it (a phone's floating address bar) the page shows at ${open.length} of 9 points, e.g. ${open[0]}`); } } }
        scrollTo(0, 0); return { f, judged };
      }, { INSET: phone ? 140 : 0, H });
      res.DR101 = { verdict: r101.f.length ? 'FAIL' : 'PASS', found: r101.f.length ? r101.f : [r101.judged ? `${r101.judged} top-bar reads held` : 'no fixed or sticky bar across the top'] };
    } catch (e) { res.DR101 = err(e); }

    // DR60 shake on error (Al's animation hacks, 17 Nov): sending a form with a wrong value moves the form or the
    // field sideways for a moment, so the eye goes to the problem. Real: types "not-an-email" (or leaves a required
    // field empty), presses send, then tracks every box in the form each frame for 600 ms. Nothing is sent: a form
    // that is invalid doesn't submit, and every non-GET request is dropped anyway. GET forms without validation are
    // skipped (they would navigate). Cannot see: an error shown only on a second screen.
    if (want('DR60')) try { const f = [], notes = [];
      for (const [fi] of (await page.$$('form')).slice(0, 3).entries()) { const form = (await page.$$('form'))[fi]; if (!form || !(await form.isVisible())) { notes.push(`form ${fi + 1}: not visible, skipped`); continue; }
        const ok = await form.evaluate(fm => { if (fm.noValidate && (fm.method || 'get').toLowerCase() === 'get') return false;
          const em = fm.querySelector('input[type=email]'); if (em) { em.value = 'not-an-email'; return true; } const req = fm.querySelector('input[required]:not([type=hidden]):not([type=checkbox])'); if (req) { req.value = ''; return true; } return false; });
        const btn = await form.$('[type=submit], button:not([type=button])'); if (!ok || !btn) { notes.push(`form ${fi + 1}: ${!ok ? 'nothing to make wrong (or a GET form without validation)' : 'no send button'}, skipped`); continue; }
        // Click and watch in one step inside the page: a Playwright click first scrolls the button into view, and on a
        // smooth-scrolling page it landed after a 600 ms watch that had started before it (getfastr.app read 0px).
        // Fields come first in the watch list: a big form's first 60 boxes missed the email field.
        const moved = await btn.evaluate(b => new Promise(res => { const fm = b.form || b.closest('form'); b.scrollIntoView({ block: 'center', behavior: 'instant' });
          const els = [...new Set([fm, ...fm.querySelectorAll('input, select, textarea, fieldset, label, [class*=chip], [class*=field]'), ...fm.children])].slice(0, 150);
          const x0 = els.map(e => e.getBoundingClientRect().x); let mx = 0, done = false; const end = () => { if (!done) { done = true; res(mx); } };
          b.click(); const t0 = performance.now(); setTimeout(end, 900);   // the timer ends it even if frames stop
          const tick = () => { if (done) return; els.forEach((e, k) => { if (e.isConnected) mx = Math.max(mx, Math.abs(e.getBoundingClientRect().x - x0[k])); });
            performance.now() - t0 < 600 ? requestAnimationFrame(tick) : end(); }; requestAnimationFrame(tick); })).catch(() => 0);
        notes.push(`form ${fi + 1}: ${moved >= 3 ? `shakes ${Math.round(moved)}px` : 'no shake'}`); if (moved < 3) f.push(`form ${fi + 1}: a wrong value doesn't shake the form or the field`);
        if (page.url().split('#')[0] !== url.split('#')[0]) await fresh(); }
      res.DR60 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : notes.length ? notes : ['no form to try'] }; await fresh();
    } catch (e) { res.DR60 = err(e); }

    // Which way a tap made things slide: the sum of the horizontal moves in the new animations it started (from the
    // first pose to the last). 0 when nothing slid. Used by DR61.
    const slideAfter = async handle => handle.evaluate(async e => { const raf = () => new Promise(r => requestAnimationFrame(r)); e.scrollIntoView({ block: 'center', behavior: 'instant' }); await raf();
      const before = new Set(document.getAnimations()); e.click(); let dx = 0;
      const tx = k => { const v = k.transform || (k.translate ? `translate(${k.translate.split(' ').join(',')})` : null); if (!v || v === 'none') return 0; try { return new DOMMatrixReadOnly(v).m41; } catch { return 0; } };
      for (let i = 0; i < 6; i++) { await raf(); for (const a of document.getAnimations()) { if (before.has(a)) continue; before.add(a); const kf = a.effect?.getKeyframes?.() || []; if (kf.length > 1) dx += tx(kf.at(-1)) - tx(kf[0]); } }
      return dx; }).catch(() => 0);
    // DR61 directional slides: going forward slides one way, going back slides the other, so the page feels like a
    // place with a left and a right. Real taps on a Next/Previous pair (or the 2nd tab, then the 1st). Fails when both
    // slide the same way, or one slides and the other doesn't. Cannot see: slides done by scrolling a container.
    if (want('DR61')) try { const f = [], notes = [];
      const nx = await page.$('[aria-label*="next" i], [rel=next], .next, [class*="next" i] button'), pv = await page.$('[aria-label*="prev" i], [rel=prev], .prev, [class*="prev" i] button');
      const tabs = await page.$$('[role=tab]'); let pair = null;
      if (nx && pv && await nx.isVisible() && await pv.isVisible()) pair = [nx, pv, 'Next, then Previous']; else if (tabs.length >= 2 && await tabs[1].isVisible()) pair = [tabs[1], tabs[0], 'the 2nd tab, then the 1st'];
      if (pair) { const a = await slideAfter(pair[0]); await page.waitForTimeout(500); const b = await slideAfter(pair[1]); await page.waitForTimeout(300);
        notes.push(`${pair[2]}: slides ${Math.round(a)}px, then ${Math.round(b)}px`);
        if ((Math.abs(a) >= 4) !== (Math.abs(b) >= 4)) f.push(`${pair[2]}: only one way slides (${Math.round(a)}px vs ${Math.round(b)}px)`);
        else if (Math.abs(a) >= 4 && Math.sign(a) === Math.sign(b)) f.push(`${pair[2]}: both slide the same way (${Math.round(a)}px and ${Math.round(b)}px)`); }
      res.DR61 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : notes.length ? notes : ['no Next/Previous pair or tabs to try'] }; await fresh();
    } catch (e) { res.DR61 = err(e); }

    // DR62 smooth height: auto: a panel that opens grows to its height over a few frames (interpolate-size,
    // grid-template-rows 0fr to 1fr, ::details-content) instead of jumping open. Real tap on each aria-expanded
    // toggle and summary; measures the panel's height every frame for 600 ms. Fails when it reached its new height
    // with fewer than 2 frames in between. Cannot see: panels opened by hover.
    if (want('DR62')) try { const f = []; let n = 0; const sel = '[aria-expanded][aria-controls], summary, [aria-expanded]';
      for (const i of (await tappables(sel)).slice(0, 8)) { const b = await nth(sel, i); if (!b) continue;
        const o = await b.evaluate(async e => { const raf = () => new Promise(r => requestAnimationFrame(r)); e.scrollIntoView({ block: 'center', behavior: 'instant' }); await raf();
          const p = document.getElementById(e.getAttribute('aria-controls') || '') || (e.tagName === 'SUMMARY' ? e.parentElement : e.nextElementSibling); if (!p) return null;
          const h0 = p.getBoundingClientRect().height; e.click(); const hs = []; const t0 = performance.now(); while (performance.now() - t0 < 600) { await raf(); hs.push(p.getBoundingClientRect().height); }
          e.click(); return { h0, hs, name: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30) }; }).catch(() => null);
        if (!o) continue; const h1 = o.hs.at(-1), d = h1 - o.h0; if (Math.abs(d) < 20) continue; n++;
        const between = o.hs.filter(h => (h - o.h0) / d > 0.1 && (h - o.h0) / d < 0.9).length;
        if (between < 2) f.push(`${o.name || 'panel'} jumps ${Math.round(o.h0)}px to ${Math.round(h1)}px tall`); await page.waitForTimeout(400); }
      res.DR62 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : [`${n} panels that open found`] }; await fresh();
    } catch (e) { res.DR62 = err(e); }

    // DR64 instant theme switch, the tap half: a theme toggle switches at once; it must not fade dozens of elements.
    if (want('DR64')) try { const t = (await page.$$('[aria-label*="theme" i], [aria-label*="dark" i], [data-theme-toggle], button[title*="theme" i]'))[0];
      if (t && await t.isVisible()) { const n = await t.evaluate(async e => { const raf = () => new Promise(r => requestAnimationFrame(r)); const before = new Set(document.getAnimations()); e.click(); await raf(); await raf();
          return new Set(document.getAnimations().filter(a => !before.has(a) && a.transitionProperty && /color|background|border|fill/.test(a.transitionProperty)).map(a => a.effect?.target)).size; });
        if (n > 10) { res.DR64 = { verdict: 'FAIL', found: [...(res.DR64?.found || []), `switching the theme fades ${n} elements`] }; } await fresh(); }
    } catch (e) { res.DR64 = err(e); }

    // DR65 tooltip skip delay: the first tooltip waits a moment (so a passing mouse doesn't flash it); once one is
    // open, moving to the next shows it at once. Real hover on two neighbouring tooltip triggers ([data-tooltip],
    // [data-tip], or aria-describedby pointing at a role=tooltip), timing each until its tooltip is visible. Fails
    // when the second also waits 150 ms or more. Cannot see: native title tooltips (the browser draws those).
    if (want('DR65')) try { const trig = [];
      for (const h of await page.$$('[data-tooltip], [data-tip], [aria-describedby]')) { if (trig.length >= 2) break; if (!(await h.isVisible())) continue;
        const ok = await h.evaluate(e => !!(e.dataset.tooltip || e.dataset.tip || document.getElementById(e.getAttribute('aria-describedby') || '')?.matches('[role=tooltip]'))); if (ok) trig.push(h); }
      if (trig.length < 2) res.DR65 = { verdict: 'PASS', found: ['no pair of tooltips to try'] };
      else { const shown = h => h.evaluate(e => { const tip = document.getElementById(e.getAttribute('aria-describedby') || ''); const vis = s => s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.5;
          if (tip) return vis(getComputedStyle(tip)); return [getComputedStyle(e, '::after'), getComputedStyle(e, '::before')].some(s => s.content !== 'none' && s.content !== 'normal' && vis(s)); });
        const wait = async h => { const box = await h.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); const t0 = Date.now(); while (Date.now() - t0 < 1500) { if (await shown(h)) return Date.now() - t0; await page.waitForTimeout(16); } return 1500; };
        await trig[0].scrollIntoViewIfNeeded(); await page.mouse.move(0, 0); await page.waitForTimeout(600);
        const d1 = await wait(trig[0]), d2 = await wait(trig[1]); await page.mouse.move(0, 0);
        res.DR65 = d2 >= 150 ? { verdict: 'FAIL', found: [`the next tooltip waits ${d2} ms after the first (${d1} ms)`] } : { verdict: 'PASS', found: [`first ${d1} ms, next ${d2} ms`] }; }
      await fresh();
    } catch (e) { res.DR65 = err(e); }

    // Drag surfaces: things that take over a drag themselves (touch-action other than auto), at least 40px across.
    // pan-y means the page scrolls up and down and the element owns sideways drags, so it is dragged on x.
    const dragSurfaces = () => page.$$eval('*', els => els.map((e, i) => { const s = getComputedStyle(e), r = e.getBoundingClientRect();
      return e !== document.body && e !== document.documentElement && s.touchAction && s.touchAction !== 'auto' && s.touchAction !== 'manipulation' && r.width >= 40 && r.height >= 40 && s.display !== 'none' && s.visibility !== 'hidden' ? { i, axis: /pan-x/.test(s.touchAction) && !/pan-y/.test(s.touchAction) ? 'y' : 'x' } : null; }).filter(Boolean).slice(0, 3));
    // Drags the element from its centre by (dx, dy) in `steps` moves `gap` ms apart, releases, and returns its
    // position every frame (with the release time) for `after` ms.
    const drag = async (i, axis, dist, steps, gap, after) => { const el = (await page.$$('*'))[i]; await el.scrollIntoViewIfNeeded(); const box = await el.boundingBox(); if (!box) return null;
      const rec = el.evaluate((e, ms) => new Promise(res => { const out = []; let up = null; addEventListener('pointerup', () => { up = performance.now(); }, { once: true, capture: true });
        const tick = () => { const r = e.getBoundingClientRect(); out.push([performance.now(), r.x, r.y, r.left >= innerWidth || r.right <= 0 || r.top >= innerHeight || r.bottom <= 0]); if (up === null || performance.now() - up < ms) requestAnimationFrame(tick); else res({ out, up }); }; requestAnimationFrame(tick); }), after);
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2; await page.mouse.move(cx, cy); await page.mouse.down();
      for (let k = 1; k <= steps; k++) { await page.mouse.move(cx + (axis === 'x' ? dist * k / steps : 0), cy + (axis === 'y' ? dist * k / steps : 0)); await page.waitForTimeout(gap); }
      await page.mouse.up(); const r = await rec.catch(() => null); if (!r) return null; const j = axis === 'x' ? 1 : 2;
      return { pre: r.out.filter(s => s[0] <= r.up).map(s => [s[0], s[j] - r.out[0][j]]), post: r.out.filter(s => s[0] > r.up).map(s => [s[0], s[j] - r.out[0][j], s[3]]), up: r.up }; };

    // DR66 velocity springs: flick something and let go: it carries on at the speed the finger had, then settles,
    // instead of stopping dead, reversing at once, or jumping. Real flick (150px in about 100 ms) on each drag
    // surface; compares the first frames after release with the speed during the drag.
    // Cannot see: drags that need a long press first.
    if (want('DR66')) try { const f = [], notes = [];
      for (const s of await dragSurfaces()) { const d = await drag(s.i, s.axis, 150, 6, 16, 350); await fresh();
        if (!d || d.pre.length < 3 || d.post.length < 2) { notes.push(`drag surface ${s.i}: drag not recorded (${d ? d.pre.length + ' frames before, ' + d.post.length + ' after' : 'no box'})`); continue; }
        // Once it has left the screen (a card flung away), what comes next is a new card, not a jump: stop there.
        // Same when, in one frame, it lands back where the drag began while it was flying away (a page may reset the
        // card in the very frame it goes past the edge, so no off-screen frame is ever drawn).
        const rel = Math.abs(d.pre.at(-1)[1]);   // how far it was when the finger let go
        const gone = d.post.findIndex((x, k) => x[2] || (k > 0 && Math.abs(x[1]) < 4 && Math.abs(d.post[k - 1][1]) > rel + 20));
        if (gone >= 0) d.post = d.post.slice(0, Math.max(gone, 2));
        const moved = d.pre.at(-1)[1]; if (Math.abs(moved) < 30) { notes.push(`drag surface ${s.i}: moved ${Math.round(moved)}px with the finger, not a drag on ${s.axis}`); continue; }
        // Speeds over 50 ms either side of the release, not one frame: a drag often moves every other frame, and
        // momentum starts a frame after the pointerup (one-frame reads gave 0.00 on a page that carries on fine).
        const b = d.pre.at(-1), at = (list, t) => list.reduce((p, x) => Math.abs(x[0] - t) < Math.abs(p[0] - t) ? x : p);
        // When nothing moved in those last 50 ms (a browser that takes 70 ms a move steps the drag, and the release
        // falls between two steps), the speed is the whole drag's: how far it went over the time it really took.
        // It used to be assumed at 100 ms a drag, which read 1.5 px/ms on a drag that took 420 ms (0.36 px/ms) and
        // failed a page that carried on at exactly the hand's speed (99six coin table, 2026-11-28).
        const began = (d.pre.find(x => Math.abs(x[1]) > 1) || d.pre[0])[0];
        const a = at(d.pre, d.up - 50), v = Math.abs((b[1] - a[1]) / Math.max(1, b[0] - a[0])) || Math.abs(moved) / Math.max(100, d.up - began);
        const p1 = at(d.post, d.up + 50), carry = Math.sign(moved) * (p1[1] - b[1]) / Math.max(1, p1[0] - b[0]);
        const jump = Math.max(...d.post.map((x, k) => Math.abs(x[1] - (k ? d.post[k - 1][1] : b[1]))));
        notes.push(`drag surface ${s.i}: ${v.toFixed(2)} px/ms before release, ${carry.toFixed(2)} after`);
        if (jump > Math.max(60, v * 16 * 4)) f.push(`drag surface ${s.i} jumps ${Math.round(jump)}px in one frame on release`);
        else if (carry < v * 0.25) f.push(`drag surface ${s.i} ${carry < -0.05 ? 'turns back at once' : 'stops dead'} on release (${v.toFixed(2)} px/ms, then ${carry.toFixed(2)})`); }
      res.DR66 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : notes.length ? notes : ['no drag surface to try'] };
    } catch (e) { res.DR66 = err(e); }

    // DR67 rubber banding: dragging past a limit moves the thing less and less (it resists), never not at all.
    // Real slow drags of 240px each way on each drag surface's axis. Fails when one way follows the finger and the
    // other doesn't move a pixel (a hard stop). Cannot see: limits that only start further than 240px away.
    if (want('DR67')) try { const f = [], notes = [];
      for (const s of await dragSurfaces()) { const m = [];
        for (const dir of [1, -1]) { const d = await drag(s.i, s.axis, 240 * dir, 12, 25, 50); await page.mouse.move(0, 0); await fresh(); m.push(d && d.pre.length ? Math.max(...d.pre.map(x => dir * x[1])) : 0); }
        if (Math.max(...m) < 40) { notes.push(`drag surface ${s.i}: follows neither way (${Math.round(m[0])}px, ${Math.round(m[1])}px)`); continue; } notes.push(`drag surface ${s.i}: follows ${Math.round(m[0])}px one way, ${Math.round(m[1])}px the other`);
        if (Math.min(...m) < 2) f.push(`drag surface ${s.i} hard-stops one way (${Math.round(Math.min(...m))}px of 240) instead of resisting`); }
      res.DR67 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : notes.length ? notes : ['no drag surface to try'] };
    } catch (e) { res.DR67 = err(e); }

    // DR26 optimistic update: with the network slowed (Chrome DevTools: 2 s latency, slow 3G throughput), fill a
    // form or tap an action that sends something; the page shows the result at once (within 300 ms) instead of
    // waiting on the server. Every request after the tap is held 2 s and then dropped, so nothing is ever sent.
    // Fails when a request is in flight and the text around the form hasn't changed. A spinner or "Sending…" on the
    // button alone doesn't count. Cannot see: actions that only fire on a second screen.
    if (want('DR26')) try { const f = [], notes = []; const cdp = await ctx.newCDPSession(page);
      const slow = on => cdp.send('Network.emulateNetworkConditions', on ? { offline: false, latency: 2000, downloadThroughput: 50 * 1024, uploadThroughput: 20 * 1024 } : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      await cdp.send('Network.enable'); const forms = (await page.$$('form')).slice(0, 3);
      for (const [fi] of forms.entries()) {
        const form = (await page.$$('form'))[fi]; if (!form || !(await form.isVisible())) continue;
        await form.evaluate(fm => { const set = (i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); };
          for (const i of fm.querySelectorAll('input, textarea, select')) { const t = (i.type || '').toLowerCase();
            if (t === 'email') set(i, 'design-check@example.com'); else if (t === 'checkbox' || t === 'radio') { if (i.required || !fm.querySelector(`[name="${i.name}"]:checked`)) i.checked = true; }
            else if (i.tagName === 'SELECT') { if (i.options.length > 1) i.selectedIndex = 1; } else if (t === 'tel') set(i, '0612345678'); else if (t === 'number') set(i, '5');
            else if (t === 'url') set(i, 'https://example.com'); else if (!/hidden|submit|button|file/.test(t) && !i.value) set(i, 'Test'); } });
        const btn = await form.$('[type=submit], button:not([type=button])'); if (!btn) continue;
        const region = await form.evaluateHandle(fm => fm.closest('section, article, [class*=card], [class*=signup], main') || fm.parentElement);
        const text0 = await region.evaluate((r, b) => r.innerText.replace(b.innerText, ''), btn);
        let sent = 0; const onReq = () => sent++; page.on('request', onReq); await slow(true); held = true;
        await btn.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(300); page.off('request', onReq);
        const text1 = await region.evaluate((r, b) => { if (!r.isConnected) return '(gone)'; const fm = r.querySelector('form'); const hidden = fm && fm.getBoundingClientRect().height < 2; return (hidden ? '(form hidden)' : '') + r.innerText.replace(b.isConnected ? b.innerText : '', ''); }, btn).catch(() => '(gone)');
        notes.push(`form ${fi + 1}: ${sent ? (text1 === text0 ? "waits" : "shows the result at once") : "sent nothing on submit"}`);
        if (sent && text1 === text0) f.push(`form ${fi + 1}: nothing changes on screen while it waits on the server`);
        await page.goto('about:blank'); held = false; await slow(false); await fresh(); }
      res.DR26 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : notes.length ? notes : ['no visible form to try'] };
    } catch (e) { held = false; res.DR26 = err(e); }

    // DR82 loading states: a button that fetches something shows that it's working while the answer is on its way
    // (a busy or disabled button, a spinner, a skeleton, new text). With every request held 2 s and then dropped,
    // taps up to 5 buttons outside forms (DR26 does forms); fails when a tap starts a fetch and, 400 ms later,
    // nothing of that kind shows. Requests to analytics hosts don't count as a fetch. Cannot see: what shows while
    // the page first loads, loads started by links, and a loader drawn by a script every frame.
    if (want('DR82')) try { const f = [], notes = [];
      const TRACKING = /google-analytics|googletagmanager|doubleclick|plausible|posthog|segment\.|mixpanel|amplitude|hotjar|clarity\.ms|sentry|datadog|facebook\.|\/_vercel\/|\/collect\b|\/beacon/i;
      for (let i = 0; i < 5; i++) {
        const btn = (await page.evaluateHandle(n => [...document.querySelectorAll('button,[role=button]')].filter(b => !b.closest('form') && b.getClientRects().length)[n] || null, i)).asElement(); if (!btn) break;
        const name = await btn.evaluate(b => (b.innerText || b.getAttribute('aria-label') || 'button').trim().slice(0, 30));
        // What a loading state can change: the button's own state, the page's words, a looping animation, a busy or skeleton box.
        const state = () => btn.evaluate(b => JSON.stringify([b.isConnected && b.disabled, b.getAttribute('aria-busy'), document.body.innerText,
          document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations === Infinity).length,
          document.querySelectorAll('[aria-busy=true],[role=progressbar],[class*=skeleton],[class*=spinner],[class*=loading]').length])).catch(() => 'gone');
        const before = await state(); let sent = 0; const onReq = r => { if (/^(fetch|xhr)$/.test(r.resourceType()) && !TRACKING.test(r.url())) sent++; };
        page.on('request', onReq); held = true; await btn.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400); page.off('request', onReq);
        const after = await state();
        notes.push(`"${name}": ${sent ? (after === before ? 'shows nothing while it loads' : 'shows that it is loading') : 'fetches nothing'}`);
        if (sent && after === before) f.push(`button "${name}": nothing on the page shows that it is loading while its request waits`);
        await page.goto('about:blank'); held = false; await fresh(); }
      res.DR82 = { verdict: f.length ? 'FAIL' : 'PASS', found: f.length ? f : notes.length ? notes : ['no button outside a form to try'] };
    } catch (e) { held = false; res.DR82 = err(e); }
  } finally { await ctx.close(); }
  return res;
}

// Command line: node design-check.mjs <url> [--phone] [--json] [--only DR7,DR26]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const url = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--only');
  const phone = args.includes('--phone'), asJson = args.includes('--json');
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
  if (!url) { console.error('usage: node design-check.mjs <url> [--phone] [--json] [--only DR1,DR2]'); process.exit(2); }
  const browser = await chromium.launch();
  try {
    const res = await check(browser, url, { phone, only });
    const order = Object.keys(NAMES).filter(id => !only || only.includes(id));
    if (asJson) console.log(JSON.stringify({ url, phone, points: order.map(id => ({ id, name: NAMES[id], ...res[id] })) }, null, 2));
    else for (const id of order) { const { verdict, found } = res[id] || { verdict: 'LOOK', found: ['not run'] };
      console.log(`${verdict.padEnd(4)} ${id.padEnd(4)} ${NAMES[id]}`); for (const x of found.slice(0, 6)) console.log('       - ' + x); if (found.length > 6) console.log(`       … and ${found.length - 6} more`); }
    const failed = order.filter(id => res[id]?.verdict === 'FAIL'), looks = order.filter(id => !res[id] || res[id].verdict === 'LOOK'), measured = order.length - looks.length;
    console.log(`\n${failed.length ? 'FAIL' : 'PASS'}: ${measured - failed.length} of ${measured} measured points hold${failed.length ? ' (' + failed.join(', ') + ' broke)' : ''}; ${looks.join(', ') || 'nothing'} need eyes.`);
    process.exitCode = failed.length ? 1 : 0;
  } finally { await browser.close(); }
}
