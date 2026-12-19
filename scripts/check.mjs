#!/usr/bin/env node
/**
 * check.mjs: fails when the pack is not installable or not in step with its own lists.
 *
 * Why: the installer (npx skills add) and the Claude Code plugin both read SKILL.md frontmatter and
 * .claude-plugin/plugin.json. A skill whose name differs from its folder, or one missing from plugin.json or the
 * README, installs wrong or is never found, and nobody notices until a friend says so.
 *
 * Checks, per skills/<category>/<name>/SKILL.md:
 *   - frontmatter has name and description; name equals the folder name
 *   - a one-line description that holds ": " or " #" is quoted (strict YAML; the installer skips the skill otherwise)
 *   - no backup or system files came along (*.bak*, *.before*, .DS_Store, node_modules)
 *   - the skill is listed in .claude-plugin/plugin.json and linked from README.md
 * Agents (agents/<name>.md): the file name is the frontmatter name, and each is in catalog.json and the README.
 * catalog.json (what the menu shows) names exactly the skills and agents that exist, each with a blurb.
 * And the other way round: every path in plugin.json exists. The three version numbers (package.json, plugin.json,
 * marketplace.json) are equal.
 *
 * Run: npm test   (plain Node 20 or newer, no install step; it runs this check, then the tests in test/). Exit 1 and one line per problem when something is off.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? [p, ...walk(p)] : [p]; });

const plugin = JSON.parse(read('.claude-plugin/plugin.json'));
const market = JSON.parse(read('.claude-plugin/marketplace.json'));
const pkg = JSON.parse(read('package.json'));
const readme = read('README.md');

const skills = [];
for (const category of readdirSync(path.join(ROOT, 'skills'))) {
  const dir = path.join(ROOT, 'skills', category);
  if (!statSync(dir).isDirectory()) continue;
  for (const name of readdirSync(dir)) {
    if (!statSync(path.join(dir, name)).isDirectory()) continue;
    const rel = `skills/${category}/${name}`;
    skills.push(rel);
    const file = path.join(dir, name, 'SKILL.md');
    if (!existsSync(file)) { problems.push(`${rel}: no SKILL.md`); continue; }
    const front = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n/)?.[1];
    if (!front) { problems.push(`${rel}: SKILL.md has no frontmatter`); continue; }
    const named = front.match(/^name:\s*(.+)$/m)?.[1].trim().replace(/^["']|["']$/g, '');
    if (named !== name) problems.push(`${rel}: frontmatter name "${named}" is not the folder name`);
    if (!/^description:\s*\S/m.test(front)) problems.push(`${rel}: frontmatter has no description`);
    // The installer parses strict YAML: an unquoted one-line description with ": " or " #" in it makes it skip the skill.
    const plain = front.match(/^description:[ \t]+(?![|>"'])(.+)$/m)?.[1];
    if (plain && /: | #/.test(plain)) problems.push(`${rel}: description needs double quotes (it holds ": " or " #")`);
    if (!plugin.skills.includes(`./${rel}`)) problems.push(`${rel}: not listed in .claude-plugin/plugin.json`);
    if (!readme.includes(`(./${rel}/SKILL.md)`)) problems.push(`${rel}: not linked from README.md`);
    for (const p of walk(path.join(dir, name))) {
      if (/\.(bak|before)([-.]|$)|\.DS_Store$|\/node_modules$|\/\.backup$/.test(p)) problems.push(`${path.relative(ROOT, p)}: backup or system file in the pack`);
    }
  }
}
// The catalogue the menu reads (catalog.json) and the folders must name the same things, both ways.
const catalog = JSON.parse(read('catalog.json'));
const groupIds = new Set(catalog.groups.map((g) => g.id));
for (const it of catalog.items) {
  if (!groupIds.has(it.group)) problems.push(`catalog.json: ${it.name} is in unknown group "${it.group}"`);
  if (!it.blurb) problems.push(`catalog.json: ${it.name} has no blurb`);
  const rel = it.kind === 'agent' ? `agents/${it.name}.md` : `skills/${it.group}/${it.name}/SKILL.md`;
  if (!existsSync(path.join(ROOT, rel))) problems.push(`catalog.json lists ${it.name}, but ${rel} is missing`);
}
for (const rel of skills) if (!catalog.items.some((it) => it.kind !== 'agent' && `skills/${it.group}/${it.name}` === rel)) problems.push(`${rel}: not in catalog.json, so the menu can't offer it`);
const agents = readdirSync(path.join(ROOT, 'agents')).filter((n) => n.endsWith('.md'));
for (const file of agents) {
  const name = file.slice(0, -3);
  if (!catalog.items.some((it) => it.kind === 'agent' && it.name === name)) problems.push(`agents/${file}: not in catalog.json`);
  if (!readme.includes(`(./agents/${file})`)) problems.push(`agents/${file}: not linked from README.md`);
  const front = readFileSync(path.join(ROOT, 'agents', file), 'utf8').match(/^---\n([\s\S]*?)\n---\n/)?.[1];
  if (front?.match(/^name:\s*(.+)$/m)?.[1].trim() !== name) problems.push(`agents/${file}: frontmatter name is not the file name`);
}
for (const p of plugin.skills) if (!existsSync(path.join(ROOT, p, 'SKILL.md'))) problems.push(`plugin.json lists ${p}, which has no SKILL.md`);
const versions = new Set([pkg.version, plugin.version, market.plugins[0].version]);
if (versions.size !== 1) problems.push(`versions differ: package.json ${pkg.version}, plugin.json ${plugin.version}, marketplace.json ${market.plugins[0].version}`);

for (const p of problems) console.error(`[check] event=problem detail=${JSON.stringify(p)}`);
console.log(`[check] event=done skills=${skills.length} agents=${agents.length} problems=${problems.length}`);
process.exit(problems.length ? 1 : 0);
