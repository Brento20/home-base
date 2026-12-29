<script lang="ts">
	/** What they're keeping track of, on the goal's page: where it's at, the line so far, and a way in. */
	import Sparkline from '#lib/features/training/Sparkline.svelte';
	import type { Goal } from './goal.js';
	import { changeLine, marksOf, showMark } from './measure.js';

	let { goal }: { goal: Goal } = $props();
	const marks = $derived(marksOf(goal));
	const last = $derived(marks.at(-1));
</script>

{#if goal.measure}
	<section aria-labelledby="measure-heading">
		<h2 id="measure-heading" class="section-label section-heading">{goal.measure.what}</h2>
		<p class="now">
			{#if last}<strong>{showMark(goal.measure, last.value)}</strong>{/if}
			<span class="change">{changeLine(goal.measure, marks)}</span>
		</p>
		{#if marks.length > 1}
			<div class="line">
				<Sparkline
					values={marks.map((mark) => ({ date: mark.on, value: mark.value }))}
					unit=""
					label={goal.measure.what}
				/>
			</div>
		{/if}
		<a class="button-secondary" href="/goal/measure?year={goal.year}">Mark where I’m at</a>
	</section>
{/if}

<style>
	.now {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-s);
		margin: 0 0 var(--space-m);
	}

	strong {
		font-family: var(--font-display);
		font-size: var(--text-page-title);
	}

	.change {
		color: var(--colour-text-muted);
	}

	.line {
		height: 48px;
		margin: 0 4px var(--space-l);
	}
</style>
