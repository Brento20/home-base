<script lang="ts">
	/**
	 * Training. One thing big (today's session, or the step that's next), everything else a line:
	 * the week as seven dots, the check-in, the main lifts, recent workouts. Details are a tap away.
	 */
	import { enhance } from '$app/forms';
	import { DAY_LETTER, DAY_NAME } from '#lib/features/training/program.js';
	import { formatVolume } from '#lib/features/training/logged.js';
	import { formatPostTime } from '#lib/time.js';
	import GlassCard from '#lib/ui/GlassCard.svelte';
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
		<GlassCard glow>
			<p class="eyebrow">Step 1 of 2</p>
			<h2 class="hero">Connect Hevy</h2>
			<p class="sub">Your exercises and workouts come from Hevy.</p>
			<a class="button-primary wide" href="/profile/preferences/hevy">Connect</a>
		</GlassCard>
	{:else if !data.profile}
		<GlassCard glow>
			<p class="eyebrow">Step 2 of 2</p>
			<h2 class="hero">Set up your training</h2>
			<p class="sub">Six quick questions, then a plan built for you.</p>
			<a class="button-primary wide" href="/training/setup">Start</a>
		</GlassCard>
	{:else if !data.active}
		<GlassCard glow>
			{#if data.draft}
				<p class="eyebrow">Ready to look over</p>
				<h2 class="hero">Your plan</h2>
				<p class="sub">Check it, then send it to Hevy.</p>
				<a class="button-primary wide" href="/training/plan">Review plan</a>
			{:else}
				<p class="eyebrow">No plan yet</p>
				<h2 class="hero">Build your plan</h2>
				<p class="sub">From your goal, days and gear.</p>
				<a class="button-primary wide" href="/training/setup?step=last">Build plan</a>
			{/if}
		</GlassCard>
	{:else if today && !doneToday}
		<a class="hero-link" href="/training/session/{today.key}">
			<GlassCard glow>
				<p class="eyebrow">Today{data.active.lighterUntil ? ' · lighter week' : ''}</p>
				<h2 class="hero">{today.title}</h2>
				<p class="sub">{today.exercises} exercises</p>
				<span class="go">See session <Icon name="chevron" size={16} trim /></span>
			</GlassCard>
		</a>
	{:else}
		<GlassCard>
			<p class="eyebrow">{doneToday ? 'Done today' : 'Rest day'}</p>
			<h2 class="hero">
				{#if doneToday}<Icon name="check" size={26} /> Nice work{:else}Recover{/if}
			</h2>
			{#if next}
				<a class="sub next" href="/training/session/{next.session.key}"
					>{next.when}: {next.session.title} <Icon name="chevron" size={14} trim /></a
				>
			{/if}
		</GlassCard>
	{/if}

	{#if data.active}
		<!-- The week, as seven dots: the session letter on training days, ticked when done. -->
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

		{#if data.note}
			<div class="note">
				<p>{data.note.text}</p>
				{#if data.note.suggest === 'deload'}
					<form method="POST" action="?/lighter" use:enhance={acting.enhance}>
						<button class="button-secondary small" disabled={acting.busy}>Lighter week</button>
					</form>
				{:else if data.note.suggest === 'next-block'}
					<a class="button-secondary small" href="/training/setup?step=last">Next block</a>
				{/if}
			</div>
		{/if}
		{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}

		{#if data.lifts.length}
			<section aria-labelledby="lifts-heading">
				<h2 id="lifts-heading" class="group-title">Main lifts</h2>
				<ul class="grouped">
					{#each data.lifts as lift (lift.title)}
						<li class="grouped-row lift">
							<span class="grouped-label">{lift.title}</span>
							<span class="numbers">
								<span class="target">{lift.target}</span>
								{#if lift.best}<span class="best">Best {lift.best}</span>{/if}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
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
								></span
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

	.hero-link {
		color: inherit;
		text-decoration: none;
	}

	.eyebrow {
		margin: 0;
		font-size: var(--text-caption);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}

	.hero {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 6px 0 4px;
		font-family: var(--font-display);
		font-size: var(--text-event-title);
		line-height: 1.05;
	}

	.sub {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.next {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--colour-text);
		text-decoration: none;
	}

	.go {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: var(--space-m);
		color: var(--colour-accent);
		font-weight: var(--weight-medium);
	}

	.wide {
		display: flex;
		justify-content: center;
		margin-top: var(--space-l);
	}

	.week {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		margin: 0;
		padding: 0;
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
		color: var(--colour-on-accent, #1a0f0a);
		box-shadow: none;
	}

	.note {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
	}

	.note p {
		margin: 0;
		color: var(--colour-text-muted);
		font-size: var(--text-small);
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
</style>
