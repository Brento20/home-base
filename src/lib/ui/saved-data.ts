import { invalidate } from '$app/navigation';
import { navigating } from '$app/state';
import { pageOfData, screenOf } from '#lib/saved-data.js';
import { refresh } from './save.svelte.js';

/**
 * The page's side of the service worker's saved data (src/lib/saved-data.ts).
 *
 * `startSavedData`: when the service worker has fetched a fresh copy behind a stale one and it
 * differs, reload whatever on screen came from it. The reload takes the copy just saved, so it
 * costs nothing on the network. Not mid-edit: someone typing keeps what's on screen.
 *
 * `forgetSavedData`: pull to refresh, so everything comes fresh from the server.
 */

/** Asks the service worker to forget saved data; resolves once it has (or it isn't there). */
export function forgetSavedData(): Promise<void> {
	const worker = typeof navigator !== 'undefined' ? navigator.serviceWorker?.controller : null;
	if (!worker) return Promise.resolve();
	return new Promise((resolve) => {
		const channel = new MessageChannel();
		const timer = setTimeout(resolve, 1000);
		channel.port1.onmessage = () => {
			clearTimeout(timer);
			resolve();
		};
		worker.postMessage({ type: 'forget-data' }, [channel.port2]);
	});
}

/** A page's address as pageOfData gives it. */
function pageOf(url: URL) {
	const data = new URL(url);
	data.pathname = `${url.pathname.replace(/\/$/, '')}/__data.json`;
	return pageOfData(data);
}

const editing = () => {
	const active = document.activeElement;
	return (
		active instanceof HTMLInputElement ||
		active instanceof HTMLTextAreaElement ||
		active instanceof HTMLSelectElement
	);
};

/** Listens for fresh copies; returns the cleanup. */
export function startSavedData() {
	const worker = navigator.serviceWorker;
	if (!worker) return () => {};

	const onMessage = (event: MessageEvent) => {
		if (event.data?.type !== 'data-updated' || typeof event.data.url !== 'string') return;
		if (editing()) return;
		const url = new URL(event.data.url, location.origin);
		const screen = screenOf(url);
		// A tab's screen: only the loads using it rerun (a tab not on screen ignores it).
		if (screen) {
			invalidate(`screen:${screen}`);
			return;
		}
		// A page's data: if it's the page on screen.
		// A page's data: if it's the page on screen, or the one being moved to (the fresh copy can
		// beat the move itself), once it's there.
		const updated = pageOfData(url);
		const moving = navigating.to?.url;
		if (moving && updated === pageOf(moving)) {
			navigating.complete?.then(() => refresh('all')).catch(() => {});
		} else if (!moving && updated === pageOf(new URL(location.href))) {
			refresh('all');
		}
	};

	worker.addEventListener('message', onMessage);
	return () => worker.removeEventListener('message', onMessage);
}
