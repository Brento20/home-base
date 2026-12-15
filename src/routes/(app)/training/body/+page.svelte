<script lang="ts">
	/**
	 * Your body: the weight up top, big, with how it's moved and its line; body fat and the tape
	 * measurements as small tiles; then today's numbers, the main three first and the rest behind
	 * "More". Only you see this page. No judgement anywhere: numbers, never comments.
	 */
	import { enhance } from '$app/forms';
	import { shortDate } from '#lib/features/training/logged.js';
	import LineChart from '#lib/ui/charts/LineChart.svelte';
	import type { LinePoint } from '#lib/ui/charts/scale.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const logging = save({ reset: true });
	const settings = save();
	let more = $state(false);

	const weight = $derived(data.measures.find((measure) => measure.key === 'weight_kg')!);
	const tiles = $derived(
		data.measures.filter((measure) => measure.key !== 'weight_kg' && measure.now)
	);
	const first = $derived(data.weight.length ? Date.parse(data.weight[0].date) : 0);
	const weightPoints = $derived(
		data.weight.map((entry) => ({
			key: entry.date,
			label: shortDate(entry.date),
			value: entry.value,
			x: Math.round((Date.parse(entry.date) - first) / 86_400_000)
		}))
	);
	const restingPoints = $derived.by(() => {
		const series = data.heart.series;
		const start = series.length ? Date.parse(series[0].date) : 0;
		return series.map((entry) => ({
			key: entry.date,
			label: shortDate(entry.date),
			value: entry.value,
			x: Math.round((Date.parse(entry.date) - start) / 86_400_000)
		}));
	});
	const restingSummary = (point: LinePoint | null) =>
		point
			? `${point.label}: ${point.value} bpm`
			: data.heart.resting
				? `${data.heart.resting.bpm} bpm this week${
						data.heart.resting.change
							? `, ${data.heart.resting.change > 0 ? 'up' : 'down'} ${Math.abs(data.heart.resting.change)} on the month before`
							: ''
					}`
				: '';
	const weightSummary = (point: LinePoint | null) =>
		point ? `${point.label}: ${point.value} kg` : 'Drag across to read a day';
	const signed = (change: number) => `${change > 0 ? '+' : '−'}${Math.abs(change)}`;
	const since = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-AU', {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
</script>

<svelte:head>
	<title>Body · home base</title>
</svelte:head>

