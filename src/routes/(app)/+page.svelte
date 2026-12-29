<script lang="ts">
	import FeedSection from '#lib/features/feed/FeedSection.svelte';
	import { GOALS_READY } from '#lib/features/goals/goal.js';
	import GoalInvite from '#lib/features/goals/GoalInvite.svelte';
	import ScoreAvatars from '#lib/features/points/ScoreAvatars.svelte';
	import HomeShortcuts from '#lib/features/today/HomeShortcuts.svelte';
	import ComingUp from '#lib/features/today/ComingUp.svelte';
	import GettingStarted from '#lib/features/today/GettingStarted.svelte';
	import ListsGlance from '#lib/features/today/ListsGlance.svelte';
	import SettleNudge from '#lib/features/today/SettleNudge.svelte';
	import TodayWeather from '#lib/features/today/TodayWeather.svelte';
	import WeekSummary from '#lib/features/today/WeekSummary.svelte';
	import { dayLine, type HeadsUp, type Weather } from '#lib/features/weather/weather.js';
	import Icon from '#lib/ui/Icon.svelte';
	import NewButton from '#lib/ui/NewButton.svelte';
	import { displayPrefs } from '#lib/display.svelte.js';
	import { formatTodayHeading } from '#lib/time.js';
	import { kept } from '#lib/ui/kept.svelte.js';
	import Reveal from '#lib/ui/Reveal.svelte';
	import UndoToast from '#lib/ui/UndoToast.svelte';
	import type { PageProps } from './$types';

	// The real sections' heights, so placeholders hold their place exactly.
	const COMING_UP_HEIGHT = 214;
	const LISTS_HEIGHT = 219;

	let { data, form }: PageProps = $props();

	// The screen is the copy this phone kept from last time until fresh data lands, then updates
	// in place (src/lib/ui/kept.svelte.ts); the first visit on a slow day shows placeholders.
	const screen = kept(
		() => 'today',
		() => data.screen
	);
	const feed = kept(
		() => 'today-feed',
		() => data.feed
	);
	const today = $derived(screen.current);
	// Your display preferences: the summary line, how many cards, cards or a list.
	const display = $derived(displayPrefs(data.display));

	// The temperature beside the month, and its line when tapped (TodayWeather.svelte).
	let weather = $state<Weather | null>(null);
	let weatherOpen = $state(false);
	const HEADS_UP_ICON = {
		storm: 'storm',
		snow: 'snowflake',
		rain: 'umbrella',
		heat: 'sun',
		wind: 'wind'
	} as const satisfies Record<HeadsUp['kind'], string>;

	const heading = $derived(formatTodayHeading(new Date(`${data.today}T12:00:00Z`)));
	const tonight = $derived(
		today?.comingUp.find(
			(item) => item.kind === 'task' && item.task.recipe && item.task.dueOn === data.today
		)
	);
</script>

<svelte:head>
	<title>Today · home base</title>
</svelte:head>

