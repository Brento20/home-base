<script lang="ts">
	/**
	 * Goals' home on Tasks and Plans: one row, with your goal and where it's up to, or a way to set
	 * one. Yours alone: everything around it is the whole home's.
	 */
	import { GOALS } from '#lib/copy/voice.js';
	import Icon from '#lib/ui/Icon.svelte';
	import Daruma from './Daruma.svelte';
	import { eyesOf, feelsHeavy, reviewMonth, type Goal } from './goal.js';
	import { rowLine } from './words.js';

	/** Null without a goal; undefined when it isn't known (an older copy on the phone). */
	let { goal, today }: { goal: Goal | null | undefined; today: string } = $props();
	const due = $derived(goal && !feelsHeavy(goal, today) && reviewMonth(goal, today));
</script>

{#if goal !== undefined}
	<ul class="grouped goal-row">
		<li>
			<a class="grouped-row" href={due ? '/goal/update' : '/goal'}>
				<Daruma eyes={goal ? eyesOf(goal) : 0} size={30} />
				<span class="grouped-label"
					>{goal ? goal.title : GOALS.row.title}<span class="grouped-sub"
						>{goal ? rowLine(goal, today) : GOALS.row.line}</span
					></span
				>
				<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
			</a>
		</li>
	</ul>
{/if}

<style>
	.goal-row {
		margin-bottom: var(--space-l);
	}
</style>