<PageHeader title="Body">
	{#snippet lead()}
		<a class="button-quiet" href="/training"><Icon name="back" size={18} /> Training</a>
	{/snippet}
</PageHeader>

<div class="page">
	{#if data.problem}<p class="field-error" role="alert">{data.problem}</p>{/if}

	<section class="hero">
		<GlassSurface radius={28} />
		<div class="hero-body">
			<span class="top-row">
				<span class="caption-label">Weight</span>
				<span class="private"><Icon name="lock" size={14} /> Just you</span>
			</span>
			{#if weight.now}
				<span class="figure">{weight.now.value}<span class="unit"> kg</span></span>
				<span class="meta">
					{#if weight.now.change}<span class="change">{signed(weight.now.change)} kg</span> over about
						6 weeks{:else}Logged {since(weight.now.date)}{/if}
				</span>
				{#if data.weight.length > 1}
					<div class="chart">
						<LineChart
							points={weightPoints}
							colour="var(--colour-accent)"
							title="Weight over time"
							format={(value) => `${value} kg`}
							formatShort={(value) => `${value}`}
							summary={weightSummary}
							minSpan={2}
							headings={['Day', 'Weight']}
						/>
					</div>
				{/if}
			{:else}
				<span class="figure empty">–</span>
				<span class="meta">Nothing logged yet. Pop today’s in below.</span>
			{/if}
		</div>
	</section>

	{#if tiles.length}
		<ul class="tiles" aria-label="Measurements">
			{#each tiles as measure (measure.key)}
				<li class="tile">
					<span class="tile-label">{measure.label}</span>
					<span class="tile-figure"
						>{measure.now!.value}<span class="unit"> {measure.unit}</span></span
					>
					{#if measure.now!.change}<span class="change">{signed(measure.now!.change)}</span>{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<section aria-labelledby="heart-heading">
		<h2 id="heart-heading" class="group-title">Resting heart rate</h2>
		{#if restingPoints.length > 2}
			<div class="heart-card">
				<GlassSurface radius={24} />
				<div class="heart-body">
					<LineChart
						points={restingPoints}
						colour="var(--chart-8)"
						title="Resting heart rate by day"
						format={(value) => `${value} bpm`}
						formatShort={(value) => `${value}`}
						summary={restingSummary}
						minSpan={6}
						headings={['Day', 'Resting heart rate']}
					/>
				</div>
			</div>
		{:else}
			<a class="heart-setup" href="/profile/preferences/health">
				<span class="heart-badge" aria-hidden="true"><Icon name="heart" size={20} /></span>
				<span class="heart-words">
					<span class="heart-title"
						>{data.heart.connected ? 'Waiting on your watch' : 'Bring in your Apple Watch'}</span
					>
					<span class="heart-line"
						>{data.heart.connected
							? 'Resting heart rate shows here after a few days.'
							: 'Heart rate on each workout, and how you’re recovering.'}</span
					>
				</span>
				<Icon name="chevron" size={18} />
			</a>
		{/if}
	</section>

	<section aria-labelledby="log-heading">
		<h2 id="log-heading" class="group-title">{data.loggedToday ? 'Update today' : 'Log today'}</h2>
		<form method="POST" action="?/log" class="log" use:enhance={logging.enhance}>
			<div class="measure-grid">
				{#each data.measures.filter((measure) => measure.main || more) as measure (measure.key)}
					<label class="measure">
						<span class="measure-label">{measure.label}</span>
						<span class="measure-input"
							><input
								name={measure.key}
								inputmode="decimal"
								placeholder={measure.now ? String(measure.now.value) : '–'}
								autocomplete="off"
							/><span class="unit">{measure.unit}</span></span
						>
					</label>
				{/each}
			</div>
			{#if !more}
				<button type="button" class="button-quiet more" onclick={() => (more = true)}
					><Icon name="plus" size={16} /> Chest, hips, arm, thigh</button
				>
			{/if}
			{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}
			{#if form?.logged}<p class="saved" role="status">
					<Icon name="check" size={16} /> In Hevy. Nice one.
				</p>{/if}
			<button class="button-primary save" disabled={logging.busy}
				>{logging.busy ? 'Saving to Hevy…' : 'Save to Hevy'}</button
			>
		</form>
	</section>

	<section aria-labelledby="planning-heading">
		<h2 id="planning-heading" class="group-title">Planning</h2>
		<form method="POST" action="?/settings" use:enhance={settings.enhance}>
			<ul class="grouped">
				<li class="grouped-row">
					<label class="grouped-label" for="height">Height</label>
					<span class="height"
						><input
							id="height"
							name="heightCm"
							inputmode="numeric"
							value={data.heightCm ?? ''}
							placeholder="–"
							autocomplete="off"
						/> cm</span
					>
				</li>
				<li>
					<label class="grouped-row switch-row">
						<span class="grouped-label"
							>Use these when planning<span class="grouped-sub"
								>Claude sees the latest numbers, never comments on them</span
							></span
						>
						<input
							class="hidden-input"
							type="checkbox"
							role="switch"
							name="useBody"
							value="on"
							checked={data.useBody}
						/><span class="switch" aria-hidden="true"></span>
					</label>
				</li>
			</ul>
			<button class="button-secondary save-settings" disabled={settings.busy}
				>{settings.busy ? 'Saving…' : form?.saved ? 'Saved' : 'Save'}</button
			>
		</form>
	</section>
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.hero {
		position: relative;
		border-radius: var(--radius-card);
	}

	.hero-body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 18px 22px 22px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.top-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.private {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		color: var(--colour-text-faint);
	}

	.figure {
		margin-top: 6px;
		font-family: var(--font-display);
		font-size: calc(var(--text-event-title) * 1.5);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.figure.empty {
		color: var(--colour-text-faint);
	}

	.unit {
		font-size: 0.45em;
		font-weight: var(--weight-medium);
		letter-spacing: 0;
		color: var(--colour-text-muted);
	}

	.meta {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.change {
		color: var(--colour-text);
		font-weight: var(--weight-medium);
		font-variant-numeric: tabular-nums;
	}

	.chart {
		margin-top: var(--space-l);
	}

	.heart-card {
		position: relative;
		border-radius: 24px;
	}

	.heart-body {
		position: relative;
		z-index: 1;
		padding: 16px 18px 18px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.heart-setup {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 16px;
		border-radius: var(--radius-tile);
		background: var(--colour-fill);
		color: inherit;
		text-decoration: none;
	}

	.heart-badge {
		display: grid;
		flex: none;
		place-items: center;
		width: 42px;
		height: 42px;
		border-radius: 50%;
		background: var(--colour-accent-soft);
		color: var(--colour-accent);
	}

	.heart-words {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.heart-title {
		font-weight: var(--weight-strong);
	}

	.heart-line {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.heart-setup > :global(.icon) {
		color: var(--colour-text-faint);
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tile {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 14px;
		border-radius: 18px;
		background: var(--colour-fill);
	}

	.tile-label {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.tile-figure {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		font-variant-numeric: tabular-nums;
	}

	.tile .change {
		font-size: var(--text-caption);
	}

	.log {
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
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

	.measure:focus-within {
		box-shadow: inset 0 0 0 1px var(--colour-accent-separator);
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

	.measure-input .unit {
		font-size: var(--text-small);
	}

	.more {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		align-self: flex-start;
	}

	.saved {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-accent);
	}

	.save {
		display: flex;
		justify-content: center;
	}

	.height {
		display: flex;
		align-items: baseline;
		gap: 4px;
		color: var(--colour-text-muted);
	}

	.height input {
		width: 4ch;
		padding: 0;
		border: 0;
		background: none;
		color: var(--colour-text);
		font: inherit;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.grouped-sub {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.save-settings {
		margin-top: var(--space-m);
	}
</style>
