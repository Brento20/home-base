<script lang="ts">
	/**
	 * Around New Year, a slim offer on Today to set a goal, for anyone without one. "Not this
	 * year" puts it away for good on this phone (a cookie); it's always in the You sheet.
	 */
	import { enhance } from '$app/forms';
	import Icon from '#lib/ui/Icon.svelte';
	import { arrive, leave } from '#lib/ui/motion.js';
	import { save } from '#lib/ui/save.svelte.js';

	let { year }: { year: number } = $props();
	const declining = save({ optimistic: () => true });
</script>

{#if !declining.pending}
	<aside class="invite" aria-label="A goal for {year}" in:arrive={{ y: 8 }} out:leave>
		<span class="icon" aria-hidden="true"><Icon name="flag" size={18} /></span>
		<p class="text">
			Want a goal for {year}?
			<span class="more">One small step at a time. We’ll help you keep it realistic.</span>
		</p>
		<div class="actions">
			<form method="POST" action="?/goalLater" use:enhance={declining.enhance}>
				<button class="button-quiet quiet">Not this year</button>
			</form>
			<a class="button-secondary set" href="/goal/new">Set a goal</a>
		</div>
	</aside>
{/if}

<style>
	.invite {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 4px 12px;
		align-items: center;
		padding: 14px 16px 10px;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.icon {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 10px;
		background: var(--colour-accent-soft);
		color: var(--colour-accent);
	}

	.text {
		margin: 0;
		font-weight: var(--weight-medium);
	}

	.more {
		display: block;
		font-size: var(--text-caption);
		font-weight: var(--weight-regular);
		color: var(--colour-text-muted);
	}

	.actions {
		grid-column: 1 / -1;
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}

	form {
		margin: 0;
	}

	.quiet {
		min-height: var(--tap-target);
		color: var(--colour-text-muted);
	}

	.set {
		align-self: center;
		text-decoration: none;
	}
</style>
