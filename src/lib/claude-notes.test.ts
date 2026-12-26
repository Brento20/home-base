/**
 * Claude's notes stay cheap to read: a short CLAUDE.md that every session loads, and one file per
 * area (.claude/rules) that loads only when a file it covers is opened. This fails when one grows
 * too long, points at files that have moved, or isn't in CLAUDE.md's table.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import { expect, test } from 'vitest';

const RULES = '.claude/rules';
/** Characters: about four to a token. */
const CORE_MOST = 9_000;
const AREA_MOST = 20_000;

const files = readdirSync('.', { recursive: true, encoding: 'utf8' })
	.map((path) => path.replaceAll('\\', '/'))
	.filter((path) => /^(src|static|supabase|tools|e2e|[^/]+$)/.test(path));
const areas = readdirSync(RULES).filter((name) => name.endsWith('.md'));
const core = readFileSync('CLAUDE.md', 'utf8');

test('CLAUDE.md stays short', () => {
	expect(core.length, 'move detail into .claude/rules').toBeLessThan(CORE_MOST);
});

test.each(areas)('%s is short, listed, and covers files that exist', (name) => {
	const text = readFileSync(`${RULES}/${name}`, 'utf8');
	expect(text.length, 'trim it, or split it by area').toBeLessThan(AREA_MOST);
	expect(core).toContain(`\`${name}\``);

	const paths = [...(text.split('---')[1] ?? '').matchAll(/- '(.+)'/g)].map((match) => match[1]);
	expect(paths.length, 'without paths it would load in every session').toBeGreaterThan(0);
	expect(paths.filter((path) => !files.some((file) => matchesGlob(file, path)))).toEqual([]);
});
