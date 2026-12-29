<script lang="ts">
	/**
	 * Getting into the detail of a goal, for people who like to: pick a number or a feeling, mark
	 * it whenever, and see how it's moved. Never asked for, and only theirs to see.
	 */
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import MarkField from '#lib/features/goals/MarkField.svelte';
	import {
		arrived,
		changeLine,
		FEELS,
		MARK_NOTE_MAX,
		marksOf,
		measuresFor,
		showMark,
		WHAT_MAX,
		type MeasureErrors
	} from '#lib/features/goals/measure.js';
	import MeasureChart from '#lib/features/goals/MeasureChart.svelte';
	import { formatDayLabel } from '#lib/time.js';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save, SaveEach } from '#lib/ui/save.svelte.js';
	import SaveDock from '#lib/ui/SaveDock.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const goal = $derived(data.goal);
	const measure = $derived(goal.measure ?? null);
	const marks = $derived(marksOf(goal));
	const last = $derived(marks.at(-1));
	const errors = $derived<MeasureErrors>((form && 'errors' in form && form.errors) || {});

	const ideas = untrack(() => measuresFor(data.goal.title));
	let kind = $state<'number' | 'feeling'>(ideas.kind);
	let what = $state(untrack(() => data.goal.measure?.what ?? ''));
	let to = $state(untrack(() => String(data.goal.measure?.to ?? '')));
	let value = $state('');
	let note = $state('');
	let on = $state(untrack(() => data.today));
	let all = $state(false);
	let changing = $state(false);
	const shown = $derived([...marks].reverse().slice(0, all ? undefined : 6));

	const starting = save({
		after: (result) => {
			if (result.type !== 'success') return;
			value = '';
			changing = false;
		}
	});
	const marking = save({
		after: (result) => {
			if (result.type !== 'success') return;
			value = note = '';
			on = data.today;
		}
	});
	const removing = new SaveEach();
</script>

<svelte:head>
	<title>{measure?.what ?? 'Measure it'} · home base</title>
</svelte:head>

<PageHeader
	title={measure?.what ?? 'How will you know?'}
	back={{ href: `/goal?year=${goal.year}`, name: 'Your goal' }}
/>

