<script lang="ts">
	/**
	 * Says so when a save failed after you'd moved to another page (save.svelte.ts,
	 * `saveProblem`), where its own form can't. Shaped like UndoToast, just above the tab bar,
	 * with a link back to the page it was made on. It goes on its own after a while.
	 */
	import Icon from '#lib/ui/Icon.svelte';
	import { saveProblem } from '#lib/ui/save.svelte.js';

	const SHOWN_MS = 10_000;
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!saveProblem.current) return;
		clearTimeout(timer);
		timer = setTimeout(() => (saveProblem.current = null), SHOWN_MS);
		return () => clearTimeout(timer);
	});
</script>

{#if saveProblem.current}
	<div class="save-problem" role="alert" data-still="save-problem">
		<Icon name="close" size={16} />
		<span class="message one-line">That change didn’t save</span>
		<a class="back" href={saveProblem.current.href} onclick={() => (saveProblem.current = null)}
			>Back to it</a
		>
	</div>
{/if}

<style>
	.save-problem {
		position: fixed;
		left: 50%;
		bottom: calc(env(safe-area-inset-bottom) + 12px + 62px + 12px);
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 10px;
		width: min(calc(100% - 2 * var(--page-gutter)), 420px);
		min-height: 46px;
		padding: 0 4px 0 16px;
		border-radius: var(--radius-pill);
		background: var(--surface-raised);
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator-strong),
			0 10px 28px -12px var(--shadow-colour);
		transform: translateX(-50%);
		animation: rise var(--duration-settle) var(--ease-out) both;
	}

	.save-problem > :global(svg) {
		flex: none;
		color: var(--colour-accent);
	}

	.message {
		flex: 1;
		min-width: 0;
		font-size: var(--text-small);
	}

	.back {
		display: inline-grid;
		place-items: center;
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0 12px;
		color: var(--colour-accent);
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		text-decoration: none;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translate(-50%, 12px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.save-problem {
			animation: none;
		}
	}
</style>
