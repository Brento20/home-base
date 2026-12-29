/**
 * Saving a form without the screen jumping: one way for every form and tap in the app.
 *
 *   const saving = save({ optimistic: () => true });
 *   <form method="POST" action="?/complete" use:enhance={saving.enhance}>
 *   saving.busy     // a save is on its way (for "Saving…" and disabled buttons)
 *   saving.pending  // the instant change from `optimistic`, or undefined
 *
 * What it gets right, each the fix for a glitch you could see:
 *
 *   - The instant change stays up until the fresh data is on screen, not just until the reload
 *     returns. Tabs stream their data (src/lib/ui/screen.ts), so a reload can come back before
 *     the data does; clearing then showed the old copy for a beat (a tick or reaction went
 *     on → off → on). `refresh` waits for the streamed data too (`settled`).
 *   - Taps in a row don't undo each other: the instant change belongs to the newest tap, and an
 *     earlier tap finishing doesn't clear it. With `serial`, each tap waits for the one before
 *     to be answered, so the server sees them in the order they were made.
 *   - Reloads after saves are shared (`refresh`): ten ticks in the supermarket make one or two
 *     reloads, not ten.
 *   - What a save changed is marked stale in the phone's data (src/lib/data), worked out from
 *     the action's address (`domainsTouchedBy`), and only the screens built from it reload.
 *     `refresh` can say otherwise: a few `depends` keys, everything, or nothing (the tap's own
 *     change is the whole story, as with reactions; the data is still marked stale).
 *
 * `saveEach` is the same for a list of rows, with the instant change and busy flag per row:
 * `ticks.for(item.id)` for the form, `ticks.pending(item.id)` and `ticks.busy(item.id)` to show.
 */
import { tick } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { goto, invalidate, refreshAll } from '$app/navigation';
import { page } from '$app/state';
import type { ActionResult, SubmitFunction } from '$app/forms';
import * as devalue from 'devalue';
import { forgetAddress, putData, savedOnThisPhone, staleDomains } from '#lib/data/client.js';
import type { DataKey, Domain } from '#lib/data/domains.js';
import { domainsTouchedBy } from '#lib/data/domains.js';
import { onTab } from './screen.js';

/** What to reload once a save is in: everything, the loads that `depends` on these keys, or nothing. */
export type Refresh = 'all' | 'none' | readonly string[];

type SubmitInput = Parameters<SubmitFunction>[0];

export interface SaveOptions<P> {
	/** As the form sends. Return false to stop it (nothing typed, say); set extra fields here. */
	start?(input: SubmitInput, key: string): boolean | void;
	/** The change to show straight away, until the fresh data is on screen. */
	optimistic?(input: SubmitInput, key: string): P;
	/** Send one at a time: each waits for the one before to be answered. For taps that flip. */
	serial?: boolean;
	/** The server's answer, before anything reloads. Can wait (to let a +1 land). */
	answered?(result: ActionResult, detail: Detail<P>): void | Promise<void>;
	/** What to reload after a success. Defaults to everything. */
	refresh?: Refresh;
	/** Empty the form after a success. Off by default: most forms here keep what was typed. */
	reset?: boolean | ((result: ActionResult) => boolean);
	/** Follow the result to the action's own page. Off for actions posted from another screen. */
	navigate?: boolean;
	/**
	 * Keep a success or failure to yourself (`answered` handles it) rather than putting it in the
	 * page's `form`. For sheets and small helpers that show their own outcome.
	 */
	quiet?: boolean;
	/** Each save, once its fresh data is on screen (or it failed). */
	after?(result: ActionResult, detail: Detail<P>): void;
}

/** Which row a save was for, and the instant change it showed. */
export interface Detail<P> {
	key: string;
	value: P | undefined;
}

const isPromise = (value: unknown): value is Promise<unknown> =>
	typeof (value as Promise<unknown> | null)?.then === 'function';

/**
 * Resolves once the page's data is all on screen, including anything the load streamed
 * (Today's feed, a tab's screen when the phone had a copy).
 */
export async function settled() {
	await tick();
	const streaming = Object.values(page.data ?? {}).filter(isPromise);
	if (streaming.length) await Promise.allSettled(streaming);
	await tick();
}

