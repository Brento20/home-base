<script lang="ts">
	/**
	 * First in Today's row for the days around New Year (inviteYear in goal.ts), for anyone
	 * without a goal. It goes once they've made one, or said no thanks (a cookie); setting one is
	 * always there on Tasks, Plans and the You sheet.
	 */
	import { enhance } from '$app/forms';
	import { GOALS } from '#lib/copy/voice.js';
	import TodayCard from '#lib/features/today/TodayCard.svelte';
	import TodayRow from '#lib/features/today/TodayRow.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import Daruma from './Daruma.svelte';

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
	<TodayRow href="/goal" title={words} {line}>
		{#snippet picture()}<Daruma eyes={0} size={30} />{/snippet}
		{@render no()}
	</TodayRow>
{:else}
	<TodayCard
		kind="goal-card"
		href="/goal"
		label="{label ?? 'Set a goal'}: {words}"
		clear="84px"
		{highlighted}
	>
		{#snippet corner()}<span class="doll"><Daruma eyes={0} size={76} /></span>{/snippet}
		{#snippet eyebrow()}Goals{/snippet}
		{#snippet title()}{words}{/snippet}
		{#snippet footer()}
			<!-- The whole card is the link; this is what a tap does. -->
			<span class="button-secondary cta" aria-hidden="true">{cta}</span>
			{@render no()}
		{/snippet}
	</TodayCard>
{/if}

<style>
	.doll {
		position: absolute;
		top: 16px;
		right: 18px;
	}

	.cta {
		white-space: nowrap;
	}

	/* At Larger Text there's only room for the way out: the card itself is the way in. */
	:global([data-text-size='large']) .cta {
		display: none;
	}
</style>
