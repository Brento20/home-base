<script lang="ts">
	/**
	 * A logged workout: a line of facts, then each exercise with its sets as small chips and, for
	 * a planned session, what happens next time (up, hold or ease) in a word and a number.
	 */
	import TrainingHero from '#lib/features/training/TrainingHero.svelte';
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
