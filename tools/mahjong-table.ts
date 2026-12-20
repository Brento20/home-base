/**
 * The mahjong table as a file of its own. The app ships as one script (bundleStrategy 'single'
 * in vite.config.ts), which would put three.js and the physics engine (about 3 MB) into every
 * page. Instead the table (src/lib/features/mahjong/board/table.ts) is bundled separately, named
 * by its content, and loaded only when the game opens: `loadTable()` from 'virtual:mahjong-table'.
 * In development it's the ordinary module, so editing the table reloads as usual.
 *
 * The service worker leaves it out of what it fetches on install (src/service-worker), so only
 * people who play download it, once.
 */

import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import type { Plugin } from 'vite';

const VIRTUAL = 'virtual:mahjong-table';
const RESOLVED = '\0' + VIRTUAL;
const ENTRY = fileURLToPath(new URL('../src/lib/features/mahjong/board/table.ts', import.meta.url));
export const TABLE_DIR = '_app/immutable/mahjong/';

async function bundleTable() {
	const bundle = await rolldown({
		input: ENTRY,
		platform: 'browser',
		resolve: { extensionAlias: { '.js': ['.ts', '.js'] } },
		logLevel: 'warn'
	});
	const { output } = await bundle.generate({ format: 'esm', minify: true, codeSplitting: false });
	await bundle.close();
	const code = output[0].code;
	const hash = createHash('sha256').update(code).digest('hex').slice(0, 10);
	return { code, fileName: `${TABLE_DIR}table-${hash}.js` };
}

export function mahjongTable(): Plugin {
	let building = false;
	let table: Promise<{ code: string; fileName: string }> | null = null;
	return {
		name: 'mahjong-table',
		configResolved(config) {
			building = config.command === 'build';
		},
		resolveId(id) {
			return id === VIRTUAL ? RESOLVED : null;
		},
		async load(id) {
			if (id !== RESOLVED) return null;
			if (!building)
				return `export const loadTable = (progress) => { progress?.(1); return import(${JSON.stringify('/@fs' + ENTRY)}); };`;
			table ??= bundleTable();
			const { code, fileName } = await table;
			if (this.environment?.name === 'client')
				this.emitFile({ type: 'asset', fileName, source: code });
			// A variable, not a literal, so the app's bundler leaves this import to the browser. With
			// `progress`, the file is fetched first and counted as it arrives (for the loading
			// screen); the import then comes from the cache.
			return [
				`const url = ${JSON.stringify('/' + fileName)};`,
				`const size = ${Buffer.byteLength(code)};`,
				'export async function loadTable(progress) {',
				'\tif (progress) {',
				'\t\ttry {',
				'\t\t\tconst response = await fetch(url);',
				'\t\t\tconst reader = response.ok && response.body ? response.body.getReader() : null;',
				'\t\t\tlet got = 0;',
				'\t\t\tfor (;;) {',
				'\t\t\t\tconst part = reader ? await reader.read() : { done: true };',
				'\t\t\t\tif (part.done) break;',
				'\t\t\t\tgot += part.value.length;',
				'\t\t\t\tprogress(Math.min(1, got / size));',
				'\t\t\t}',
				'\t\t} catch {}',
				'\t\tprogress(1);',
				'\t}',
				'\treturn import(/* @vite-ignore */ url);',
				'}'
			].join('\n');
		}
	};
}
