<script lang="ts">
	/**
	 * Setting up training: one question a screen, each answered with a tap, the last two optional
	 * (anything to go easy on, and body measurements). All in one form, so without JavaScript the
	 * questions simply stack; with it, Next steps through, the bar up top shows how far along you
	 * are, and the button rides in the dock like every long form's Save.
	 */
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { pick } from '#lib/copy/pick.js';
	import { TRAINING } from '#lib/copy/voice.js';
	import ChoiceCard from '#lib/features/training/ChoiceCard.svelte';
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
	import type { GlyphId } from '#lib/icons/glyphs.js';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { placeholderReel } from '#lib/ui/placeholder-reel.js';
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
				avoid: '',
				heightCm: null,
				useBody: true
			}
	);
	let goal = $state<string>(start.goal);
	let weekdays = $state([...start.weekdays]);
	let minutes = $state(String(start.minutes));
	let kit = $state<string>(start.kit);
	let experience = $state<string>(start.experience);

	const GOAL_ICON: Record<string, GlyphId> = {
		muscle: 'dumbbell',
		strength: 'flag',
		fitness: 'activity',
		health: 'heart'
	};
	const KIT_ICON: Record<string, GlyphId> = {
		gym: 'dumbbell',
		dumbbells: 'dumbbell',
		home: 'home',
		bodyweight: 'user'
	};
	const KIT_LINE: Record<string, string> = {
		gym: 'Racks, cables, machines, the lot',
		dumbbells: 'A pair of dumbbells and a bench',
		home: 'Dumbbells, bands, a kettlebell',
		bodyweight: 'No gear, just you'
	};

	const STEPS = ['goal', 'days', 'time', 'gear', 'experience', 'avoid', 'body'] as const;
	const question = Object.fromEntries(
		STEPS.map((step) => [step, pick(TRAINING.questions[step])])
	) as Record<(typeof STEPS)[number], string>;
	// Back from "Goals and days" or "Next block": the answers stand, so straight to the end.
	let step = $state(
		untrack(() =>
			page.url.searchParams.get('step') === 'last' && data.profile ? STEPS.length - 1 : 0
		)
	);
	let enhanced = $state(false);
	onMount(() => (enhanced = true));

	const building = save();
	let waitLine = $state(0);
	$effect(() => {
		if (!building.busy) return;
		waitLine = 0;
		const timer = setInterval(
			() => (waitLine = Math.min(waitLine + 1, TRAINING.building.length - 1)),
			5000
		);
		return () => clearInterval(timer);
	});

	const daysOk = $derived(weekdays.length >= 1 && weekdays.length <= 6);
	const last = $derived(!enhanced || step === STEPS.length - 1);
	function toggleDay(day: number) {
		weekdays = weekdays.includes(day)
			? weekdays.filter((entry) => entry !== day)
			: [...weekdays, day];
	}
	const shown = (name: (typeof STEPS)[number]) => !enhanced || STEPS[step] === name;
	const latestWeight = $derived(data.body?.weight_kg ?? '');
</script>

<svelte:head>
	<title>Set up training · home base</title>
</svelte:head>

<PageHeader title="Training">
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

