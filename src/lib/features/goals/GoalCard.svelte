<script lang="ts">
	/**
	 * Your goal on Today: this week's step with a tick, drawn as the row's other cards are (or a
	 * slim row, for anyone who's chosen the list). On the first days of a month it asks how the
	 * last one went instead. Only you see it, and it earns no points: it isn't a chore.
	 */
	import { enhance } from '$app/forms';
	import { GOALS } from '#lib/copy/voice.js';
	import Icon from '#lib/ui/Icon.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import Daruma from './Daruma.svelte';
	import GoalTile from './GoalTile.svelte';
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
	const eyebrow = $derived(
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
			<button
				class="done-button"
				class:done
				data-haptic
				aria-label={done ? 'Done today' : `Tick off today: ${stepsOf(goal).join(' or ')}`}
				disabled={done}
			>
				<Icon name="check" size={18} />
			</button>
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

{#if compact}
	<div class="row" class:done>
		<a {href}>
			<Daruma eyes={eyesOf(goal)} size={30} rocks={live.days.length} whole={now.met} />
			<span class="row-text">{words}<span class="row-line">{eyebrow}</span></span>
		</a>
		{@render skip()}
		{@render tick()}
	</div>
{:else}
	<GoalTile
		{href}
		label="{label ?? 'Your goal'}: {words}"
		{eyebrow}
		eyes={eyesOf(goal)}
		rocks={live.days.length}
		whole={now.met}
		{highlighted}
	>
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
	</GoalTile>
{/if}

<style>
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

	form {
		flex: none;
		margin: 0;
	}

	.done-button {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border: 1.5px solid var(--colour-accent-edge);
		border-radius: 50%;
		background: var(--colour-well);
		color: var(--colour-accent);
		transition: transform var(--duration-release) var(--spring-gentle);
	}

	.done-button:global([data-pressed]) {
		transform: scale(0.88);
		transition-duration: var(--duration-press);
	}

	.done-button.done {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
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

	.row-line {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}
</style>
