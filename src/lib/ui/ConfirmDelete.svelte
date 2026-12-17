<script lang="ts">
	/**
	 * The one way things are deleted: a quiet button at the foot of the thing's own page, under a
	 * hairline, that needs two taps instead of a browser confirm dialog. Lists, tasks, plans,
	 * notes, recipes, expenses and repayments all use it, so deleting feels the same everywhere.
	 */
	import { enhance } from '$app/forms';
	import { saveForm } from '#lib/ui/save.svelte.js';

	interface Props {
		/** Form action, e.g. "?/delete". */
		action: string;
		label?: string;
		/** What the armed button says. */
		confirmLabel?: string;
	}

	let { action, label = 'Delete', confirmLabel = 'Tap again to delete' }: Props = $props();

	// Two taps instead of a browser confirm dialog: the first arms it, the second deletes.
	let armed = $state(false);
	// How long it stays armed. The draining fill behind "Tap again to delete" shows it running out.
	const ARMED_MS = 4000;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function arm(event: MouseEvent) {
		if (armed) return;
		event.preventDefault();
		armed = true;
		clearTimeout(timer);
		timer = setTimeout(() => (armed = false), ARMED_MS);
	}
</script>

<form class="confirm-delete" method="POST" {action} use:enhance={saveForm}>
	<button
		class="delete"
		class:armed
		onclick={arm}
		aria-live="polite"
		style:--armed-ms="{ARMED_MS}ms"
	>
		{armed ? confirmLabel : label}
	</button>
</form>

<style>
	.confirm-delete {
		margin: var(--space-xl) 0 0;
		padding-top: var(--space-m);
		border-top: var(--hairline) solid var(--colour-separator);
	}

	.delete {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		min-height: var(--tap-target);
		padding: 0 4px;
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		transition:
			color var(--duration-quick) var(--ease-out),
			padding var(--duration-settle) var(--spring-soft),
			background-color var(--duration-quick) var(--ease-out);
	}

	/* Armed: red, in a pill whose fill drains away over the seconds you have to tap again. When
	   it's empty the button goes back to how it was. */
	.armed {
		padding: 0 16px;
		background: color-mix(in srgb, var(--colour-danger) 10%, transparent);
		color: var(--colour-danger);
		font-weight: var(--weight-medium);
	}

	.armed::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: color-mix(in srgb, var(--colour-danger) 16%, transparent);
		transform-origin: left;
		animation: drain var(--armed-ms) linear both;
	}

	@keyframes drain {
		to {
			transform: scaleX(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.delete {
			transition: none;
		}

		.armed::before {
			animation: none;
			opacity: 0;
		}
	}
</style>