{#if enhanced && !building.busy}
	<div
		class="progress"
		role="progressbar"
		aria-label="Setup"
		aria-valuemin={1}
		aria-valuemax={STEPS.length}
		aria-valuenow={step + 1}
	>
		<span style:transform="scaleX({(step + 1) / STEPS.length})"></span>
	</div>
{/if}

<form method="POST" action="?/build" id="setup" class="setup" use:enhance={building.enhance}>
	{#if building.busy}
		<div class="building" role="status">
			<div class="mark">
				<GlassSurface radius={48} glow />
				<span class="etch"><IconEtching icon="dumbbell" /></span>
			</div>
			<p class="building-title">Building your plan</p>
			{#key waitLine}<p class="building-line">{TRAINING.building[waitLine]}</p>{/key}
		</div>
	{/if}

	<fieldset class:hidden={!shown('goal') || building.busy}>
		<legend class="question">{question.goal}</legend>
		<div class="choices">
			{#each Object.entries(GOALS) as [value, option] (value)}
				<ChoiceCard
					name="goal"
					{value}
					bind:group={goal}
					label={option.label}
					line={option.line}
					icon={GOAL_ICON[value]}
				/>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('days') || building.busy}>
		<legend class="question">{question.days}</legend>
		<div class="days">
			{#each WEEK as day (day)}
				<label class="day" title={DAY_NAME[day]} class:on={weekdays.includes(day)}>
					<GlassSurface radius={999} squish glow={weekdays.includes(day)} />
					<input
						class="visually-hidden"
						type="checkbox"
						name="weekdays"
						value={day}
						checked={weekdays.includes(day)}
						onchange={() => toggleDay(day)}
					/>
					<span>{DAY_SHORT[day].slice(0, 2)}</span>
				</label>
			{/each}
		</div>
		<p class="hint" aria-live="polite">
			{weekdays.length === 0
				? 'Pick a day or two.'
				: weekdays.length > 6
					? 'Keep a day for the couch.'
					: weekdays.length === 1
						? 'One day a week. Every bit counts.'
						: `${weekdays.length} days a week`}
		</p>
	</fieldset>

	<fieldset class:hidden={!shown('time') || building.busy}>
		<legend class="question">{question.time}</legend>
		<div class="choices">
			{#each MINUTES as value (value)}
				<ChoiceCard
					name="minutes"
					value={String(value)}
					bind:group={minutes}
					label="{value} minutes"
					line={value <= 30
						? 'In and out'
						: value >= 90
							? 'Settle in'
							: value === 60
								? 'The sweet spot'
								: undefined}
				/>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('gear') || building.busy}>
		<legend class="question">{question.gear}</legend>
		<div class="choices">
			{#each Object.entries(KITS) as [value, label] (value)}
				<ChoiceCard
					name="kit"
					{value}
					bind:group={kit}
					{label}
					line={KIT_LINE[value]}
					icon={KIT_ICON[value]}
				/>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('experience') || building.busy}>
		<legend class="question">{question.experience}</legend>
		<div class="choices">
			{#each Object.entries(EXPERIENCE) as [value, option] (value)}
				<ChoiceCard
					name="experience"
					{value}
					bind:group={experience}
					label={option.label}
					line={option.line}
				/>
			{/each}
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('avoid') || building.busy}>
		<legend class="question">{question.avoid}</legend>
		<label class="field">
			<span class="visually-hidden">Anything to go easy on</span>
			<input
				class="field-input"
				name="avoid"
				value={start.avoid}
				placeholder={TRAINING.avoid[0]}
				use:placeholderReel={TRAINING.avoid}
				maxlength="200"
				autocomplete="off"
			/>
		</label>
		<p class="hint">Optional. Leave it blank if you’re all good.</p>
	</fieldset>

	<fieldset class:hidden={!shown('body') || building.busy}>
		<legend class="question">{question.body}</legend>
		<p class="lead">
			Height and weight help Claude read your goal sensibly. They’re kept in Hevy, and only you see
			them.
		</p>
		<div class="measure-grid">
			<label class="measure">
				<span class="measure-label">Height</span>
				<span class="measure-input"
					><input
						name="heightCm"
						inputmode="numeric"
						value={start.heightCm ?? ''}
						placeholder="–"
						autocomplete="off"
					/><span class="unit">cm</span></span
				>
			</label>
			<label class="measure">
				<span class="measure-label">Weight</span>
				<span class="measure-input"
					><input
						name="weight_kg"
						inputmode="decimal"
						value={latestWeight}
						placeholder="–"
						autocomplete="off"
					/><span class="unit">kg</span></span
				>
			</label>
			<label class="measure">
				<span class="measure-label">Body fat</span>
				<span class="measure-input"
					><input name="fat_percent" inputmode="decimal" placeholder="–" autocomplete="off" /><span
						class="unit">%</span
					></span
				>
			</label>
			<label class="measure">
				<span class="measure-label">Waist</span>
				<span class="measure-input"
					><input name="waist" inputmode="decimal" placeholder="–" autocomplete="off" /><span
						class="unit">cm</span
					></span
				>
			</label>
		</div>
		<label class="toggle-row switch-row">
			<span>
				Use them when planning
				<span class="sub">Claude sees the numbers, never comments on them</span>
			</span>
			<input type="hidden" name="useBody" value="off" />
			<input
				class="hidden-input"
				type="checkbox"
				role="switch"
				name="useBody"
				value="on"
				checked={start.useBody}
			/><span class="switch" aria-hidden="true"></span>
		</label>
		<p class="hint">All optional. Skip it and add them later in Training.</p>
	</fieldset>

	{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}
</form>

{#if !building.busy}
	<ActionDock>
		{#if !last}
			<button
				type="button"
				class="button-primary act"
				disabled={step === 1 && !daysOk}
				onclick={() => step++}>Next</button
			>
		{:else}
			<button class="button-primary act" form="setup" disabled={!daysOk}>Build my plan</button>
		{/if}
	</ActionDock>
{/if}

<style>
	.progress {
		height: 4px;
		margin: calc(-1 * var(--space-s)) 0 var(--space-xl);
		border-radius: 2px;
		background: var(--colour-fill);
		overflow: hidden;
	}

	.progress span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--colour-accent);
		/* Full width, stretched from the left edge: the same look as growing its width, without
		   re-measuring the bar every frame. */
		transform-origin: left;
		transition: transform var(--duration-settle) var(--ease-out);
	}

	.setup {
		display: flex;
		flex-direction: column;
		gap: var(--space-2xl);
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
		padding: 0;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		line-height: 1.1;
	}

	.lead {
		margin: calc(-1 * var(--space-s)) 0 var(--space-l);
		color: var(--colour-text-muted);
	}

	.choices {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.days {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 6px;
	}

	.day {
		position: relative;
		display: block;
		aspect-ratio: 1;
		border-radius: 50%;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		user-select: none;
	}

	.day span {
		position: relative;
		z-index: 1;
		display: grid;
		place-items: center;
		height: 100%;
		border-radius: inherit;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-text-muted);
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
		transition:
			background-color var(--duration-settle) var(--ease-out),
			color var(--duration-settle) var(--ease-out);
	}

	.day.on span {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		box-shadow: none;
	}

	.day:has(input:focus-visible) span {
		outline: 2px solid var(--colour-accent);
		outline-offset: 2px;
	}

	.hint {
		margin: var(--space-m) 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.measure-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}

	.measure {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 12px 14px;
		border-radius: 18px;
		background: var(--colour-well);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.measure-label {
		font-size: var(--text-caption);
		font-weight: var(--weight-medium);
		color: var(--colour-text-muted);
	}

	.measure-input {
		display: flex;
		align-items: baseline;
		gap: 4px;
	}

	.measure-input input {
		width: 100%;
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		color: var(--colour-text);
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		font-variant-numeric: tabular-nums;
	}

	.measure-input input:focus {
		outline: none;
	}

	.measure-input input::placeholder {
		color: var(--colour-text-faint);
	}

	.measure:focus-within {
		box-shadow: inset 0 0 0 1px var(--colour-accent-separator);
	}

	.unit {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.toggle-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-top: var(--space-l);
		font-weight: var(--weight-medium);
	}

	.sub {
		display: block;
		font-size: var(--text-caption);
		font-weight: normal;
		color: var(--colour-text-muted);
	}

	.act {
		width: 100%;
		justify-content: center;
	}

	.building {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-s);
		padding: var(--space-2xl) 0;
		text-align: center;
	}

	.mark {
		position: relative;
		width: 120px;
		height: 120px;
		margin-bottom: var(--space-l);
		border-radius: 48px;
		animation: breathe 2.4s var(--ease-out) infinite alternate;
	}

	.etch {
		position: absolute;
		inset: 28px;
		z-index: 1;
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.5;
	}

	.building-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.building-line {
		margin: 0;
		color: var(--colour-text-muted);
		animation: line-in 500ms var(--ease-out) both;
	}

	@keyframes breathe {
		to {
			transform: scale(1.05);
		}
	}

	@keyframes line-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.mark,
		.building-line {
			animation: none;
		}
	}
</style>
