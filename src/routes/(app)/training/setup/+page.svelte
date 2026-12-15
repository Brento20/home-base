<script lang="ts">
	/**
	 * Six questions, one at a time, each answered with a tap (the last one optional). All of them
	 * are in one form, so without JavaScript they simply stack; with it, Next and Back step through
	 * and the dots show how far along you are. Build sends the lot and plans the block.
	 */
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import {
		DAY_NAME,
		DAY_SHORT,
		EXPERIENCE,
		GOALS,
		KITS,
		MINUTES,
		WEEK,
		type TrainingProfile
	} from '#lib/features/training/program.js';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const start: TrainingProfile = untrack(
		() =>
			data.profile ?? {
				goal: 'muscle',
				weekdays: [1, 3, 5],
				minutes: 60,
				kit: 'gym',
				experience: 'returning',
				avoid: ''
			}
	);
	let goal = $state(start.goal);
	let weekdays = $state([...start.weekdays]);
	let minutes = $state(start.minutes);
	let kit = $state(start.kit);
	let experience = $state(start.experience);
	let avoid = $state(start.avoid);

	const STEPS = ['goal', 'days', 'time', 'gear', 'experience', 'avoid'] as const;
	// Coming back to change one thing ("Goals and days", "Next block"): straight to the end.
	let step = $state(
		untrack(() =>
			page.url.searchParams.get('step') === 'last' && data.profile ? STEPS.length - 1 : 0
		)
	);
	// Without JavaScript the questions simply stack; with it, one at a time.
	let enhanced = $state(false);
	onMount(() => (enhanced = true));

	const building = save();
	const WAITING = [
		'Reading your Hevy exercises…',
		'Balancing the week…',
		'Picking the big lifts…',
		'Setting starting weights…',
		'Nearly there…'
	];
	let waitLine = $state(0);
	$effect(() => {
		if (!building.busy) return;
		waitLine = 0;
		const timer = setInterval(() => (waitLine = Math.min(waitLine + 1, WAITING.length - 1)), 6000);
		return () => clearInterval(timer);
	});

	const canNext = $derived(step !== 1 || (weekdays.length >= 1 && weekdays.length <= 6));
	function toggleDay(day: number) {
		weekdays = weekdays.includes(day)
			? weekdays.filter((entry) => entry !== day)
			: [...weekdays, day];
	}
	const shown = (name: (typeof STEPS)[number]) => !enhanced || STEPS[step] === name;
</script>

<svelte:head>
	<title>Set up training · home base</title>
</svelte:head>

