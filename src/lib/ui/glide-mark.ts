import type { Attachment } from 'svelte/attachments';

/**
 * Pill glide for a row of choices (radio labels): one mark, the chosen choice's highlight,
 * springs from the old choice to the new one instead of the highlight jumping. Put an empty
 * `<span class="glide-mark" aria-hidden="true">` first in the group, style it as the highlight,
 * and attach this to the group with the chosen index (-1 for none):
 *
 *     <div class="segmented" role="radiogroup" {@attach glideMark(index)}>
 *
 * The mark takes the chosen label's box, or with `part` a part inside it (Appearance moves its
 * tick). It measures, so pills of any width, and rows that wrap, work; it measures again when
 * the group's size changes (text size, rotation). It doesn't glide into its first place.
 * Styles: .glide-mark in forms.css.
 */
export function glideMark(index: number, part?: string): Attachment<HTMLElement> {
	return (group) => {
		const mark = group.querySelector<HTMLElement>(':scope > .glide-mark');
		if (!mark) return;

		function place() {
			if (!mark) return;
			const choice = group.querySelectorAll<HTMLElement>(':scope > label')[index];
			const target = choice && part ? choice.querySelector<HTMLElement>(part) : choice;
			if (!target) {
				mark.style.opacity = '0';
				return;
			}
			const from = group.getBoundingClientRect();
			const box = target.getBoundingClientRect();
			// Measured in the group's own scale, so a group that's mid-transition still lands right.
			const scale = group.offsetWidth ? from.width / group.offsetWidth : 1;
			mark.style.opacity = '';
			mark.style.width = `${box.width / scale}px`;
			mark.style.height = `${box.height / scale}px`;
			mark.style.transform = `translate(${(box.left - from.left) / scale - group.clientLeft}px, ${
				(box.top - from.top) / scale - group.clientTop
			}px)`;
		}

		place();
		// Glide from here on; the first placing above is instant.
		const frame = requestAnimationFrame(() => (mark.dataset.placed = ''));
		const resized = new ResizeObserver(() => {
			delete mark.dataset.placed;
			place();
			requestAnimationFrame(() => (mark.dataset.placed = ''));
		});
		resized.observe(group);
		return () => {
			cancelAnimationFrame(frame);
			resized.disconnect();
		};
	};
}
