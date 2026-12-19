/**
 * The menu's rules, tested without a terminal (lib/tui.mjs is two pure functions).
 * Run: npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog, targets } from '../lib/install.mjs';
import { initialState, render, splitKeys, step, strip } from '../lib/tui.mjs';

const catalog = loadCatalog();
const fakeTargets = targets('/home/someone', '/home/someone/project', {}).map((t) => ({ ...t, shown: t.skills, found: true, tools: t.id === 'shared' ? ['Codex', 'Cursor', 'Gemini CLI', 'GitHub Copilot', 'OpenCode', 'Windsurf'] : undefined, preselect: t.id === 'claude' }));
const fresh = () => initialState(catalog, fakeTargets);
const press = (state, ...keys) => keys.reduce(step, state);

test('one stage: every screen fits its terminal, in every group, at four sizes', () => {
  for (const [cols, rows] of [[80, 24], [100, 30], [120, 34], [200, 60]]) {
    let state = fresh();
    for (let tab = 0; tab < catalog.groups.length; tab++) {
      const screens = [render(state, cols, rows), render(press(state, 'space', 'enter'), cols, rows)];
      for (const lines of screens) {
        assert.ok(lines.length <= rows, `${cols}x${rows} tab ${tab}: ${lines.length} lines`);
        for (const line of lines) assert.ok([...strip(line)].length <= cols, `${cols}x${rows} tab ${tab}: line too wide: ${strip(line)}`);
      }
      // The keys line is the last thing on the screen: if it is missing, the list pushed it off.
      assert.match(strip(screens[0].at(-1)), /space pick/, `${cols}x${rows} tab ${tab}: keys line is cut off`);
      state = step(state, 'right');
    }
  }
});

test('every skill and agent in the catalogue shows up in its group', () => {
  let state = fresh();
  const seen = new Set();
  for (const group of catalog.groups) {
    const text = render(state, 120, 40).map(strip).join('\n');
    for (const it of catalog.items.filter((i) => i.group === group.id)) { assert.ok(text.includes(it.name), `${it.name} is not on the ${group.title} tab`); seen.add(it.id); }
    state = step(state, 'right');
  }
  assert.equal(seen.size, catalog.items.length);
});

test('space picks and unpicks; "a" takes the open group and the same key clears it', () => {
  let state = press(fresh(), 'space');
  assert.deepEqual([...state.picked], ['skill:gqnr']);
  state = step(state, 'space');
  assert.equal(state.picked.size, 0);
  state = step(state, 'all');
  assert.equal(state.picked.size, catalog.items.filter((i) => i.group === 'thinking').length);
  assert.equal(step(state, 'all').picked.size, 0);
  assert.equal(step(fresh(), 'everything').picked.size, catalog.items.length);
});

test('a skill and an agent with the same name are picked apart', () => {
  let state = press(fresh(), 'left');   // left from the first tab wraps to Agents
  assert.equal(catalog.groups[state.tab].id, 'agents');
  state = press(state, 'down', 'space');
  assert.deepEqual([...state.picked], ['agent:one-shot-debugger']);
});

test('enter with nothing picked stays and says why; with a pick it asks where, then runs', () => {
  const stuck = step(fresh(), 'enter');
  assert.equal(stuck.screen, 'pick');
  assert.match(stuck.note, /Pick at least one/);
  const where = press(fresh(), 'space', 'enter');
  assert.equal(where.screen, 'where');
  assert.deepEqual([...where.where], ['claude']);
  assert.equal(step(where, 'back').screen, 'pick');
  assert.equal(step(where, 'enter').screen, 'run');
  assert.equal(press(where, 'space', 'enter').screen, 'where', 'no place picked: it must not run');
});

test('the cursor wraps and each group remembers its own', () => {
  let state = press(fresh(), 'up');
  assert.equal(state.cursor[0], catalog.items.filter((i) => i.group === 'thinking').length - 1);
  state = press(state, 'right', 'down', 'left');
  assert.equal(state.cursor[1], 1);
  assert.equal(state.tab, 0);
});

test('keys: escape sequences stay whole, so an arrow never reads as back + "A" (everything)', () => {
  assert.deepEqual(splitKeys('\x1b[D\x1b[D'), ['\x1b[D', '\x1b[D'], 'two arrows in one chunk');
  assert.deepEqual(splitKeys('\x1bOA'), ['\x1bOA'], 'arrow in application mode');
  assert.deepEqual(splitKeys('\x1b[5~a'), ['\x1b[5~', 'a'], 'Page Up, then a');
  assert.deepEqual(splitKeys('\x1b'), ['\x1b'], 'a lone Esc is still back');
  assert.deepEqual(splitKeys(' \r'), [' ', '\r']);
});