// Reloads asked for while one is running are gathered into one more after it.
const BATCH_MS = 30;
let wantAll = false;
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping; never drives rendering
const wantKeys = new Set<string>();
let queued: Promise<void> | null = null;
let running: Promise<void> | null = null;

/**
 * Reloads the page's data and resolves once it's on screen (streamed parts included). Calls that
 * overlap share a reload: one already running carries on, and everything asked for meanwhile
 * goes in one reload after it. Used by saves, pull to refresh and the live refresh.
 */
export function refresh(what: Refresh = 'all'): Promise<void> {
	if (what === 'none') return Promise.resolve();
	if (what === 'all') wantAll = true;
	else for (const key of what) wantKeys.add(key);

	queued ??= (async () => {
		while (running) await running.catch(() => {});
		await new Promise((resolve) => setTimeout(resolve, BATCH_MS));
		const all = wantAll;
		const keys = [...wantKeys];
		wantAll = false;
		wantKeys.clear();
		queued = null;
		// Data keys ("data:tasks") rerun the tab loads built from that data (screen.ts); on any
		// other page, its own loads rerun too, since they read the database themselves.
		const everything =
			all || (keys.some((key) => key.startsWith('data:')) && !onTab(page.route.id));
		const run = (async () => {
			await (everything ? refreshAll() : Promise.all(keys.map((key) => invalidate(key))));
			await settled();
		})();
		running = run;
		try {
			await run;
		} finally {
			if (running === run) running = null;
		}
	})();
	return queued;
}

// Saves answered so far, on any form. If one was answered between another being sent and its own
// answer, the later answer's copy of the page may have been read before that save went in.
let answers = 0;

/** Saves for a list of rows, each with its own instant change and busy flag. */
export class SaveEach<P = true> {
	readonly #options: SaveOptions<P>;
	readonly #pending = new SvelteMap<string, P>();
	readonly #busy = new SvelteMap<string, number>();
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping; never drives rendering
	readonly #newest = new Map<string, number>();
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- bookkeeping; never drives rendering
	readonly #answered = new Map<string, Promise<void>>();
	#count = 0;

	constructor(options: SaveOptions<P> = {}) {
		this.#options = options;
	}

	/** The newest tap's instant change for this row, while it's on its way. */
	pending(key = ''): P | undefined {
		return this.#pending.get(key);
	}

