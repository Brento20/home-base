<script lang="ts">
	/**
	 * The month's look back: how it went, then keep going, make it easier or step it up, with a
	 * line to yourself and the next stop when the last one's passed. It suggests easier after a
	 * thin month and never suggests more: more is theirs to pick.
	 */
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { GOALS } from '#lib/copy/voice.js';
	import ChoiceCard from '#lib/features/training/ChoiceCard.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import {
		MILESTONE_MAX,
		milestoneDate,
		milestoneDue,
		NOTE_MAX,
		review,
		timesAfter,
		type Goal
	} from './goal.js';
	import { hintsFor } from './hints.js';
	import MarkField from './MarkField.svelte';
	import { monthChange } from './measure.js';
	import { TIMES_MAX } from './pace.js';
	import { endOf, monthName, reviewLine, howOften } from './words.js';

	let { goal, month, today }: { goal: Goal; month: string; today: string } = $props();

	const found = $derived(review(goal, month, today));
	let answer = $state<string>(untrack(() => review(goal, month, today).suggests));
	const saving = save();
	const pace = (to: 'easier' | 'more') => {
		const text = howOften(timesAfter(goal.times, to, goal.per), goal.per);
		return `${text[0].toUpperCase()}${text.slice(1)}`;
	};
	const options = $derived([
		{ value: 'keep', label: 'Keep going', line: `Same step, ${howOften(goal.times, goal.per)}` },
		{
			value: 'easier',
			label: 'Make it easier',
			line: goal.times > 1 ? `${pace('easier')} instead` : 'Shrink the step itself, next'
		},
		...(goal.times < TIMES_MAX[goal.per ?? 'week']
			? [{ value: 'more', label: 'Step it up', line: pace('more') }]
			: [])
	]);
</script>

<section class="look-back" aria-labelledby="look-back-heading">
	<h2 id="look-back-heading" class="section-label section-heading">
		How was {monthName(month)}?
	</h2>
	<p class="line">{reviewLine(found)} {monthChange(goal, month) ?? ''}</p>
	<form method="POST" action="?/lookBack" class="form-stack" use:enhance={saving.enhance}>
		<input type="hidden" name="goalId" value={goal.id} />
		<input type="hidden" name="month" value={month} />
		<input type="hidden" name="times" value={goal.times} />
		<fieldset>
			<legend class="visually-hidden">From here</legend>
			<div class="choices">
				{#each options as option (option.value)}
					<ChoiceCard
						name="answer"
						value={option.value}
						bind:group={answer}
						label={option.label}
						line={option.line}
					/>
				{/each}
			</div>
		</fieldset>
		{#if goal.measure}
			<MarkField
				kind={goal.measure.kind}
				name="value"
				label="{goal.measure.what}, today (optional)"
			/>
		{/if}
		<label class="field">
			<span class="field-label">Note to self (optional)</span>
			<textarea
				class="field-input"
				name="note"
				rows="2"
				maxlength={NOTE_MAX}
				placeholder={GOALS.note}></textarea>
		</label>
		{#if milestoneDue(goal, today)}
			<label class="field">
				<span class="field-label">By {endOf(milestoneDate(today))}, I’d like to (optional)</span>
				<input
					class="field-input"
					name="milestone"
					maxlength={MILESTONE_MAX}
					placeholder={hintsFor(goal.title).stop}
					autocomplete="off"
				/>
				{#if goal.milestone}<span class="field-hint">Last time: {goal.milestone}</span>{/if}
			</label>
		{/if}
		<button class="button-primary" disabled={saving.busy}
			>{saving.busy ? 'Saving…' : `That’s ${monthName(month)} done`}</button
		>
	</form>
</section>

<style>
	.line {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.choices {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
</style>
