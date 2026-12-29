<script lang="ts">
	/**
	 * First in Today's row for the days around New Year (inviteYear in goal.ts), for anyone
	 * without a goal. It goes once they've made one, or said no thanks (a cookie); setting one is
	 * always there on Tasks, Plans and the You sheet.
	 */
	import { enhance } from '$app/forms';
	import { GOALS } from '#lib/copy/voice.js';
	import { save } from '#lib/ui/save.svelte.js';
	import Daruma from './Daruma.svelte';
	import GoalTile from './GoalTile.svelte';

	interface Props {
		highlighted?: boolean;
		label?: string;
		compact?: boolean;
	}

	let { highlighted = false, label, compact = false }: Props = $props();
	const declining = save();
	const { title: words, line, cta } = GOALS.invite;
</script>

{#snippet no()}
	<form method="POST" action="?/goalLater" use:enhance={declining.enhance}>
		<button class="button-quiet" disabled={declining.busy}>No thanks</button>
	</form>
{/snippet}

{#if compact}
	<div class="row">
		<a href="/goal">
			<Daruma eyes={0} size={30} />
			<span>{words}<span class="sub">{line}</span></span>
		</a>
		{@render no()}
	</div>
{:else}
	<GoalTile
		href="/goal"
		label="{label ?? 'Set a goal'}: {words}"
		eyebrow="Goals"
		eyes={0}
		{highlighted}
	>
		{#snippet title()}{words}{/snippet}
		{#snippet footer()}
			<!-- The whole card is the link; this is what a tap does. -->
			<span class="button-secondary cta" aria-hidden="true">{cta}</span>
			{@render no()}
		{/snippet}
	</GoalTile>
{/if}

<style>
	form {
		flex: none;
		margin: 0;
	}

	.cta {
		white-space: nowrap;
	}

	/* At Larger Text there's only room for the way out: the card itself is the way in. */
	:global([data-text-size='large']) .cta {
		display: none;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 52px;
		margin-bottom: 8px;
		padding: 0 6px 0 16px;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.row a {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 12px;
		min-width: 0;
		min-height: 52px;
		color: var(--colour-text);
		text-decoration: none;
	}

	.sub {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}
</style>
