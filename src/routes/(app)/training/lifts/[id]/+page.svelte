<script lang="ts">
	/**
	 * One lift: the target it's on now and its best, its progress as a line (Money's chart, in
	 * Training's colour), then each session's sets. Each session opens its workout.
	 */
	import TrainingHero from '#lib/features/training/TrainingHero.svelte';
	import { shortDate } from '#lib/features/training/logged.js';
	import { muscleName } from '#lib/features/training/program.js';
	import LineChart from '#lib/ui/charts/LineChart.svelte';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { LinePoint } from '#lib/ui/charts/scale.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const DAY = 86_400_000;
	const first = $derived(data.line.length ? Date.parse(data.line[0].at) : 0);
	const points = $derived(
		data.line.map((entry) => ({
			key: entry.at,
			label: shortDate(entry.at),
			value: entry.max,
			x: Math.round((Date.parse(entry.at) - first) / DAY)
		}))
	);
	const kg = (value: number) => `${Math.round(value * 10) / 10} kg`;
	const change = $derived(
		points.length > 1 ? Math.round((points.at(-1)!.value - points[0].value) * 10) / 10 : 0
	);
	function summary(point: LinePoint | null) {
		const at = point ?? points.at(-1);
		if (!at) return '';
		const set = data.line.find((entry) => entry.at === at.key)?.label;
		if (point) return `${at.label}: ${set}, about ${kg(at.value)} for one`;
		return change > 0
			? `Up ${kg(change)} since ${points[0].label}. Nice.`
			: change < 0
				? `Down ${kg(Math.abs(change))} since ${points[0].label}. It comes back.`
				: `Holding steady since ${points[0].label}.`;
	}
	const when = (iso: string) => shortDate(iso);
</script>

<svelte:head>
	<title>{data.title} · home base</title>
</svelte:head>

<PageHeader title="Lift">
	{#snippet lead()}
		<a class="button-quiet" href="/training"><Icon name="back" size={18} /> Training</a>
	{/snippet}
</PageHeader>

<div class="lift-page">
	<TrainingHero eyebrow={data.muscle ? muscleName(data.muscle) : 'Lift'} title={data.title}>
		{#if data.target}Next time {data.target}{/if}{#if data.target && data.best}
			·
		{/if}{#if data.best}Best {data.best}{/if}
	</TrainingHero>

	{#if points.length > 1}
		<section aria-labelledby="progress-heading">
			<h2 id="progress-heading" class="group-title">Progress</h2>
			<GlassCard>
				<LineChart
					{points}
					colour="var(--colour-accent)"
					title="{data.title}: best estimated one-rep max each session"
					format={kg}
					formatShort={(value) => `${Math.round(value)}`}
					{summary}
					minSpan={10}
					headings={['Session', 'Estimated max']}
				/>
				<p class="note">Estimated from your best set each session (Epley).</p>
			</GlassCard>
		</section>
	{/if}

	{#if data.sessions.length}
		<section aria-labelledby="sessions-heading">
			<h2 id="sessions-heading" class="group-title">Sessions</h2>
			<ul class="grouped">
				{#each data.sessions as session (session.workoutId + session.at)}
					<li>
						<a class="grouped-row" href="/training/workouts/{session.workoutId}">
							<span class="grouped-label"
								>{when(session.at)}<span class="grouped-sub">{session.sets.join(' · ')}</span></span
							>
							{#if session.best}<span class="grouped-value">{session.best}</span>{/if}
							<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="note">Not logged yet. It’ll show here after your first session.</p>
	{/if}
</div>

<style>
	.lift-page {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.note {
		margin: var(--space-m) 0 0;
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
	}

	.grouped-sub {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.grouped-value {
		font-variant-numeric: tabular-nums;
	}
</style>
