<script lang="ts">
	/**
	 * Training. One thing big (today's session, or the step that's next), everything else a line:
	 * the week as seven dots on a glass strip, the check-in, your body, the main lifts, recent
	 * workouts. Details are a tap away.
	 */
	import { enhance } from '$app/forms';
	import { pick } from '#lib/copy/pick.js';
	import { TRAINING } from '#lib/copy/voice.js';
	import BodyCard from '#lib/features/training/BodyCard.svelte';
	import TrainingHero from '#lib/features/training/TrainingHero.svelte';
	import { DAY_LETTER, DAY_NAME } from '#lib/features/training/program.js';
	import { formatVolume, shortDate } from '#lib/features/training/logged.js';
	import ColumnChart from '#lib/ui/charts/ColumnChart.svelte';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import { formatPostTime } from '#lib/time.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const acting = save();
	const today = $derived(
		data.active?.sessions.find((session) => session.weekday === data.weekday) ?? null
	);
	const doneToday = $derived(data.week.find((day) => day.today)?.done ?? false);
	const next = $derived.by(() => {
		if (!data.active) return null;
		for (let ahead = 1; ahead <= 7; ahead++) {
			const day = (data.weekday + ahead) % 7;
			const session = data.active.sessions.find((entry) => entry.weekday === day);
			if (session) return { session, when: ahead === 1 ? 'Tomorrow' : DAY_NAME[day] };
		}
		return null;
	});
	const when = (iso: string) => formatPostTime(new Date(iso));
	const restLine = pick(TRAINING.rest);
	const doneLine = pick(TRAINING.done);
	const noPlanLine = pick(TRAINING.noPlan);
</script>

<svelte:head>
	<title>Training · home base</title>
</svelte:head>

