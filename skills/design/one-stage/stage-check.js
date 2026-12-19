/**
 * One Stage check: paste into the page (or load it) and call stageCheck() after every state change.
 *
 * WHAT it measures, on the page as it is drawn right now:
 *   scrolls: every element that can scroll and has more content than room, plus the page itself.
 *   cut:     every element marked data-fit whose content is larger than its box (clipped by overflow:hidden).
 * WHY both: with scrolling banned, the lazy way out is overflow:hidden, which hides content for good.
 *           "Nothing scrolls" alone would pass a page that cuts half its text off.
 *
 * HOW to use it:
 *   1. Mark every box that holds words or controls a person must read with data-fit (sheets, opened tiles,
 *      detail panels, cards). Do not mark boxes that shrink on purpose (a day shown as a thin bar).
 *   2. In a walk-through script (Playwright), go through EVERY state the screen has, at the real window sizes,
 *      and after each one: const r = await page.evaluate(() => stageCheck()); fail when r.scrolls or r.cut has entries.
 *   3. Prove the check can fail: break one box on purpose (give it max-height:40px) and see the run go red.
 *
 * Returns { scrolls: string[], cut: string[] } with the id or class of each offender. No side effects.
 * Worked example: example/week-window.html (its __check) and example/walk-week-window.mjs.
 */
function stageCheck(root = document) {
  const SLACK = 1;                 // px; sub-pixel rounding is not an overflow
  const TOO_SMALL_TO_JUDGE = 40;   // px; a box collapsed on purpose (closed lane, thin bar) is not "cut off"
  const name = el => el.id || (typeof el.className === 'string' && el.className) || el.tagName;
  const scrolls = [], cut = [];
  for (const el of root.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    const y = /auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + SLACK;
    const x = /auto|scroll/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + SLACK;
    if (x || y) scrolls.push(name(el));
  }
  const de = document.documentElement;
  if (de.scrollHeight > innerHeight + SLACK || de.scrollWidth > innerWidth + SLACK) scrolls.push('page');
  for (const el of root.querySelectorAll('[data-fit]')) {
    if (!el.getClientRects().length || el.clientWidth < TOO_SMALL_TO_JUDGE) continue;   // not shown, or collapsed on purpose
    if (getComputedStyle(el).opacity === '0' || el.closest('[inert]')) continue;          // closed sheet
    if (el.scrollHeight > el.clientHeight + SLACK || el.scrollWidth > el.clientWidth + SLACK) cut.push(name(el));
  }
  return { scrolls, cut };
}
if (typeof window !== 'undefined') window.stageCheck = stageCheck;
