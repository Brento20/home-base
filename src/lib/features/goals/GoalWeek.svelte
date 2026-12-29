<script lang="ts">
	/**
	 * This week's seven days, Monday first (last week's too when it's counted by the month or year): tap one to say you did it, tap again to take it back.
	 * Days still to come can't be ticked, and a day the app counted by itself (a workout, a
	 * dinner) stays counted. A week can be taken off, so a holiday or the flu isn't a miss.
	 */
	import { enhance } from '$app/forms';
	import Icon from '#lib/ui/Icon.svelte';
	import { save, SaveEach } from '#lib/ui/save.svelte.js';
	import { addDays, formatDayLabel } from '#lib/time.js';
	import { isDayFor, perOf, progress, stepsOf, thisWeek, type Goal } from './goal.js';
	import { themeOf } from './helpers.js';
	import {
		canTick,
		countLine,
		DAY_NAMES,
		monthLine,
		tickableFrom,
		weekLine,
		WEEK_ORDER
	} from './words.js';

	let { goal, today }: { goal: Goal; today: string } = $props();

	// Ticked straight away; taps on the same day reach the server in order.
	const ticks = new SaveEach<boolean>({
		serial: true,
		optimistic: ({ formData }) => formData.get('done') === 'yes'
	});
	const resting = save();
	const skipping = save();

	const first = $derived(tickableFrom(goal, today));
	const weekly = $derived(perOf(goal) === 'week');
	const days = $derived(
		(weekly ? WEEK_ORDER : [...WEEK_ORDER, ...WEEK_ORDER]).map((weekday, index) => {
			const date = addDays(first, index);
			const done = ticks.pending(date) ?? goal.days.includes(date);
			return {
				date,
				done,
				name: DAY_NAMES[weekday],
				usual: goal.weekdays.includes(weekday),
				counted: goal.days.includes(date) && !goal.ticked.includes(date),
				open: canTick(goal, date, today)
			};
		})
	);
	/** The goal as it stands with the taps still on their way. */
	const live = $derived({
		...goal,
		days: [
			...goal.days.filter((day) => day < first),
			...days.filter((day) => day.done).map((day) => day.date)
		]
	});
	const week = $derived(thisWeek(live, today));
	const now = $derived(progress(live, today));
	const skipped = $derived(goal.skipped.includes(today) && !live.days.includes(today));
</script>

<section aria-labelledby="week-heading">
	<div class="section-heading-row">
		<h2 id="week-heading" class="section-label section-heading">
			{weekly ? 'This week' : 'Lately'}
		</h2>
		<span class="count">{countLine(now.done, now.times, now.per)}</span>
	</div>
	<ul class="days">
		{#each days as day, index (day.date)}
			<li>
				{#if index < 7}<span class="name" class:usual={day.usual} aria-hidden="true"
						>{day.name}</span
					>{/if}
				{#if day.open && !day.counted}
					<form method="POST" action="?/tick" use:enhance={ticks.for(day.date)}>
						<input type="hidden" name="goalId" value={goal.id} />
						<input type="hidden" name="day" value={day.date} />
						<input type="hidden" name="done" value={day.done ? 'no' : 'yes'} />
						<button
							class="day"
							class:done={day.done}
							data-haptic
							aria-pressed={day.done}
							aria-label="{formatDayLabel(day.date, today)}, {stepsOf(goal).join(' or ')}"
						>
							{#if day.done}<Icon name="check" size={18} />{:else}{Number(day.date.slice(8))}{/if}
						</button>
					</form>
				{:else}
					<span
						class="day still"
						class:done={day.done}
						role="img"
						aria-label="{formatDayLabel(day.date, today)}{day.done ? ', done' : ''}"
					>
						{#if day.done}<Icon name="check" size={18} />{:else}{Number(day.date.slice(8))}{/if}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
	<p class="line" aria-live="polite">
		{weekLine(live, today)}
		{#if (live.keptCents && !live.potCents) || themeOf(live) === 'drinking'}{monthLine(
				live,
				today
			)}{/if}
	</p>
	<div class="outs">
		{#if skipped || isDayFor(live, today)}
			<form method="POST" action="?/skip" use:enhance={skipping.enhance}>
				<input type="hidden" name="goalId" value={goal.id} />
				<input type="hidden" name="day" value={today} />
				<input type="hidden" name="skip" value={skipped ? 'no' : 'yes'} />
				<button class="button-quiet rest" disabled={skipping.busy}
					>{skipped ? 'Maybe today after all' : 'Not today'}</button
				>
			</form>
		{/if}
		{#if week.state === 'off' || (weekly && week.state === 'now')}
			<form method="POST" action="?/rest" use:enhance={resting.enhance}>
				<input type="hidden" name="goalId" value={goal.id} />
				<input type="hidden" name="off" value={week.state === 'off' ? 'no' : 'yes'} />
				<button class="button-quiet rest" disabled={resting.busy}
					>{week.state === 'off' ? 'Back on this week' : 'Take this week off'}</button
				>
			</form>
		{/if}
	</div>
</section>

<style>
	.count {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.days {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		min-width: 0;
	}

	form {
		margin: 0;
	}

	li form {
		width: 100%;
	}

	.name {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	/* A usual day. */
	.name.usual {
		color: var(--colour-accent);
		font-weight: var(--weight-strong);
	}

	.day {
		display: grid;
		place-items: center;
		width: 100%;
		max-width: 48px;
		min-height: var(--tap-target);
		margin: 0 auto;
		padding: 0;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 1.5px var(--colour-accent-edge);
		font-size: var(--text-small);
		color: var(--colour-text);
		transition: transform var(--duration-release) var(--spring-gentle);
	}

	.day:global([data-pressed]) {
		transform: scale(0.9);
		transition-duration: var(--duration-press);
	}

	.day.still {
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-text-faint);
	}

	.day.done {
		background: var(--colour-accent);
		box-shadow: none;
		color: var(--colour-on-accent);
	}

	.line {
		margin: var(--space-m) 0 0;
		color: var(--colour-text-muted);
	}

	.outs {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-l);
	}

	.rest {
		margin-left: -4px;
		min-height: var(--tap-target);
	}
</style>