<PageHeader title="Your training">
	{#snippet lead()}
		{#if enhanced && step > 0 && !building.busy}
			<button type="button" class="button-quiet" onclick={() => step--}
				><Icon name="back" size={18} /> Back</button
			>
		{:else}
			<a class="button-quiet" href="/training"><Icon name="back" size={18} /> Training</a>
		{/if}
	{/snippet}
</PageHeader>

{#if enhanced}
	<ol class="dots" aria-label="Question {step + 1} of {STEPS.length}">
		{#each STEPS as name, index (name)}
			<li class:on={index <= step}></li>
		{/each}
	</ol>
{/if}

<form method="POST" action="?/build" class="setup" use:enhance={building.enhance}>
	{#if building.busy}
		<div class="building" role="status">
			<div class="spinner" aria-hidden="true"></div>
			<p>{WAITING[waitLine]}</p>
		</div>
	{/if}

	<fieldset class:hidden={!shown('goal') || building.busy}>
		<legend class="question">What are you training for?</legend>
		<div class="options">
			{#each Object.entries(GOALS) as [value, option] (value)}
				<label class="option">
					<input type="radio" name="goal" {value} bind:group={goal} />
					<span><strong>{option.label}</strong><span>{option.line}</span></span>
				</label>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('days') || building.busy}>
		<legend class="question">Which days can you train?</legend>
		<div class="days">
			{#each WEEK as day (day)}
				<label class="day" title={DAY_NAME[day]}>
					<input
						type="checkbox"
						name="weekdays"
						value={day}
						checked={weekdays.includes(day)}
						onchange={() => toggleDay(day)}
					/>
					<span>{DAY_SHORT[day]}</span>
				</label>
			{/each}
		</div>
		<p class="hint">
			{weekdays.length === 0
				? 'Pick at least one.'
				: weekdays.length > 6
					? 'Keep one day to rest.'
					: `${weekdays.length} ${weekdays.length === 1 ? 'day' : 'days'} a week`}
		</p>
	</fieldset>

	<fieldset class:hidden={!shown('time') || building.busy}>
		<legend class="question">How long have you got?</legend>
		<div class="choice-pills big">
			{#each MINUTES as value (value)}
				<label class="choice-pill">
					<input type="radio" name="minutes" {value} bind:group={minutes} />
					{value} min
				</label>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('gear') || building.busy}>
		<legend class="question">Where do you train?</legend>
		<div class="options">
			{#each Object.entries(KITS) as [value, label] (value)}
				<label class="option">
					<input type="radio" name="kit" {value} bind:group={kit} />
					<span><strong>{label}</strong></span>
				</label>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('experience') || building.busy}>
		<legend class="question">How long have you been lifting?</legend>
		<div class="options">
			{#each Object.entries(EXPERIENCE) as [value, option] (value)}
				<label class="option">
					<input type="radio" name="experience" {value} bind:group={experience} />
					<span><strong>{option.label}</strong><span>{option.line}</span></span>
				</label>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('avoid') || building.busy}>
		<legend class="question">Anything to go easy on?</legend>
		<input
			class="field-input"
			name="avoid"
			bind:value={avoid}
			placeholder="Left shoulder, lower back…"
			maxlength="200"
			autocomplete="off"
		/>
		<p class="hint">Optional. Leave it blank if you’re good.</p>
	</fieldset>

	{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}

	{#if !building.busy}
		<div class="actions">
			{#if enhanced && step < STEPS.length - 1}
				<button type="button" class="button-primary" disabled={!canNext} onclick={() => step++}
					>Next</button
				>
			{:else}
				<button class="button-primary" disabled={weekdays.length < 1 || weekdays.length > 6}
					>Build my plan</button
				>
			{/if}
		</div>
	{/if}
</form>

<style>
	.dots {
		display: flex;
		gap: 6px;
		margin: calc(-1 * var(--space-s)) 0 var(--space-xl);
		padding: 0;
		list-style: none;
	}

	.dots li {
		flex: 1;
		height: 4px;
		border-radius: 2px;
		background: var(--colour-separator);
		transition: background-color var(--duration-settle) var(--ease-out);
	}

	.dots .on {
		background: var(--colour-accent);
	}

	.setup {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	.hidden {
		display: none;
	}

	.question {
		margin-bottom: var(--space-l);
		font-family: var(--font-display);
		font-size: var(--text-headline);
		line-height: 1.1;
	}

	.options {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.option {
		display: flex;
		align-items: center;
		gap: 14px;
		min-height: 60px;
		padding: 12px 16px;
		border-radius: 18px;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
		cursor: pointer;
	}

	.option:has(input:checked) {
		background: var(--colour-accent-soft);
		box-shadow: inset 0 0 0 1.5px var(--colour-accent);
	}

	.option input {
		accent-color: var(--colour-accent);
		width: 20px;
		height: 20px;
		flex: none;
	}

	.option strong {
		display: block;
		font-weight: var(--weight-medium);
	}

	.option span span {
		display: block;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.days {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 6px;
	}

	.day {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		border-radius: 50%;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		cursor: pointer;
	}

	.day input {
		position: absolute;
		opacity: 0;
		inset: 0;
		cursor: pointer;
	}

	.day:has(input:checked) {
		background: var(--colour-accent);
		color: var(--colour-on-accent, #1a0f0a);
		box-shadow: none;
	}

	.day:has(input:focus-visible) {
		outline: 2px solid var(--colour-accent);
		outline-offset: 2px;
	}

	.big :global(.choice-pill) {
		min-height: 48px;
		padding-inline: 18px;
	}

	.hint {
		margin: var(--space-s) 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.actions {
		display: flex;
		flex-direction: column;
	}

	.actions .button-primary {
		justify-content: center;
	}

	.building {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-l);
		padding: var(--space-2xl) 0;
		color: var(--colour-text-muted);
	}

	.building p {
		margin: 0;
	}

	.spinner {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		border: 3px solid var(--colour-separator);
		border-top-color: var(--colour-accent);
		animation: spin 900ms linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation-duration: 3s;
		}
	}
</style>
