<script lang="ts">
	/**
	 * A logged workout: a line of facts, then each exercise with its sets as small chips and, for
	 * a planned session, what happens next time (up, hold or ease) in a word and a number.
	 */
	import TrainingHero from '#lib/features/training/TrainingHero.svelte';
	import LineChart from '#lib/ui/charts/LineChart.svelte';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import type { LinePoint } from '#lib/ui/charts/scale.js';
	import { formatVolume } from '#lib/features/training/logged.js';
	import { formatPostTime } from '#lib/time.js';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const OUTCOME = {
		up: 'Up next time',
		hold: 'Hold',
		ease: 'Ease back',
		skipped: 'Skipped'
	} as const;

	const heartPoints = $derived(
		(data.heart?.line ?? []).map((point) => ({
			key: String(point.minute),
			label: `Minute ${point.minute + 1}`,
			value: point.bpm,
			x: point.minute
		}))
	);
	const heartSummary = (point: LinePoint | null) =>
		point
			? `${point.label}: ${point.value} bpm`
			: `Averaged ${data.heart?.average} bpm, topped out at ${data.heart?.max}`;
</script>

<svelte:head>
	<title>{data.workout.title} · home base</title>
</svelte:head>

<PageHeader title="Workout">
	{#snippet lead()}
		<a class="button-quiet" href="/training"><Icon name="back" size={18} /> Training</a>
	{/snippet}
</PageHeader>

<div class="hero">
	<TrainingHero
		eyebrow={formatPostTime(new Date(data.workout.startedAt))}
		title={data.workout.title}
		glow={Boolean(data.review?.bests)}
	>
		{[
			data.workout.minutes ? `${data.workout.minutes} min` : '',
			data.workout.volume ? formatVolume(data.workout.volume) : ''
		]
			.filter(Boolean)
			.join(' · ')}
	</TrainingHero>
</div>

{#if data.review && (data.review.up || data.review.bests || data.review.eased)}
	<ul class="summary">
		{#if data.review.up}<li class="up">
				<Icon name="chevron-up" size={14} />
				{data.review.up} up
			</li>{/if}
		{#if data.review.bests}<li class="pb">
				{data.review.bests} new best{data.review.bests > 1 ? 's' : ''}
			</li>{/if}
		{#if data.review.eased}<li>{data.review.eased} eased</li>{/if}
	</ul>
{/if}

{#if data.heart}
	<section class="heart" aria-labelledby="heart-heading">
		<h2 id="heart-heading" class="group-title">From your watch</h2>
		<ul class="heart-tiles">
			{#if data.heart.average}<li>
					<span class="tile-label">Average</span><span class="tile-figure"
						>{data.heart.average}<span class="unit"> bpm</span></span
					>
				</li>{/if}
			{#if data.heart.max}<li>
					<span class="tile-label">Top</span><span class="tile-figure"
						>{data.heart.max}<span class="unit"> bpm</span></span
					>
				</li>{/if}
			{#if data.heart.energy}<li>
					<span class="tile-label">Energy</span><span class="tile-figure"
						>{data.heart.energy}<span class="unit"> kcal</span></span
					>
				</li>{/if}
		</ul>
		{#if heartPoints.length > 2}
			<GlassCard>
				<LineChart
					points={heartPoints}
					colour="var(--chart-8)"
					title="Heart rate through the workout"
					format={(value) => `${value} bpm`}
					formatShort={(value) => `${value}`}
					summary={heartSummary}
					minSpan={20}
					xLabel={(minute) => `${Math.round(minute)} min`}
					headings={['Minute', 'Heart rate']}
				/>
			</GlassCard>
		{/if}
	</section>
{/if}

<ol class="exercises">
	{#each data.exercises as exercise, index (index)}
		<li>
			<div class="row">
				<span class="name">{exercise.title}</span>
				{#if exercise.best}<span class="badge">Best</span>{/if}
			</div>
			<ul class="sets">
				{#each exercise.sets as set, number (number)}<li>{set}</li>{/each}
			</ul>
			{#if exercise.outcome && exercise.outcome !== 'skipped'}
				<p class="next {exercise.outcome}">
					{OUTCOME[exercise.outcome]}{exercise.next ? ` · ${exercise.next}` : ''}
				</p>
			{/if}
		</li>
	{/each}
</ol>

<style>
	.heart {
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
		margin-bottom: var(--space-xl);
	}

	.heart .group-title {
		margin-bottom: 0;
	}

	.heart-tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.heart-tiles li {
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

	.unit {
		font-size: 0.55em;
		font-weight: var(--weight-medium);
		color: var(--colour-text-muted);
	}

	.hero {
		margin-bottom: var(--space-l);
	}

	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
		margin: 0 0 var(--space-m);
		padding: 0;
		list-style: none;
		color: var(--colour-text-muted);
		font-size: var(--text-small);
	}

	.summary {
		margin-top: 0;
		gap: 8px;
	}

	.summary li {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 10px;
		border-radius: 999px;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
	}

	.summary .up,
	.summary .pb {
		color: var(--colour-accent);
	}

	.exercises {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.exercises > li {
		padding: 12px 0;
		border-bottom: var(--hairline) solid var(--colour-separator);
	}

	.row {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.name {
		font-weight: var(--weight-medium);
	}

	.badge {
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--colour-accent);
		color: var(--colour-on-accent, #1a0f0a);
		font-size: var(--text-caption);
		font-weight: var(--weight-strong);
	}

	.sets {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 8px 0 0;
		padding: 0;
		list-style: none;
	}

	.sets li {
		padding: 4px 10px;
		border-radius: 10px;
		background: var(--colour-press);
		font-size: var(--text-small);
		font-variant-numeric: tabular-nums;
	}

	.next {
		margin: 8px 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.next.up {
		color: var(--colour-accent);
	}
</style>
