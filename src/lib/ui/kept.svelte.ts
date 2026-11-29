import { browser } from '$app/env';

/**
 * The last version of each screen this phone has shown, so going back to a tab shows what was
 * there straight away and the fresh data updates it in place (with the animations in
 * src/lib/ui/motion.ts) rather than the slide waiting for the server.
 *
 * A tab's load returns its data either as the value (it arrived in time) or as a promise still
 * on its way (src/lib/ui/screen.ts). `kept` turns either into one steady value:
 *
 *   const screen = kept(() => 'today', () => data.screen);
 *   screen.current  // the freshest data there is: this load's, or the last copy, or undefined
 *   screen.waiting  // fresh data is still on its way
 *   screen.failed   // it couldn't be fetched (what's showing, if anything, is the last copy)
 *
 * The data itself lives in the data layer (src/lib/data); these are only the last values drawn,
 * so a part that's streaming (after a save) keeps showing what it showed until it lands.
 */

// A plain record, not a reactive Map: the copies themselves never drive rendering.
const copies: Record<string, unknown> = Object.create(null);

/** Keeps the last value shown under a key. */
function remember(key: string, value: unknown) {
	if (!browser || !key || value == null) return;
	copies[key] = value;
}

const isPromise = <T>(value: T | Promise<T>): value is Promise<T> =>
	typeof (value as Promise<T>)?.then === 'function';

export function kept<T>(key: () => string, source: () => T | Promise<T>) {
	const first = source();
	const firstKey = key();
	let current = $state<T | undefined>(
		isPromise(first) ? (copies[firstKey] as T | undefined) : first
	);
	let waiting = $state(isPromise(first));
	let failed = $state(false);
	let shownKey = firstKey;
	if (!isPromise(first)) remember(firstKey, first);

	$effect.pre(() => {
		const name = key();
		const incoming = source();
		// Another screen of the same kind (another month): start from its copy, if there is one.
		if (name !== shownKey) {
			shownKey = name;
			current = copies[name] as T | undefined;
		}
		failed = false;
		if (!isPromise(incoming)) {
			current = incoming;
			waiting = false;
			remember(name, incoming);
			return;
		}
		waiting = true;
		let live = true;
		incoming.then(
			(value) => {
				if (!live) return;
				current = value;
				waiting = false;
				remember(name, value);
			},
			() => {
				if (!live) return;
				waiting = false;
				failed = true;
			}
		);
		return () => (live = false);
	});

	return {
		get current() {
			return current;
		},
		get waiting() {
			return waiting;
		},
		get failed() {
			return failed;
		}
	};
}

/** What kept() returns, for components that take one (Reveal.svelte). */
export type Kept<T> = ReturnType<typeof kept<T>>;
