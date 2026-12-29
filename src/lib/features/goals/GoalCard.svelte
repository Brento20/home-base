<script lang="ts">
	/**
	 * Your goal on Today: this week's step with a tick, drawn as the row's other cards are (or a
	 * slim row, for anyone who's chosen the list). On the first days of a month it asks how the
	 * last one went instead. Only you see it, and it earns no points: it isn't a chore.
	 */
	import { enhance } from '$app/forms';
	import { GOALS } from '#lib/copy/voice.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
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
	const started = $derived(hasStarted(goal, today));
	/** It's been hard to get to: it asks, instead of asking for more. */
	const heavy = $derived(!done && feelsHeavy(goal, today));
	const month = $derived(heavy ? null : reviewMonth(goal, today));
	const asking = $derived(heavy || Boolean(month));
	const title = $derived(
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
			? `Your goal · ${countLine(week.done, week.times)}`
			: `Your ${goal.year} goal`
	);
	/** How many other steps would do, while the first is what the card says. */
	const others = $derived(title === goal.step ? stepsOf(goal).length - 1 : 0);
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
		<a href="/goal">
			<Daruma
				eyes={eyesOf(goal)}
				size={30}
				rocks={live.days.length}
				whole={week.state === 'good'}
			/>
			<span class="row-text">{title}<span class="row-line">{eyebrow}</span></span>
		</a>
		{@render skip()}
		{@render tick()}
	</div>
{:else}
	<div class="goal-card" class:highlighted class:done class:asking>
		<GlassSurface radius={28} squish lit />
		<a class="cover" href="/goal" aria-label="{label ?? 'Your goal'}: {title}"></a>
		<div class="body">
			<span class="doll"
				><Daruma
					eyes={eyesOf(goal)}
					size={76}
					rocks={live.days.length}
					whole={week.state === 'good'}
				/></span
			>
			<span class="when caption-label">{eyebrow}</span>
			<span class="title"
				>{title}
				{#if others}<span class="others">or {others} {others === 1 ? 'other' : 'others'}</span
					>{/if}</span
			>
			<span class="footer">
				<!-- With something to tick, the step says it all: the line gives way to the way out. -->
				{#if !skippable || asking}<span class="line">{line}</span>{/if}
				{@render skip()}
				{@render tick()}
			</span>
		</div>
	</div>
{/if}

<style>
	.goal-card {
		--highlight-speed: 450ms;
		position: relative;
		height: 100%;
		border-radius: var(--radius-card);
		-webkit-touch-callout: none;
	}

	/* The whole card opens the goal; only the tick takes its own taps (as TaskCard). */
	.cover {
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
	}

	.body {
		position: relative;
		z-index: 2;
		pointer-events: none;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 18px 22px 16px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.doll {
		position: absolute;
		top: 16px;
		right: 18px;
	}

	.body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 70%);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--highlight-speed) var(--ease-out);
	}

	.highlighted .body::before {
		opacity: 1;
	}

	.when {
		transition: color var(--highlight-speed) var(--ease-out);
	}

	.highlighted .when {
		color: var(--colour-accent);
	}

	/* Clear of the doll. */
	.when,
	.title {
		max-width: calc(100% - 84px);
	}

	.title {
		margin-top: 10px;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.others {
		font-family: var(--font-sans);
		font-size: var(--text-small);
		font-weight: normal;
		letter-spacing: normal;
		color: var(--colour-text-muted);
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-top: auto;
		padding-top: 12px;
	}

	/* At Larger Text the question and the way out are enough. */
	:global([data-text-size='large']) .asking .line {
		display: none;
	}

	.line {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	form {
		flex: none;
		margin: 0;
		pointer-events: auto;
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

	.done .done-button {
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
