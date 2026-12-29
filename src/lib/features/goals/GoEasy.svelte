<script lang="ts">
	/**
	 * After a run of "Not today", or a couple of quiet weeks: is this still the right goal? Four
	 * ways on, all equally fine, and none of them says anyone fell short. Answering any of them
	 * keeps it quiet for a month (`feelsHeavy` in goal.ts).
	 */
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { GOALS } from '#lib/copy/voice.js';
	import { save } from '#lib/ui/save.svelte.js';
	import { timesAfter, type Goal } from './goal.js';
	import { howOften } from './words.js';

	/** `letGo` is the page's own two-tap button, moved up here from its foot. */
	let { goal, letGo }: { goal: Goal; letGo: Snippet } = $props();
	const saving = save();
</script>

<section aria-labelledby="easy-heading">
	<h2 id="easy-heading" class="section-label section-heading">{GOALS.heavy.title}</h2>
	<p>{GOALS.heavy.line}</p>
	<form method="POST" action="?/goEasy" use:enhance={saving.enhance}>
		<input type="hidden" name="goalId" value={goal.id} />
		<button class="button-secondary" name="to" value="smaller" disabled={saving.busy}
			>{goal.times > 1
				? `Make it ${howOften(timesAfter(goal.times, 'easier', goal.per), goal.per)}`
				: 'Pick a smaller step'}</button
		>
		<button class="button-secondary" name="to" value="break" disabled={saving.busy}
			>Have two weeks off</button
		>
		<button class="button-quiet" name="to" value="keep" disabled={saving.busy}
			>Keep it as it is</button
		>
	</form>
	{@render letGo()}
</section>

<style>
	p {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
	}

	form {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--space-s);
		margin: 0;
	}

	.button-quiet {
		align-self: flex-start;
	}
</style>
