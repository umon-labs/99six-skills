/**
 * tui.mjs: the menu. Two pure functions, so the whole screen can be tested without a terminal:
 *   step(state, key)            -> the next state for one key press
 *   render(state, cols, rows)   -> the screen as an array of lines (ANSI colours included)
 *
 * One stage: the screen never scrolls. render() returns at most `rows` lines, none wider than `cols`; the test
 * test/tui.test.mjs fails when that breaks. Groups run sideways as tabs, the longest group (9) sets the list height,
 * and the logo shrinks on a short terminal instead of pushing the list off the screen.
 *
 * Screens (state.screen): 'pick' (choose skills and agents) -> 'where' (which tool they are for) -> 'run' means
 * "install now" and is acted on by bin/99six-skills.mjs. 'quit' leaves without installing.
 *
 * Look, from the 99six brand kit: the 996 mark in the terminal's own text colour (dark on a light terminal, light
 * on a dark one: the mark is never recoloured), one small red accent (the caret after the title, the square before
 * the open group), blue for what is selected. NO_COLOR=1 turns colour off.
 */
import { LOGO_BIG, LOGO_SMALL } from './logo.mjs';

const colour = !process.env.NO_COLOR;
const esc = (code) => (s) => (colour ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = esc('1'), dim = esc('2'), invert = esc('7');
const red = esc('38;2;215;56;51');     // brand red #d73833
const blue = esc('38;2;96;108;255');   // the kit's 3D blue #4855EC, lifted a little so it reads on a black terminal
export const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const width = (s) => [...strip(s)].length;
const cut = (s, max) => (width(s) <= max ? s : `${[...s].slice(0, Math.max(0, max - 1)).join('')}…`);   // plain text only
const pad = (s, n) => s + ' '.repeat(Math.max(0, n - width(s)));

/**
 * One chunk from the terminal can hold several presses (a held arrow key, fast typing), so it is split into single
 * keys first. An escape sequence stays whole: arrows come as ESC [ A or, in a terminal in "application" mode, ESC O A,
 * and other keys (Page Up = ESC [ 5 ~) are whole sequences too. Split apart, ESC O A read as "back", then "A" =
 * pick everything (RAN 19 Dec). A sequence the menu has no use for comes out whole and is ignored; a lone ESC is "back".
 */
export const splitKeys = (data) => data.match(/\x1b(?:\[[0-9;]*[A-Za-z~]|O[A-Za-z])|[\s\S]/g) ?? [];

const LIST_ROWS = 9;    // the longest group. Every group gets this height so the screen doesn't jump between tabs.

export function initialState(catalog, targets, installedIds = new Set()) {
  return {
    screen: 'pick',
    catalog, targets, installedIds,
    tab: 0,
    cursor: catalog.groups.map(() => 0),   // one cursor per group, so coming back to a tab finds you where you left
    picked: new Set(),                     // item ids: "skill:gqnr", "agent:one-shot-debugger"
    whereCursor: 0,
    where: new Set(targets.filter((t) => t.preselect).map((t) => t.id)),
    note: '',                              // one line of feedback, e.g. "pick at least one"
  };
}

const groupItems = (state, tab = state.tab) => state.catalog.items.filter((it) => it.group === state.catalog.groups[tab].id);

/** One key press. Keys: up down left right space enter back quit all ("a": the open group) everything ("A"). */
export function step(state, key) {
  const s = { ...state, note: '' };
  if (key === 'quit') return { ...s, screen: 'quit' };
  if (s.screen === 'pick') {
    const items = groupItems(s);
    const at = s.cursor[s.tab];
    const move = (to) => ({ ...s, cursor: s.cursor.map((c, i) => (i === s.tab ? (to + items.length) % items.length : c)) });
    if (key === 'up') return move(at - 1);
    if (key === 'down') return move(at + 1);
    if (key === 'left') return { ...s, tab: (s.tab - 1 + s.catalog.groups.length) % s.catalog.groups.length };
    if (key === 'right') return { ...s, tab: (s.tab + 1) % s.catalog.groups.length };
    if (key === 'space') {
      const picked = new Set(s.picked); const id = items[at].id;
      picked.has(id) ? picked.delete(id) : picked.add(id);
      return { ...s, picked };
    }
    if (key === 'all' || key === 'everything') {
      const pool = key === 'all' ? items : s.catalog.items;
      const picked = new Set(s.picked);
      const allIn = pool.every((it) => picked.has(it.id));   // all already picked: the same key clears them
      for (const it of pool) allIn ? picked.delete(it.id) : picked.add(it.id);
      return { ...s, picked };
    }
    if (key === 'enter') return s.picked.size ? { ...s, screen: 'where' } : { ...s, note: 'Pick at least one with space.' };
    return s;
  }
  if (s.screen === 'where') {
    const n = s.targets.length;
    if (key === 'up') return { ...s, whereCursor: (s.whereCursor - 1 + n) % n };
    if (key === 'down') return { ...s, whereCursor: (s.whereCursor + 1) % n };
    if (key === 'space') {
      const where = new Set(s.where); const id = s.targets[s.whereCursor].id;
      where.has(id) ? where.delete(id) : where.add(id);
      return { ...s, where };
    }
    if (key === 'back') return { ...s, screen: 'pick' };
    if (key === 'enter') return s.where.size ? { ...s, screen: 'run' } : { ...s, note: 'Pick at least one place with space.' };
  }
  return s;
}

/** The logo block that fits: the big mark, the small mark, or one line of text on a short terminal. */
function header(cols, rows, bodyRows) {
  const title = `${bold('99six skills')}${red('▌')}`;
  const sub = dim('The skills and agents we build software with.');
  const site = dim('99six.dev');
  const fits = (logo) => rows >= bodyRows + logo.length + 2 && cols >= width(logo[0]) + 6;
  const logo = fits(LOGO_BIG) && cols >= 96 ? LOGO_BIG : fits(LOGO_SMALL) && cols >= 80 ? LOGO_SMALL : null;
  if (!logo) return [`  ${bold('996')}  ${title}  ${cols >= 84 ? sub : ''}`];
  const w = Math.max(...logo.map(width));
  const mid = Math.floor(logo.length / 2) - 1;
  const side = { [mid]: title, [mid + 1]: sub, [mid + 2]: site };
  return ['', ...logo.map((line, i) => `  ${bold(pad(line, w))}    ${side[i] ?? ''}`)];
}

export function render(state, cols = 80, rows = 24) {
  const inner = Math.min(cols, 110) - 4;   // 2 spaces each side
  const rule = `  ${dim('─'.repeat(inner))}`;
  const body = [];
  let keys;

  if (state.screen === 'pick') {
    const { groups } = state.catalog;
    const count = (g, i) => groupItems(state, i).filter((it) => state.picked.has(it.id)).length;
    // Tabs. On a narrow terminal the titles lose their counts before anything wraps.
    const label = (g, i, withCount) => { const n = count(g, i); return `${g.title}${withCount && n ? ` ${n}` : ''}`; };
    const tabsWidth = (withCount) => groups.reduce((sum, g, i) => sum + width(label(g, i, withCount)) + 5, 0);
    const withCount = tabsWidth(true) <= inner;
    const tabs = groups.map((g, i) => (i === state.tab ? `${red('■')} ${bold(label(g, i, withCount))}` : `  ${dim(label(g, i, withCount))}`)).join('   ');
    body.push(`  ${tabs}`, rule);

    const items = groupItems(state);
    const nameW = Math.max(...state.catalog.items.map((it) => it.name.length)) + 2;
    for (let i = 0; i < LIST_ROWS; i++) {
      const it = items[i];
      if (!it) { body.push(''); continue; }
      const on = state.picked.has(it.id), here = i === state.cursor[state.tab];
      const mark = on ? blue('◉') : dim('○');
      const tag = state.installedIds.has(it.id) ? dim(' (installed)') : '';
      const name = pad(here ? bold(it.name) : it.name, nameW);
      const room = inner - 4 - nameW - width(tag);
      const blurb = room >= 24 ? dim(cut(it.blurb, room)) : '';
      body.push(`  ${here ? red('❯') : ' '} ${mark} ${name}${blurb}${tag}`);
    }
    body.push(rule);
    // The open item in full: its blurb on up to two lines, then what it needs.
    const open = items[state.cursor[state.tab]];
    const words = `${open.blurb}${open.needs ? ` Needs: ${open.needs}` : ''}`.split(' ');
    const lines = [''];
    for (const word of words) {
      if (width(lines.at(-1)) + word.length + 1 > inner) lines.push('');
      lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + word;
    }
    body.push(`  ${cut(lines[0], inner)}`, `  ${cut(lines.slice(1).join(' '), inner)}`);
    const n = state.picked.size;
    keys = `${n ? blue(`${n} picked`) : dim('nothing picked')}   ${dim(cols >= 96 ? 'space pick · a whole group · A everything · ←→ group · enter install · q quit' : 'space pick · a group · ←→ · enter · q')}`;
  } else {
    body.push(`  ${bold('Which tools are these for?')}  ${dim('The ones found on this machine are ticked.')}`, rule);
    state.targets.forEach((t, i) => {
      const on = state.where.has(t.id), here = i === state.whereCursor;
      const name = pad(here ? bold(t.title) : t.title, 40);
      // What the person needs to know about this place: found here, which tools share it, or that it will be made.
      const status = t.local ? '' : t.tools?.length ? `  found: ${t.tools.join(', ')}` : t.found ? '  found' : '  not on this machine';
      const place = dim(cut(`${t.shown}${status}`, Math.max(10, inner - 46)));
      body.push(`  ${here ? red('❯') : ' '} ${on ? blue('◉') : dim('○')} ${name}${place}`);
    });
    while (body.length < 2 + LIST_ROWS) body.push('');
    body.push(rule);
    const agents = [...state.picked].filter((id) => id.startsWith('agent:')).length;
    const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    body.push(`  ${many(state.picked.size - agents, 'skill')} and ${many(agents, 'agent')} picked. Agents go to Claude Code only.`,
      '  Something with the same name already there is moved to a .99six-backup folder first.');
    keys = `${dim(cols >= 96 ? 'space pick · enter install · b back · q quit' : 'space pick · enter · b back · q')}`;
  }
  const foot = `  ${state.note ? red(state.note) : keys}`;
  const head = header(cols, rows, body.length + 2);
  return [...head, '', ...body, foot].map((line) => (width(line) > cols ? strip(line).slice(0, cols) : line)).slice(0, rows);
}
