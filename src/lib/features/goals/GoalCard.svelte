<script lang="ts">
	/**
	 * Your goal on Today: this week's step with a tick, drawn as the row's other cards are (or a
	 * slim row, for anyone who's chosen the list). On the first days of a month it asks how the
	 * last one went instead. Only you see it, and it earns no points: it isn't a chore.
	 */
	import { enhance } from '$app/forms';
	import { GOALS } from '#lib/copy/voice.js';
	import DoneButton from '#lib/features/today/DoneButton.svelte';
	import TodayCard from '#lib/features/today/TodayCard.svelte';
	import TodayRow from '#lib/features/today/TodayRow.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import Daruma from './Daruma.svelte';
	import {
		eyesOf,
		feelsHeavy,
		gettingReady,
		hasStarted,
		reviewMonth,
		thisWeek,
		type Goal,
		progress,
		stepsOf
	} from './goal.js';
	import { countLine, monthName, weekLine } from './words.js';

	interface Props {
		goal: Goal;
		today: string;
		highlighted?: boolean;
		label?: string;
		compact?: boolean;
	}

	let { goal, today, highlighted = false, label, compact = false }: Props = $props();

	const ticking = save({ optimistic: () => true });
	const done = $derived(ticking.pending === true || goal.days.includes(today));
	const live = $derived(
		done && !goal.days.includes(today) ? { ...goal, days: [...goal.days, today] } : goal
	);
	const week = $derived(thisWeek(live, today));
	const now = $derived(progress(live, today));
	const started = $derived(hasStarted(goal, today));
	/** It's been hard to get to: it asks, instead of asking for more. */
	const heavy = $derived(!done && feelsHeavy(goal, today));
	const month = $derived(heavy ? null : reviewMonth(goal, today));
	/** The monthly question has a page of its own to answer on. */
	const href = $derived(month ? '/goal/update' : '/goal');
	const asking = $derived(heavy || Boolean(month));
	const words = $derived(
		heavy
			? GOALS.heavy.cardTitle
			: month
				? `How was ${monthName(month)}?`
				: gettingReady(goal)
					? 'Ready when you are'
					: goal.step
	);
	/** Anything it asks can be put off, and that's one tap with no reasons given. */
	const skippable = $derived(started && !done && (asking || week.state === 'now'));
	const skipping = save();
	const top = $derived(
		started && !asking
			? `Your goal · ${countLine(now.done, now.times, now.per)}`
			: month
				? 'Goal update'
				: 'Your goal'
	);
	/** How many other steps would do, while the first is what the card says. */
	const others = $derived(words === goal.step ? stepsOf(goal).length - 1 : 0);
	const line = $derived(
		heavy ? GOALS.heavy.card : month ? 'A minute to look back, if you like.' : weekLine(live, today)
	);
</script>

{#snippet tick()}
	{#if started && !asking}
		<form method="POST" action="?/goalDone" use:enhance={ticking.enhance}>
			<input type="hidden" name="goalId" value={goal.id} />
			<DoneButton
				{done}
				label={done ? 'Done today' : `Tick off today: ${stepsOf(goal).join(' or ')}`}
			/>
		</form>
	{/if}
{/snippet}

{#snippet skip()}
	{#if skippable}
		<form method="POST" action="?/skipGoal" use:enhance={skipping.enhance}>
			<input type="hidden" name="goalId" value={goal.id} />
			<button class="button-quiet" disabled={skipping.busy}>Not today</button>
		</form>
	{/if}
{/snippet}

{#snippet doll(size: number)}
	<Daruma eyes={eyesOf(goal)} {size} rocks={live.days.length} whole={now.met} />
{/snippet}

{#if compact}
	<TodayRow {href} title={words} line={top}>
		{#snippet picture()}{@render doll(30)}{/snippet}
		{@render skip()}
		{@render tick()}
	</TodayRow>
{:else}
	<TodayCard
		kind="goal-card"
		{href}
		label="{label ?? 'Your goal'}: {words}"
		clear="84px"
		{highlighted}
	>
		{#snippet corner()}<span class="doll">{@render doll(76)}</span>{/snippet}
		{#snippet eyebrow()}{top}{/snippet}
		{#snippet title()}
			{words}
			{#if others}<span class="others">or {others} {others === 1 ? 'other' : 'others'}</span>{/if}
		{/snippet}
		{#snippet footer()}
			<!-- With something to tick, the step says it all: the line gives way to the way out. -->
			{#if !skippable || asking}<span class="line" class:asking>{line}</span>{/if}
			{@render skip()}
			{@render tick()}
		{/snippet}
	</TodayCard>
{/if}

<style>
	.doll {
		position: absolute;
		top: 16px;
		right: 18px;
	}

	.others {
		font-family: var(--font-sans);
		font-size: var(--text-small);
		font-weight: normal;
		letter-spacing: normal;
		color: var(--colour-text-muted);
	}

	/* At Larger Text the question and the way out are enough. */
	:global([data-text-size='large']) .line.asking {
		display: none;
	}

	.line {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
</style>
