<script lang="ts">
	/**
	 * A logged workout, then against now. The hero says what it's measured against; tiles give
	 * the volume and the time with last time's under them as a bar, each new best on a warm tile
	 * of its own, then sets by body group and how each moved. Heart rate from the watch if Apple
	 * Health sent it (and nothing about it if not), then each exercise: its sets as chips, and for
	 * a planned session what happens next time.
	 */
	import StatTile from '#lib/features/training/StatTile.svelte';
	import TrainingHero from '#lib/features/training/TrainingHero.svelte';
	import LineChart from '#lib/ui/charts/LineChart.svelte';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import type { LinePoint } from '#lib/ui/charts/scale.js';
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

	const summary = $derived(data.summary);
	const compared = $derived(Boolean(summary.previous));
	const number = (value: number) => value.toLocaleString('en-AU');

	/** Then to now as an arrow and a few words. More volume is good; time just is. */
	function moved(now: number | null, then: number | null, unit: string, good = true) {
		if (now === null || then === null) return null;
		const difference = Math.round((now - then) * 10) / 10;
		if (!difference) return { text: 'Same', way: 'flat' as const };
		return {
			text: `${number(Math.abs(difference))} ${unit}`.trim(),
			way: difference > 0 ? ('up' as const) : ('down' as const),
			good: good && difference > 0
		};
	}
	const setsMoved = (change: number | null) =>
		change === null
			? null
			: change === 0
				? { text: 'same', way: 'flat' as const }
				: { text: String(Math.abs(change)), way: change > 0 ? ('up' as const) : ('down' as const) };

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

