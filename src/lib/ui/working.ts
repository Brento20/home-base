import type { Attachment } from 'svelte/attachments';

/** Under this, a job counts as instant: no fill, and no finishing sweep either. */
const QUICK_MS = 350;
const DONE_MS = 650;

/**
 * Button to progress: while a slow job runs, a fill sweeps across the button behind its label,
 * easing toward the end without reaching it; when the job's done it runs to the end and fades.
 * It shows how long things are taking, not a percentage (we can't know how far along a
 * Hevy send or an upload is). Fast jobs never show it: the fill waits a moment before it starts.
 * Styles: [data-working] and [data-work-done] in forms.css.
 *
 *     <button class="button-primary" {@attach working(saving.busy)}>
 */
export function working(busy: boolean): Attachment<HTMLElement> {
	return (element) => {
		if (!busy) return;
		const started = performance.now();
		delete element.dataset.workDone;
		element.dataset.working = '';
		return () => {
			delete element.dataset.working;
			if (performance.now() - started < QUICK_MS) return;
			element.dataset.workDone = '';
			setTimeout(() => delete element.dataset.workDone, DONE_MS);
		};
	};
}