<PageHeader title="Training">
	{#snippet lead()}
		<a class="button-quiet" href="/"><Icon name="back" size={18} /> Today</a>
	{/snippet}
</PageHeader>

<div class="training">
	<!-- The one thing that matters now. -->
	{#if !data.connected}
		<TrainingHero eyebrow="Step 1 of 2" title="Connect Hevy" glow>
			Your exercises and workouts live in Hevy. Bring them over.
			{#snippet action()}<a class="button-primary" href="/profile/preferences/hevy">Connect</a
				>{/snippet}
		</TrainingHero>
	{:else if !data.profile}
		<TrainingHero eyebrow="Step 2 of 2" title="Let’s get you a plan" glow>
			A few quick taps, then Claude builds a block around you.
			{#snippet action()}<a class="button-primary" href="/training/setup">Start</a>{/snippet}
		</TrainingHero>
	{:else if !data.active}
		{#if data.draft}
			<TrainingHero eyebrow="Ready to look over" title="Your plan’s in" href="/training/plan" glow>
				Have a squiz, then send it to Hevy.
			</TrainingHero>
		{:else}
			<TrainingHero eyebrow="Training" title={noPlanLine} glow>
				{#snippet action()}<a class="button-primary" href="/training/setup?step=last">Build plan</a
					>{/snippet}
			</TrainingHero>
		{/if}
	{:else if today && !doneToday}
		<TrainingHero
			eyebrow="Today{data.active.lighterUntil ? ' · lighter week' : ''}"
			title={today.title}
			href="/training/session/{today.key}"
			glow
		>
			{today.exercises} exercises · tap for the session
		</TrainingHero>
	{:else}
		<TrainingHero
			eyebrow={next ? `Next · ${next.when}: ${next.session.title}` : 'Training'}
			title={doneToday ? 'Done today' : 'Rest day'}
			href={next ? `/training/session/${next.session.key}` : undefined}
			motif={doneToday ? 'check' : 'moon'}
		>
			{doneToday ? doneLine : restLine}
		</TrainingHero>
	{/if}

	{#if data.active}
		<!-- The week, as seven dots on a strip of glass: the session letter on training days, ticked when done. -->
		<div class="week-strip">
			<GlassSurface radius={26} />
			<ol class="week" aria-label="This week">
				{#each data.week as day (day.date)}
					<li
						class:training={day.session}
						class:done={day.done}
						class:today={day.today}
						aria-label="{DAY_NAME[day.day]}{day.session ? `, session ${day.session}` : ''}{day.done
							? ', done'
							: ''}"
					>
						<span class="letter">{DAY_LETTER[day.day]}</span>
						<span class="dot">
							{#if day.done}<Icon name="check" size={14} />{:else if day.session}{day.session}{/if}
						</span>
					</li>
				{/each}
			</ol>
		</div>

		{#if data.note}
			<div class="check-in">
				<GlassSurface radius={22} />
				<div class="check-in-body">
					<p class="caption-label">Check-in</p>
					<p class="check-in-text">{data.note.text}</p>
					{#if data.note.byAi}<span class="by-ai"
							><Icon name="sparkles" size={12} /> Written by AI</span
						>{/if}
					{#if data.note.suggest === 'deload'}
						<form method="POST" action="?/lighter" use:enhance={acting.enhance}>
							<button class="button-secondary small" disabled={acting.busy}
								>{acting.busy ? 'Easing off…' : 'Take a lighter week'}</button
							>
						</form>
					{:else if data.note.suggest === 'next-block'}
						<a class="button-secondary small" href="/training/setup?step=last"
							>Plan the next block</a
						>
					{/if}
				</div>
			</div>
		{/if}
		{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}
	{/if}

	{#if data.body}
		<BodyCard weight={data.body.weight} trend={data.body.trend} />
	{/if}

	{#if data.active && data.lifts.length}
		<section aria-labelledby="lifts-heading">
			<h2 id="lifts-heading" class="group-title">Main lifts</h2>
			<ul class="grouped">
				{#each data.lifts as lift (lift.title)}
					<li>
						<a class="grouped-row lift" href="/training/lifts/{lift.id}">
							<span class="grouped-label">{lift.title}</span>
							<span class="numbers">
								<span class="target">{lift.target}</span>
								{#if lift.best}<span class="best">Best {lift.best}</span>{/if}
							</span>
							<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.volume.some((week) => week.kg > 0)}
		<section aria-labelledby="volume-heading">
			<h2 id="volume-heading" class="group-title">Weekly volume</h2>
			<GlassCard>
				<ColumnChart
					columns={data.volume.map((week, index) => ({
						key: week.start,
						label: shortDate(week.start),
						value: week.kg,
						future: index === data.volume.length - 1
					}))}
					colour="var(--colour-accent)"
					title="Kilograms lifted by week"
					format={formatVolume}
					formatShort={(kg) => (kg >= 1000 ? `${Math.round(kg / 100) / 10}t` : `${kg}`)}
					idle="Tap a week to see what you lifted"
					readout={(column) => `Week of ${column.label}: ${formatVolume(column.value)}`}
					headings={['Week of', 'Lifted']}
				/>
			</GlassCard>
		</section>
	{/if}

	{#if data.recent.length}
		<section aria-labelledby="recent-heading">
			<h2 id="recent-heading" class="group-title">Recent workouts</h2>
			<ul class="grouped">
				{#each data.recent as workout (workout.id)}
					<li>
						<a class="grouped-row" href="/training/workouts/{workout.id}">
							<span class="grouped-label"
								>{workout.title}<span class="grouped-sub"
									>{when(workout.startedAt)}{workout.minutes
										? ` · ${workout.minutes} min`
										: ''}</span
								>{#if workout.bests}<span class="bests"
										>{workout.bests} new best{workout.bests === 1 ? '' : 's'}</span
									>{/if}</span
							>
							<span class="grouped-value">{workout.volume ? formatVolume(workout.volume) : ''}</span
							>
							<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.profile}
		<nav class="more" aria-label="Training">
			{#if data.active}<a href="/training/plan">Plan</a>{/if}
			<a href="/training/setup">Goals and days</a>
			{#if data.connected}
				<form method="POST" action="?/refresh" use:enhance={acting.enhance}>
					<button class="link" disabled={acting.busy}
						>{acting.busy ? 'Checking Hevy…' : 'Check Hevy'}</button
					>
				</form>
			{/if}
		</nav>
	{/if}
</div>

<style>
	.training {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.week-strip {
		position: relative;
		border-radius: 26px;
	}

	.week {
		position: relative;
		z-index: 1;
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		margin: 0;
		padding: 12px 8px 14px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
		list-style: none;
		text-align: center;
	}

	.week li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
	}

	.letter {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.today .letter {
		color: var(--colour-text);
		font-weight: var(--weight-strong);
	}

	.dot {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-text-muted);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.training .dot {
		color: var(--colour-text);
		box-shadow: inset 0 0 0 1.5px var(--colour-separator-strong);
	}

	.today .dot {
		box-shadow: inset 0 0 0 2px var(--colour-accent);
	}

	.done .dot {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		box-shadow: none;
	}

	.check-in {
		position: relative;
		border-radius: 22px;
	}

	.check-in-body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		padding: 14px 18px 16px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.check-in .caption-label {
		margin: 0;
	}

	.check-in-text {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
		line-height: 1.2;
	}

	.check-in form,
	.check-in a {
		margin-top: 6px;
	}

	.by-ai {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--text-micro);
		font-weight: var(--weight-medium);
		color: var(--colour-text-faint);
	}

	.small {
		flex: none;
		min-height: 36px;
		padding: 0 14px;
		font-size: var(--text-small);
	}

	.lift {
		align-items: center;
	}

	.numbers {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		font-variant-numeric: tabular-nums;
	}

	.target {
		font-weight: var(--weight-medium);
	}

	.best {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.grouped-sub {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.more {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-l);
		font-size: var(--text-small);
	}

	.more a,
	.link {
		color: var(--colour-text-muted);
		text-decoration: none;
		background: none;
		border: 0;
		padding: 0;
		font: inherit;
		cursor: pointer;
	}

	/* The same accent pill a best wears on the workout page. */
	.bests {
		display: inline-block;
		width: fit-content;
		margin-top: 4px;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		letter-spacing: 0.04em;
	}
</style>