{#if !measure}
	<p class="intro">
		Keep an eye on one thing, if that helps. Mark it whenever you like. Only you see it.
	</p>
	<form
		method="POST"
		action="?/setup"
		id="measure-form"
		class="form-stack"
		novalidate
		use:enhance={starting.enhance}
	>
		<input type="hidden" name="goalId" value={goal.id} />
		<fieldset class="field">
			<legend class="field-label">I’ll go by</legend>
			<div class="choice-pills">
				{#each [['number', 'A number'], ['feeling', 'How it feels']] as [id, label] (id)}
					<label class="choice-pill"
						><input
							class="hidden-input"
							type="radio"
							name="kind"
							value={id}
							bind:group={kind}
							onchange={() => (value = '')}
						/>{label}</label
					>
				{/each}
			</div>
		</fieldset>
		{#if kind === 'number'}
			<label class="field">
				<span class="field-label">What I’m counting</span>
				<input
					class="field-input"
					name="what"
					bind:value={what}
					maxlength={WHAT_MAX}
					autocomplete="off"
					aria-invalid={errors.what ? 'true' : undefined}
				/>
				{#if errors.what}<span class="field-error">{errors.what}</span>{/if}
			</label>
			{#if ideas.numbers.some((idea) => idea !== what)}
				<div class="choice-pills" role="group" aria-label="Or tap one">
					{#each ideas.numbers.filter((idea) => idea !== what) as idea (idea)}
						<button type="button" class="choice-pill idea" onclick={() => (what = idea)}
							>{idea}</button
						>
					{/each}
				</div>
			{/if}
		{:else}
			<input type="hidden" name="what" value={FEELS} />
		{/if}
		{#key kind}<MarkField
				{kind}
				label={kind === 'number' ? 'Where I am now (optional)' : 'Right now it’s (optional)'}
				bind:value
				error={errors.value}
			/>{/key}
		{#if kind === 'number'}{@render heading()}{/if}
	</form>
	<SaveDock label="Keep track of it" saving={starting.busy} form="measure-form" />
{:else}
	<div class="sections">
		<section aria-label="So far">
			<p class="now">
				{#if last}<strong>{showMark(measure, last.value)}</strong>{/if}
				<span class="muted">{changeLine(measure, marks)}</span>
			</p>
			{#if marks.length > 1}<MeasureChart {measure} {marks} today={data.today} />{/if}
			{#if arrived(measure, marks)}
				<p class="muted end">
					That’s where you were heading. If you reckon you’re there, paint the second eye.
				</p>
			{:else if measure.to !== null}
				<p class="muted end">Heading for {showMark(measure, measure.to)}.</p>
			{/if}
		</section>

		<form method="POST" action="?/mark" class="form-stack" novalidate use:enhance={marking.enhance}>
			<input type="hidden" name="goalId" value={goal.id} />
			<MarkField
				kind={measure.kind}
				label={measure.kind === 'number' ? 'Where I’m at' : 'How’s it going?'}
				bind:value
				error={errors.value}
			/>
			<label class="field">
				<span class="field-label">Anything to remember (optional)</span>
				<input
					class="field-input"
					name="note"
					bind:value={note}
					maxlength={MARK_NOTE_MAX}
					autocomplete="off"
				/>
			</label>
			<label class="field">
				<span class="field-label">Day</span>
				<input class="field-input day" type="date" name="on" max={data.today} bind:value={on} />
				{#if errors.on}<span class="field-error">{errors.on}</span>{/if}
			</label>
			<button class="button-primary" disabled={marking.busy}
				>{marking.busy ? 'Saving…' : 'Mark it'}</button
			>
		</form>

		{#if marks.length}
			<section aria-labelledby="marks-heading">
				<h2 id="marks-heading" class="section-label section-heading">So far</h2>
				<ul class="grouped">
					{#each shown as mark (mark.id)}
						<li class="grouped-row">
							<span class="grouped-label"
								>{showMark(measure, mark.value)}<span class="grouped-sub"
									>{formatDayLabel(mark.on, data.today)}{mark.note ? ` · ${mark.note}` : ''}</span
								></span
							>
							<form method="POST" action="?/unmark" use:enhance={removing.for(mark.id)}>
								<input type="hidden" name="goalId" value={goal.id} />
								<input type="hidden" name="mark" value={mark.id} />
								<button
									class="remove"
									aria-label="Remove {showMark(measure, mark.value)} from {formatDayLabel(
										mark.on,
										data.today
									)}"><Icon name="close" size={16} /></button
								>
							</form>
						</li>
					{/each}
				</ul>
				{#if marks.length > 6}
					<button type="button" class="button-quiet" onclick={() => (all = !all)}
						>{all ? 'Show fewer' : `Show all ${marks.length}`}</button
					>
				{/if}
			</section>
		{/if}

		{#if measure.kind === 'number' && !changing}
			<button type="button" class="button-quiet change" onclick={() => (changing = true)}
				>Change what I’m counting</button
			>
		{:else if measure.kind === 'number'}
			<form
				method="POST"
				action="?/setup"
				class="form-stack"
				novalidate
				use:enhance={starting.enhance}
			>
				<input type="hidden" name="goalId" value={goal.id} />
				<label class="field">
					<span class="field-label">What I’m counting</span>
					<input
						class="field-input"
						name="what"
						bind:value={what}
						maxlength={WHAT_MAX}
						autocomplete="off"
					/>
					{#if errors.what}<span class="field-error">{errors.what}</span>{/if}
				</label>
				{@render heading()}
				<button class="button-secondary" disabled={starting.busy}>Save</button>
			</form>
		{/if}
	</div>
	<ConfirmDelete
		action="?/stop&id={goal.id}"
		label="Stop keeping track"
		confirmLabel="Tap again to delete it all"
	/>
{/if}

{#snippet heading()}
	<label class="field">
		<span class="field-label">Where I’d like to be (optional)</span>
		<input
			class="field-input day"
			name="to"
			inputmode="decimal"
			autocomplete="off"
			maxlength="12"
			bind:value={to}
			aria-invalid={errors.to ? 'true' : undefined}
		/>
		{#if errors.to}<span class="field-error">{errors.to}</span>{/if}
	</label>
{/snippet}

<style>
	.intro {
		margin: 0 0 var(--space-l);
	}

	.intro,
	.muted {
		color: var(--colour-text-muted);
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	form {
		margin: 0;
	}

	.idea {
		background: none;
		font: inherit;
		font-size: var(--text-small);
	}

	.sections {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.now {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-s);
		margin: 0 0 var(--space-m);
	}

	.now strong {
		font-family: var(--font-display);
		font-size: var(--text-page-title);
	}

	.end {
		margin: var(--space-m) 0 0;
	}

	.day {
		max-width: 200px;
	}

	.change {
		align-self: flex-start;
	}

	.remove {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--colour-text-muted);
	}
</style>
