/**
 * Puts a plan's look on the whole screen (<html data-vibe>, see vibes.ts) while the component
 * that calls this is showing: the plan page, the plan form. The backdrop eases into it and back
 * out when you leave (base.css). `look` is read reactively: a vibe, 'surprise', or null.
 */
export function useVibe(look: () => string | null) {
	$effect(() => {
		const root = document.documentElement;
		const value = look();
		if (value) root.dataset.vibe = value;
		else delete root.dataset.vibe;
	});
	$effect(() => () => {
		delete document.documentElement.dataset.vibe;
	});
}
