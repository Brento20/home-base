/**
 * A big game as a file of its own. The app ships as one script (bundleStrategy 'single' in
 * vite.config.ts), which would put three.js and a physics engine (about 3 MB) or 11,000 lines of
 * cut paper into every page. Instead a game's own code is bundled separately, named by its
 * content, and loaded only when the game opens: `load()` from its virtual module. In development
 * it's the ordinary module, so editing the game reloads as usual.
 *
 *   virtual:mahjong-table   Baoyu's table    src/lib/features/mahjong/board/table.ts
 *   virtual:bin-chicken     Bin Chicken      src/lib/features/binchicken/game/engine.ts
 *
 * The service worker leaves them out of what it fetches on install (src/service-worker), so only
 * people who play download them, once.
 */

import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import type { Plugin } from 'vite';

/** Where they're served from. The service worker skips this folder by name. */
export const GAMES_DIR = '_app/immutable/games/';

async function bundle(name: string, entry: string) {
	const built = await rolldown({
		input: entry,
		platform: 'browser',
		resolve: { extensionAlias: { '.js': ['.ts', '.js'] } },
		logLevel: 'warn'
	});
	const { output } = await built.generate({ format: 'esm', minify: true, codeSplitting: false });
	await built.close();
	const code = output[0].code;
	const hash = createHash('sha256').update(code).digest('hex').slice(0, 10);
	return { code, fileName: `${GAMES_DIR}${name}-${hash}.js` };
}

/** `name` makes the module's id (`virtual:<name>`) and its file; `from` is its code, from the project's root. */
export function lazyGame(name: string, from: string): Plugin {
	const virtual = `virtual:${name}`;
	const resolved = '\0' + virtual;
	const entry = fileURLToPath(new URL(`../${from}`, import.meta.url));
	let building = false;
	let game: ReturnType<typeof bundle> | null = null;
	return {
		name: `lazy-game:${name}`,
		configResolved(config) {
			building = config.command === 'build';
		},
		resolveId(id) {
			return id === virtual ? resolved : null;
		},
		async load(id) {
			if (id !== resolved) return null;
			if (!building)
				return `export const load = (progress) => { progress?.(1); return import(${JSON.stringify('/@fs' + entry)}); };`;
			game ??= bundle(name, entry);
			const { code, fileName } = await game;
			if (this.environment?.name === 'client')
				this.emitFile({ type: 'asset', fileName, source: code });
			// A variable, not a literal, so the app's bundler leaves this import to the browser. With
			// `progress`, the file is fetched first and counted as it arrives (for the loading
			// screen); the import then comes from the cache.
			return [
				`const url = ${JSON.stringify('/' + fileName)};`,
				`const size = ${Buffer.byteLength(code)};`,
				'export async function load(progress) {',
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
