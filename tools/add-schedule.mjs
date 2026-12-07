/**
 * Gives the built Worker its schedule. SvelteKit's Cloudflare adapter writes a Worker that only
 * answers requests; calendar sync (src/routes/calendar-sync) also needs one every 5 minutes
 * (wrangler.jsonc › triggers). This runs after `vite build`: it moves the adapter's Worker aside
 * and puts a small one in its place that answers requests the same way and, on the schedule,
 * posts to /calendar-sync with the project's secret key.
 *
 * The adapter writes its Worker to wrangler.jsonc's `main` and would overwrite anything else
 * there, which is why this happens after the build rather than as a file of our own.
 */
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const DIR = '.svelte-kit/cloudflare';
const WORKER = `${DIR}/_worker.js`;
const APP = '_sveltekit-worker.js';

if (!existsSync(WORKER)) {
	console.error(`[add-schedule] ${WORKER} isn't there: run vite build first.`);
	process.exit(1);
}
if (readFileSync(WORKER, 'utf8').includes(APP)) {
	console.log('[add-schedule] already scheduled');
	process.exit(0);
}

renameSync(WORKER, `${DIR}/${APP}`);
writeFileSync(
	WORKER,
	`// Written by tools/add-schedule.mjs: the app's Worker, with calendar sync on a schedule.
import app from './${APP}';

export default {
	fetch: (request, env, ctx) => app.fetch(request, env, ctx),

	scheduled(controller, env, ctx) {
		if (!env.SUPABASE_SECRET_KEY) return;
		const run = app
			.fetch(
				new Request('https://scheduled.home-base.invalid/calendar-sync', {
					method: 'POST',
					// JSON, so SvelteKit doesn't take it for a form posted from another site.
					headers: {
						authorization: \`Bearer \${env.SUPABASE_SECRET_KEY}\`,
						'content-type': 'application/json'
					},
					body: '{}'
				}),
				env,
				ctx
			)
			.then(async (response) => console.log('[calendar-sync]', response.status, await response.text()))
			.catch((problem) => console.error('[calendar-sync]', problem?.message ?? problem));
		ctx.waitUntil(run);
	}
};
`
);
// Keep the moved Worker out of the public files, as the adapter does for its own.
appendFileSync(`${DIR}/.assetsignore`, `\n${APP}\n`);
console.log('[add-schedule] calendar sync runs every 5 minutes');