{#snippet bars(now: number, then: number, unit: string)}
	{@const top = Math.max(now, then, 1)}
	<span class="bars">
		<span class="bar-row" aria-hidden="true"
			><span class="bar-label">Now</span><span class="track"
				><span class="fill now" style:width="{(now / top) * 100}%"></span></span
			></span
		>
		<span class="bar-row"
			><span class="bar-label" aria-hidden="true">Last</span><span class="track" aria-hidden="true"
				><span class="fill" style:width="{(then / top) * 100}%"></span></span
			><span class="visually-hidden">Last time {number(then)} {unit}</span></span
		>
	</span>
{/snippet}

<svelte:head>
	<title>{data.workout.title} · home base</title>
</svelte:head>

<PageHeader title="Workout">
	{#snippet lead()}
		<a class="button-quiet" href="/training"><Icon name="back" size={18} /> Training</a>
	{/snippet}
</PageHeader>

<div class="workout">
	<TrainingHero
		eyebrow={formatPostTime(new Date(data.workout.startedAt))}
		title={data.workout.title}
		glow={summary.bests.length > 0}
	>
		{summary.since
			? `Against your last ${data.workout.title}, ${summary.since}`
			: 'The first one of these we’ve seen, so nothing to compare yet'}
	</TrainingHero>

	<div class="tiles">
		<div class="wide" class:tall={compared}>
			<StatTile
				label="Volume"
				value={number(summary.volume.now)}
				unit="kg"
				change={moved(summary.volume.now, summary.volume.then, 'kg')}
			>
				{#if summary.volume.then !== null}{@render bars(
						summary.volume.now,
						summary.volume.then,
						'kg'
					)}{/if}
			</StatTile>
		</div>
		{#if summary.minutes.now !== null}
			<div class:wide={compared} class:tall={compared}>
				<StatTile
					label="Time"
					value={summary.minutes.now}
					unit="min"
					small={!compared}
					change={moved(summary.minutes.now, summary.minutes.then, 'min', false)}
				>
					{#if summary.minutes.then !== null}{@render bars(
							summary.minutes.now,
							summary.minutes.then,
							'min'
						)}{/if}
				</StatTile>
			</div>
		{/if}
		{#if !compared}
			<div><StatTile label="Sets" value={summary.sets.now} small /></div>
		{/if}
		{#each summary.bests as best, index (best.templateId)}
			<div class="full best" style:--i={index}>
				<StatTile
					label={best.title}
					value={number(best.weightKg)}
					unit="kg × {best.reps}"
					badge="Best"
					tint
					change={best.gain ? { text: best.gain, way: 'up' } : null}
				/>
			</div>
		{/each}
	</div>

	{#if summary.groups.length}
		<section aria-labelledby="groups-heading">
			<h2 id="groups-heading" class="group-title">Sets by muscle</h2>
			<ul class="groups">
				{#each summary.groups as group (group.key)}
					<li>
						<StatTile
							label={group.label}
							value={group.sets}
							small
							change={setsMoved(group.change)}
						/>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.heart}
		<section class="heart" aria-labelledby="heart-heading">
			<h2 id="heart-heading" class="group-title">From your watch</h2>
			<ul class="heart-tiles">
				{#if data.heart.average}<li>
						<StatTile label="Average" value={data.heart.average} unit="bpm" small />
					</li>{/if}
				{#if data.heart.max}<li>
						<StatTile label="Top" value={data.heart.max} unit="bpm" small />
					</li>{/if}
				{#if data.heart.energy}<li>
						<StatTile label="Energy" value={data.heart.energy} unit="kcal" small />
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

	<section aria-labelledby="exercises-heading">
		<h2 id="exercises-heading" class="group-title">Exercises</h2>
		<div class="lifts-card">
			<GlassSurface radius={24} />
			<ol class="exercises">
				{#each data.exercises as exercise, index (index)}
					<li>
						<span class="index" aria-hidden="true">{index + 1}</span>
						<div class="lift">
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
						</div>
					</li>
				{/each}
			</ol>
		</div>
	</section>
</div>

<style>
	.workout {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.workout section {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.workout .group-title {
		margin-bottom: 0;
	}

	/* Four to a row: a pair side by side, a best across the whole width. */
	.tiles {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 8px;
		margin-top: calc(var(--space-l) - var(--space-xl));
	}

	.tiles > div {
		display: grid;
	}

	/* The one celebration here: new bests rise into place one after another, just after the
	   page lands, the gaps shrinking as they go. Decoration only; they're there to tap at once.
	   Reduce Motion: they fade in together. */
	.best {
		animation: best-in 320ms var(--ease-out) both;
		animation-delay: calc(140ms + sqrt(var(--i)) * 70ms);
	}

	@keyframes best-in {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	@keyframes best-fade {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.best {
			animation-name: best-fade;
			animation-delay: 140ms;
		}
	}

	.wide {
		grid-column: span 2;
	}

	.tall {
		min-height: 136px;
	}

	.full {
		grid-column: 1 / -1;
	}

	.bars {
		display: flex;
		flex-direction: column;
		gap: 5px;
		margin-top: auto;
		padding-top: 8px;
	}

	.bar-row {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.bar-label {
		width: 30px;
		font-size: var(--text-micro);
		color: var(--colour-text-faint);
	}

	.track {
		flex: 1;
		height: 6px;
		border-radius: 3px;
		background: var(--colour-fill);
		overflow: hidden;
	}

	.fill {
		display: block;
		height: 100%;
		border-radius: 3px;
		background: var(--colour-fill-stronger);
	}

	.fill.now {
		background: var(--colour-accent);
	}

	.groups,
	.heart-tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.groups li,
	.heart-tiles li {
		display: grid;
	}

	.lifts-card {
		position: relative;
		border-radius: 24px;
	}

	.exercises {
		position: relative;
		z-index: 1;
		margin: 0;
		padding: 4px 16px;
		border-radius: inherit;
		list-style: none;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.exercises > li {
		display: flex;
		gap: 12px;
		padding: 14px 0;
	}

	.exercises > li + li {
		border-top: var(--hairline) solid var(--colour-separator);
	}

	/* The same numbered circle a session's lifts wear. */
	.index {
		display: grid;
		flex: none;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--colour-accent-soft);
		font-size: var(--text-caption);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
		font-variant-numeric: tabular-nums;
	}

	.lift {
		flex: 1;
		min-width: 0;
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
		color: var(--colour-on-accent);
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		letter-spacing: 0.06em;
		text-transform: uppercase;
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
		background: var(--colour-fill);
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