	/** Whether this row has a save on its way. */
	busy(key = ''): boolean {
		return (this.#busy.get(key) ?? 0) > 0;
	}

	/** Whether any row has a save on its way. */
	get anyBusy(): boolean {
		return this.#busy.size > 0;
	}

	/** The `use:enhance` function for this row's form. */
	for(key = ''): SubmitFunction {
		return async (input) => {
			const options = this.#options;
			if (options.start?.(input, key) === false) return input.cancel();

			const id = ++this.#count;
			// The page the save was made on: if you've moved on by the time it's answered, it
			// mustn't pull you back (a redirect) or redraw a form you've left.
			const from = page.url.href;
			this.#newest.set(key, id);
			this.#busy.set(key, (this.#busy.get(key) ?? 0) + 1);
			const value = options.optimistic?.(input, key);
			if (options.optimistic) this.#pending.set(key, value as P);

			// The next tap on this row (with `serial`) waits until this one is answered.
			let markAnswered = () => {};
			const before = this.#answered.get(key);
			this.#answered.set(key, new Promise<void>((resolve) => (markAnswered = resolve)));

			let finished = false;
			const finish = (result: ActionResult | null) => {
				if (finished) return;
				finished = true;
				markAnswered();
				const left = (this.#busy.get(key) ?? 1) - 1;
				if (left > 0) this.#busy.set(key, left);
				else this.#busy.delete(key);
				// Only the newest tap clears the instant change: an older one finishing mustn't.
				if (this.#newest.get(key) === id) this.#pending.delete(key);
				if (result) options.after?.(result, { key, value });
			};
			// Called off (a newer submission, leaving the page): nothing comes back.
			input.controller.signal.addEventListener('abort', () => finish(null), { once: true });

			if (options.serial && before) await before;
			const touched = domainsTouchedBy(input.action);
			const answersWhenSent = answers;

			return async ({ result, update }) => {
				markAnswered();
				// Overlapped by another save: its copy of the page could hide what that one changed.
				const overlapped = answers !== answersWhenSent;
				if (result.type === 'success' || result.type === 'redirect') answers += 1;
				try {
					await options.answered?.(result, { key, value });
					const reset =
						typeof options.reset === 'function' ? options.reset(result) : (options.reset ?? false);
					const was = page.url.href;
					const own = options.quiet && (result.type === 'success' || result.type === 'failure');
					// What the save changed is stale wherever it's kept (src/lib/data), before
					// anything reloads or a redirect opens another tab.
					const left = page.url.href !== from;
					if (left) {
						await savedAfterLeaving(result, touched, from, overlapped);
						return;
					}
					let landed = false;
					if (result.type === 'success' || result.type === 'redirect') {
						savedOnThisPhone(touched);
						await staleDomains(touched);
						// The answer carries the data for where you land (landed.server.ts): in it
						// goes, so landing asks for nothing. Overlapped, it's fetched afresh instead.
						landed = !overlapped && tookLanded(result);
					}
					if (result.type === 'redirect' && !own) {
						// A delete sends you elsewhere: the deleted thing's page leaves the history,
						// so Back can't open a page that's gone, and its copy leaves the phone.
						const deleted = isDelete(input.action);
						if (deleted) forgetAddress(page.url.pathname);
						// With the landing page's data in hand, just go: SvelteKit's own redirect
						// would reload every load on the way, the layout's included.
						if (deleted || (landed && touched !== 'all')) {
							await dropPreload();
							await goto(result.location, { replace: deleted });
							return;
						}
					}
					if (!own) await update({ reset, refreshAll: false, navigate: options.navigate ?? true });
					// A redirect or a move to the action's page has loaded fresh data already.
					if (result.type === 'success' && page.url.href === was) {
						await refresh(
							options.refresh ?? (touched === 'all' ? 'all' : touched.map((d) => `data:${d}`))
						);
					}
				} finally {
					finish(result);
				}
			};
		};
	}
}

/**
 * A save that came back after you'd moved to another page. Its data goes in as usual; a failure
 * is said in a notice (SaveProblem.svelte) with a way back, since the form that would have shown
 * it is gone. Nothing is sent again by itself: a save sent twice could make two expenses.
 */
async function savedAfterLeaving(
	result: ActionResult,
	touched: Domain[] | 'all',
	from: string,
	overlapped: boolean
) {
	if (result.type === 'success' || result.type === 'redirect') {
		savedOnThisPhone(touched);
		await staleDomains(touched);
		if (!overlapped) tookLanded(result);
		return;
	}
	saveProblem.current = { href: from, at: Date.now() };
}

/** The latest save that failed after you'd left its page, for the notice. */
export const saveProblem = $state<{ current: { href: string; at: number } | null }>({
	current: null
});

/**
 * Brushing a link loads its page ahead, and SvelteKit opens that copy whatever has been saved
 * since: a goal just set landed on "Set a goal" when the way back there had been touched first.
 * Reloading something nothing depends on is its only way to let go of one.
 */
const dropPreload = () => invalidate('hb:preload', true);

/** An action that deletes what its page is about ("?/delete", "?/remove"). */
const isDelete = (action: URL) => /^\?\/(delete|remove)/i.test(action.search);

/** Puts the pieces an action's answer carried (landed.server.ts) into the phone's copy. */
function tookLanded(result: ActionResult): boolean {
	const landed = (result as { landed?: unknown }).landed;
	if (typeof landed !== 'string') return false;
	try {
		const pieces = devalue.parse(landed) as Record<string, unknown>;
		for (const [key, value] of Object.entries(pieces)) putData(key as DataKey, value);
		return Object.keys(pieces).length > 0;
	} catch {
		return false; // Not readable: the pages fetch for themselves, as before.
	}
}

/** One form's save: `enhance` for the form, `busy` and `pending` to show. */
export function save<P = true>(options: SaveOptions<P> = {}) {
	const saves = new SaveEach<P>(options);
	return {
		enhance: saves.for(),
		get busy() {
			return saves.busy();
		},
		get pending() {
			return saves.pending();
		}
	};
}

/**
 * For a form with nothing of its own to show while it saves (a Revoke or Accept button): the
 * same rules as everything else (reload shared, fresh data on screen before it's done).
 */
export const saveForm: SubmitFunction = new SaveEach({ reset: true }).for();

/** A pause, for letting an animation land before a row moves on. */
export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