<header class="header">
	<div class="heading">
		<h1 class="page-title today-date">
			{heading.primary}
			<span class="month"
				>{heading.secondary}<TodayWeather
					home={data.household.id}
					controls="today-weather"
					bind:weather
					bind:open={weatherOpen}
				/></span
			>
		</h1>
		<div class="tools">
			<NewButton
				label="New task, plan, dinner, post or note"
				choices={[
					{
						label: 'Task',
						sub: 'A job for anyone, or someone',
						icon: 'task',
						href: '/lists/tasks/new'
					},
					{ label: 'Plan', sub: 'Something on a day', icon: 'calendar', href: '/plans/new' },
					{ label: 'Dinner', sub: 'Plan this week’s dinners', icon: 'utensils', href: '/dinner' },
					{ label: 'Post', sub: 'An update for the home feed', icon: 'post', href: '/feed/new' },
					{
						label: 'Note',
						sub: 'For the house: codes, how-tos',
						icon: 'note',
						href: '/home/notes/new'
					}
				]}
			/>
		</div>
	</div>
	<!-- Only when it matters (rain on its way, a storm, a hot or gusty day): one quiet line. -->
	{#if weather?.headsUp}
		<p class="heads-up">
			<Icon name={HEADS_UP_ICON[weather.headsUp.kind]} size={15} />{weather.headsUp.text}
		</p>
	{/if}
	<!-- The day's forecast, under the date, once the temperature is tapped. Open-Meteo is credited
	     wherever the forecast is read in full (src/lib/features/weather/weather.ts). -->
	<p id="today-weather" class="weather-line" hidden={!(weatherOpen && weather)}>
		{#if weather}{dayLine(weather)}
			<a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a
			>{/if}
	</p>
	<!-- Its own row under the date: two lines, balanced.
	     Gone entirely, gap and all, for anyone who's hidden it (display preferences). -->
	{#if !display.hideDailySummary}
		<div class="summary">
			{#if today}
				<WeekSummary plain={today.week.plain} fingerprint={today.week.fingerprint} ai={data.ai} />
			{:else}
				<span class="line-waiting" aria-hidden="true"><span></span><span></span></span>
			{/if}
		</div>
	{/if}
	<!-- The week's scores in words under the day's line: a tap opens Points. -->
	<ScoreAvatars people={data.household.members} scores={today?.scores ?? null} me={data.me.id} />
</header>

<div class="stack">
	<Reveal of={screen} placeholder={[COMING_UP_HEIGHT, LISTS_HEIGHT]} gap={24} label="Loading today">
		{#snippet children(today)}
			{#if today.start}<GettingStarted steps={today.start} />{/if}
			<ComingUp
				items={today.comingUp}
				letterbox={today.letterbox}
				baoyu={today.baoyu}
				binchicken={today.binchicken}
				goal={today.goal}
				me={data.me.id}
				people={data.household.members}
				today={data.today}
				limit={display.todayCardLimit === 'all' ? null : display.todayCardLimit}
				layout={display.todayCardLayout}
			/>
			{#if GOALS_READY && today.goalInvite && !today.start}<GoalInvite
					year={today.goalInvite}
				/>{/if}
			{#if today.nudge && display.settleNudge}
				<SettleNudge
					nudge={today.nudge}
					people={data.household.members}
					step={display.settleNudge}
				/>
			{/if}
			<ListsGlance lists={today.lists} />
		{/snippet}
	</Reveal>
	<HomeShortcuts tonight={tonight?.kind === 'task' ? (tonight.task.recipe?.title ?? null) : null} />
	<FeedSection
		posts={feed.current?.posts ?? null}
		unavailable={feed.failed && !feed.current}
		hasMore={feed.current?.hasMore ?? false}
		pageSize={feed.current?.pageSize ?? 5}
		people={data.household.members}
		me={data.me.id}
	/>
</div>

{#if form && 'ticked' in form && form.ticked}
	<UndoToast
		key={form.ticked.id}
		message="Ticked off: {form.ticked.title}"
		action="?/undoTask"
		fields={{ taskId: form.ticked.id }}
	/>
{/if}
{#if form && 'goalTicked' in form && form.goalTicked}
	<UndoToast
		key="{form.goalTicked.id}-{form.goalTicked.day}"
		message="Done for today"
		action="?/undoGoal"
		fields={{ goalId: form.goalTicked.id, day: form.goalTicked.day }}
	/>
{/if}
{#if form && 'goalSkipped' in form && form.goalSkipped}
	<UndoToast
		key="skip-{form.goalSkipped.id}-{form.goalSkipped.day}"
		message="No worries. Not today."
		action="?/unskipGoal"
		fields={{ goalId: form.goalSkipped.id, day: form.goalSkipped.day }}
	/>
{/if}

<style>
	.heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-m);
	}

	.heading > h1 {
		min-width: 0;
	}

	/* About 80% of a phone's width (the cards' width), its two lines balanced into a neat block
	   rather than a long line and a stray word. */
	.summary {
		width: min(82vw, 100% - 7vw);
		text-wrap: balance;
	}

	/* The screen's one big moment: the day, in the largest step, the month a quieter weight. */
	.today-date {
		font-size: var(--text-event-title);
		line-height: 1.04;
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
	}

	.month {
		display: block;
		font-weight: 500;
		color: var(--colour-text-muted);
	}

	/* The month's colour, a step smaller than body text, with its icon: there when it counts. */
	.heads-up {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		animation: heads-up-in 900ms ease-out both;
	}

	@keyframes heads-up-in {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.heads-up {
			animation: none;
		}
	}

	/* Quiet, like the month above it: a caption, not a card. */
	.weather-line {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	/* The credit Open-Meteo asks for: there, but the faintest thing on the line. */
	.weather-line a {
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
		text-decoration: none;
		white-space: nowrap;
	}

	/* The day's line, still on its way: a soft bar where it will be. */
	.line-waiting {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 10px;
	}

	.line-waiting > span {
		display: block;
		width: 85%;
		height: 0.9em;
		border-radius: 6px;
		background: var(--colour-fill);
	}

	.line-waiting > span:last-child {
		width: 60%;
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: 24px;
		margin-top: 24px;
	}

	.tools {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-s);
	}
</style>
