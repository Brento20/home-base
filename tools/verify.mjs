/**
 * Everything to check before handing work back, quietly: one line for each check that passes, and
 * only the end of the output for one that doesn't.
 *
 *   npm run verify                         formatting, lint, types, unit tests
 *   npm run verify -- --e2e "Plan extras"  and the build, and the journeys whose names match
 *   npm run verify -- --e2e all            and every journey (about 7 minutes)
 */
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const at = args.indexOf('--e2e');
const journeys = at < 0 ? null : (args[at + 1] ?? 'all');

const checks = [
	['Formatting', 'npx', ['prettier', '--check', '.']],
	['Lint', 'npx', ['eslint', '.']],
	['Types', 'npm', ['run', 'check', '--silent']],
	['Unit tests', 'npx', ['vitest', 'run', '--reporter=dot']]
];
if (journeys !== null)
	checks.push(
		['Build', 'npm', ['run', 'build', '--silent']],
		[
			'Journeys',
			'npx',
			['playwright', 'test', ...(journeys === 'all' ? [] : ['-g', journeys])],
			{ E2E_WORKER: '1' }
		]
	);

let failed = false;
for (const [name, command, options, env] of checks) {
	const started = Date.now();
	const run = spawnSync(command, options, {
		encoding: 'utf8',
		env: { ...process.env, ...env, NO_COLOR: '1', FORCE_COLOR: '0' },
		maxBuffer: 64 * 1024 * 1024
	});
	const seconds = Math.round((Date.now() - started) / 1000);
	const output = `${run.stdout ?? ''}${run.stderr ?? ''}${run.error ?? ''}`.trimEnd();
	if (run.status === 0) {
		const passed = output.match(/^\s*(?:Tests\s+)?(\d+ passed)/m)?.[1];
		console.log(`ok    ${name}${passed ? `, ${passed}` : ''} (${seconds}s)`);
		continue;
	}
	failed = true;
	console.log(`FAIL  ${name} (${seconds}s)\n${output.split('\n').slice(-60).join('\n')}\n`);
	// Journeys on a build that failed would test the old one.
	if (name === 'Build') break;
}
process.exit(failed ? 1 : 0);
