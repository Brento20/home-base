<script lang="ts">
	/**
	 * The top of your goal's page: its Daruma, one eye painted when it was set and the other when
	 * you get there, over the goal and its step. Tap the doll and it gets back up.
	 */
	import { GOALS } from '#lib/copy/voice.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import { formatTimeOfDay } from '#lib/time.js';
	import Daruma from './Daruma.svelte';
	import { gettingReady, hasStarted, isOver, thisWeek, type Goal, stepsOf } from './goal.js';
	import { daysLine, monthName, timesAWeek } from './words.js';

	interface Props {
		goal: Goal;
		today: string;
		/** The eyes to show, when they're not simply what's saved (one being painted). */
		eyes: 0 | 1 | 2;
	}

	let { goal, today, eyes }: Props = $props();
	/** Tipped over seven times and up again: it says so, for a little while. */
	let up = $state(false);
	let quiet: ReturnType<typeof setTimeout> | undefined;
	function gotUp() {
		up = true;
		clearTimeout(quiet);
		quiet = setTimeout(() => (up = false), 6000);
	}
	$effect(() => () => clearTimeout(quiet));

	const steps = $derived(stepsOf(goal));
	const line = $derived(
		up
			? GOALS.eight
			: goal.reachedOn
				? `Both eyes open. You got there on ${Number(goal.reachedOn.slice(8))} ${monthName(goal.reachedOn)}.`
				: gettingReady(goal) && !eyes
					? 'Eyes still blank. Paint the first when you’re ready to begin.'
					: isOver(goal, today)
						? 'It kept one eye open all year. New year, new doll.'
						: hasStarted(goal, today)
							? 'One eye’s on your goal. The other’s for when you get there.'
							: 'You’ve painted one eye. The other’s for when you get there.'
	);
</script>

<section class="hero">
	<GlassSurface radius={28} lit glow={!isOver(goal, today)} />
	<div class="body">
		<Daruma
			{eyes}
			size={148}
			tippable
			rocks={goal.days.length}
			whole={thisWeek(goal, today).state === 'good'}
			onup={gotUp}
		/>
		<span class="caption-label eyebrow"
			>{goal.year} · {goal.shared ? 'Shared with home' : 'Just you'}</span
		>
		<h2 class="title">{goal.title}</h2>
		<p class="sub">
			{steps.length > 1 ? 'Any one of these' : goal.step}, {timesAWeek(goal.times)}{goal.weekdays
				.length
				? `, usually ${daysLine(goal.weekdays)}`
				: ''}.{goal.remindAt ? ` Nudge at ${formatTimeOfDay(goal.remindAt)}.` : ''}
		</p>
		{#if steps.length > 1}
			<ul class="steps">
				{#each steps as step (step)}<li>{step}</li>{/each}
			</ul>
		{/if}
		<p class="eyes" aria-live="polite">{line}</p>
	</div>
</section>

<style>
	.hero {
		position: relative;
		border-radius: var(--radius-card);
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 22px 22px 20px;
		text-align: center;
	}

	.eyebrow {
		margin-top: var(--space-m);
		color: var(--colour-accent);
	}

	.title {
		margin: 6px 0 0;
		font-family: var(--font-display);
		font-size: var(--text-event-title);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		line-height: 1.05;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	.sub {
		margin: 8px 0 0;
		text-wrap: balance;
	}

	.steps {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin: 10px 0 4px;
		padding: 0;
		list-style: none;
		font-weight: var(--weight-strong);
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	.eyes {
		margin: 6px 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		text-wrap: balance;
	}
</style>
