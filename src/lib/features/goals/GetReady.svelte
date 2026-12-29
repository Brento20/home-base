<script lang="ts">
	/**
	 * Between setting a goal and starting it: everything that might help, one row each and all of it
	 * optional, then painting the first eye, which is what sets the goal going. Each row opens just
	 * that one thing (GoalForm's `only`).
	 */
	import { enhance } from '$app/forms';
	import { formatMoneyShort } from '#lib/features/expenses/money.js';
	import { formatDayLabel, formatTimeOfDay } from '#lib/time.js';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import { gearLine, needsGear } from './gear.js';
	import type { Goal } from './goal.js';
	import { suggestedParts } from './parts.js';
	import { daysLine } from './words.js';

	interface Props {
		goal: Goal;
		today: string;
		/** Paints the eye on the page straight away; null hands back to what's saved. */
		onpaint(painted: boolean | null): void;
	}

	let { goal, today, onpaint }: Props = $props();

	const edit = (open: string) => `/goal/edit?year=${goal.year}&open=${open}`;
	const when = $derived(
		[daysLine(goal.weekdays), goal.remindAt ? `nudge at ${formatTimeOfDay(goal.remindAt)}` : '']
			.filter(Boolean)
			.join(', ')
	);
	/** Each with what's there now, or what it's for. */
	const rows = $derived(
		[
			{
				label: 'Days and reminder',
				href: edit('reminder'),
				has: when,
				hint: 'Knowing when makes it likelier'
			},
			{
				label: 'Break it down',
				href: edit('parts'),
				has: goal.parts.map((part) => part.title).join(', '),
				hint: 'A few parts, one at a time',
				hide: !goal.parts.length && !suggestedParts(goal.title).length
			},
			{
				label: 'What you’ll need',
				href: `/goal/gear?year=${goal.year}`,
				has: goal.gear.length ? gearLine(goal.gear) : '',
				hint: 'A list with rough prices',
				hide: !goal.gear.length && !needsGear(goal.title)
			},
			{
				label: 'Savings',
				href: edit('money'),
				has: [
					goal.potCents ? `Saving up to ${formatMoneyShort(goal.potCents)}` : '',
					goal.keptCents ? `About ${formatMoneyShort(goal.keptCents)} kept each time` : ''
				]
					.filter(Boolean)
					.join(', '),
				hint: 'A pot in Money that only you see'
			},
			{
				label: 'First milestone',
				href: edit('stop'),
				has: goal.milestone || goal.treat,
				hint: 'Somewhere to get to first'
			},
			{
				label: 'Measure it',
				href: `/goal/measure?year=${goal.year}`,
				has: goal.measure?.what ?? '',
				hint: 'A number or a feeling, if that helps'
			},
			{ label: 'Why it matters', href: edit('why'), has: goal.why, hint: 'For the days it’s hard' }
		].filter((row) => !row.hide)
	);

	const painting = save({
		start: () => {
			onpaint(true);
			// Up to the doll, to see it done.
			const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
			scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
		},
		after: () => onpaint(null)
	});
</script>

<section aria-labelledby="ready-heading">
	<h2 id="ready-heading" class="section-label section-heading">Get it ready</h2>
	<p>Add whatever would help, or nothing at all. You can change it any time.</p>
	<ul class="grouped">
		{#each rows as row (row.label)}
			<li>
				<a class="grouped-row" href={row.href}>
					<span class="ring" class:has={row.has}
						><Icon name={row.has ? 'check' : 'plus'} size={14} /></span
					>
					<span class="grouped-label"
						>{row.label}<span class="grouped-sub">{row.has || row.hint}</span></span
					>
					<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/each}
	</ul>
	<p class="last">
		All set? Painting the first eye is you saying you mean it. {goal.startsOn > today
			? `Your goal starts ${formatDayLabel(goal.startsOn, today)}.`
			: 'Your goal starts right then.'}
	</p>
</section>

<ActionDock>
	<form method="POST" action="?/paint" use:enhance={painting.enhance}>
		<input type="hidden" name="goalId" value={goal.id} />
		<button class="button-primary act" data-haptic disabled={painting.busy}
			>Paint the first eye</button
		>
	</form>
</ActionDock>

<style>
	p {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
	}

	.last {
		margin: var(--space-l) 0 0;
	}

	.grouped-label {
		min-width: 0;
	}

	.grouped-sub {
		overflow-wrap: anywhere;
	}

	.ring {
		flex: none;
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1.5px var(--colour-separator-strong);
		color: var(--colour-text-muted);
	}

	.ring.has {
		background: var(--colour-accent);
		box-shadow: none;
		color: var(--colour-on-accent);
	}

	form {
		display: flex;
		flex: 1;
		margin: 0;
	}

	form button {
		flex: 1;
	}
</style>
