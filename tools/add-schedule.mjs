/**
 * Gives the built Worker its schedule. SvelteKit's Cloudflare adapter writes a Worker that only
 * answers requests; task reminders (src/routes/task-reminders), calendar sync
 * (src/routes/calendar-sync) and Letterbox's daily word (src/routes/letterbox-roll) also need one every 5 minutes
 * (wrangler.jsonc › triggers). This runs after `vite build`: it moves the adapter's Worker aside
 * and puts a small one in its place that answers requests the same way and, on the schedule,
 * posts to each of them with the project's secret key.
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
	`// Written by tools/add-schedule.mjs: the app's Worker, with its jobs on a schedule.
import app from './${APP}';

export default {
	fetch: (request, env, ctx) => app.fetch(request, env, ctx),

	scheduled(controller, env, ctx) {
		if (!env.SUPABASE_SECRET_KEY) return;
		// Each job is a POST to its own door, with the secret key: task reminders, calendar sync, and Letterbox's
		// word (a new one just after 2am Sydney time; the rest of the day it finds it already set).
		const post = (path) =>
			app
				.fetch(
					new Request(\`https://scheduled.home-base.invalid/\${path}\`, {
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
				.then(async (response) => console.log(\`[\${path}]\`, response.status, await response.text()))
				.catch((problem) => console.error(\`[\${path}]\`, problem?.message ?? problem));
		// Reminders go first: they're the ones someone's waiting on, and a run's CPU time is short.
		ctx.waitUntil(
			post('task-reminders').then(() =>
				Promise.all([post('calendar-sync'), post('letterbox-roll')])
			)
		);
	}
};
`
);
// Keep the moved Worker out of the public files, as the adapter does for its own.
appendFileSync(`${DIR}/.assetsignore`, `\n${APP}\n`);
console.log(
	'[add-schedule] task reminders, calendar sync and Letterbox’s word run every 5 minutes'
);
