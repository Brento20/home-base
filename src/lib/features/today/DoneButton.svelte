<script lang="ts">
	/** The round tick on a card in Today's row (a chore, your goal): it fills in once it's done. */
	import Icon from '#lib/ui/Icon.svelte';

	let { done, label }: { done: boolean; label: string } = $props();
</script>

<button class="done-button" class:done data-haptic aria-label={label} disabled={done}>
	<Icon name="check" size={18} />
</button>

<style>
	.done-button {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border: 1.5px solid var(--colour-accent-edge);
		border-radius: 50%;
		background: var(--colour-well);
		color: var(--colour-accent);
		transition:
			background-color var(--duration-quick) var(--ease-out),
			transform var(--duration-release) var(--spring-gentle);
	}

	.done-button:global([data-pressed]) {
		transform: scale(0.88);
		background-color: var(--colour-accent-soft);
		transition-duration: var(--duration-press);
		transition-timing-function: var(--ease-out);
	}

	.done-button.done {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
	}
</style>
