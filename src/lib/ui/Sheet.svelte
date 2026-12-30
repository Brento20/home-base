<script lang="ts">
	/**
	 * A sheet that rises from the bottom of the screen over everything, the tab bar included.
	 * A native modal <dialog>: focus stays inside, Escape and tapping the dimmed backdrop close
	 * it, and swipe gestures leave it alone. It slides up on open and back down on close.
	 */
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	interface Props {
		open: boolean;
		title: string;
		/** The whole sheet is the content's: no heading, close button or padding. It brings its own. */
		bare?: boolean;
		onclose: () => void;
		children: Snippet;
	}

	let { open, title, bare = false, onclose, children }: Props = $props();

	let dialog = $state<HTMLDialogElement>();
	let closing = $state(false);
	// --duration-sheet (tokens.css): how long the close plays before the dialog really closes.
	const SHEET_MS = 500;
	const id = `sheet-${Math.random().toString(36).slice(2, 8)}`;

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			closing = false;
			dialog.showModal();
		} else if (!open && dialog.open && !closing) {
			closing = true;
			const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
			setTimeout(
				() => {
					dialog?.close();
					closing = false;
				},
				reduced ? 0 : SHEET_MS
			);
		}
	});
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	class:closing
	aria-labelledby={bare ? undefined : id}
	aria-label={bare ? title : undefined}
	onclose={() => open && onclose()}
	oncancel={(event) => {
		event.preventDefault();
		onclose();
	}}
	onclick={(event) => event.target === dialog && onclose()}
>
	<div class="panel" class:bare>
		{#if !bare}<header>
				<h2 {id}>{title}</h2>
				<button type="button" class="close" aria-label="Close" onclick={onclose}>
					<Icon name="close" size={20} />
				</button>
			</header>{/if}
		{@render children()}
	</div>
</dialog>

<style>
	.sheet {
		width: 100%;
		max-width: 520px;
		max-height: 90dvh;
		margin: auto auto 0;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--colour-text);
		overflow: visible;
	}

	.sheet::backdrop {
		background: var(--surface-scrim);
		animation: fade-in var(--duration-sheet) var(--ease-drawer);
	}

	.panel {
		max-height: 90dvh;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 18px var(--page-gutter) calc(env(safe-area-inset-bottom) + 22px);
		border-radius: 30px 30px 0 0;
		background: var(--surface-sheet);
		box-shadow:
			inset 0 1px 0 var(--edge-light),
			0 -20px 60px -20px var(--shadow-colour);
		animation: sheet-in var(--duration-sheet) var(--ease-drawer);
	}

	.panel.bare {
		padding: 0;
	}

	/* It leaves the way it came: down through the bottom edge on the same curve, the dimming
	   fading with it, so the two read as one surface. */
	.closing .panel {
		animation: sheet-out var(--duration-sheet) var(--ease-drawer) forwards;
	}

	.closing::backdrop {
		animation: dim-out var(--duration-sheet) var(--ease-drawer) forwards;
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-bottom: var(--space-m);
	}

	h2 {
		margin: 0;
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		font-family: var(--font-display);
		letter-spacing: var(--tracking-display-m);
		line-height: 1.2;
	}

	.close {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		margin-right: -10px;
		border: 0;
		border-radius: 50%;
		background: var(--colour-fill);
		color: var(--colour-text-muted);
	}

	@keyframes sheet-in {
		from {
			transform: translateY(100%);
		}
	}

	@keyframes sheet-out {
		to {
			transform: translateY(100%);
		}
	}

	@keyframes dim-out {
		to {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.panel,
		.sheet::backdrop {
			animation: none;
		}
	}
</style>
