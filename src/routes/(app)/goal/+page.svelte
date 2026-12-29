<script lang="ts">
	/**
	 * Your goal for the year: what it is and why, this week's days to tick, the month's look back
	 * when it's due, where you're heading, and the year so far. Only you see this page; a shared
	 * goal shows on Home without the why, the notes or which days.
	 */
	import { afterNavigate } from '$app/navigation';
	import { formatMoney } from '#lib/features/expenses/money.js';
	import { pick } from '#lib/copy/pick.js';
	import { GOALS } from '#lib/copy/voice.js';
	import {
		eyesOf,
		feelsHeavy,
		goalYearFor,
		hasStarted,
		isOver,
		milestoneDue,
		reviewMonth,
		tally,
		weeksOf,
		type Goal
	} from '#lib/features/goals/goal.js';
	import Daruma from '#lib/features/goals/Daruma.svelte';
	import GoEasy from '#lib/features/goals/GoEasy.svelte';
	import GoalHero from '#lib/features/goals/GoalHero.svelte';
	import GoalParts from '#lib/features/goals/GoalParts.svelte';
	import GoalMoney from '#lib/features/goals/GoalMoney.svelte';
	import GoalWeek from '#lib/features/goals/GoalWeek.svelte';
	import GoalYear from '#lib/features/goals/GoalYear.svelte';
	import LookBack from '#lib/features/goals/LookBack.svelte';
	import { potOf, themeOf } from '#lib/features/goals/helpers.js';
	import Support from '#lib/features/goals/Support.svelte';
	import Reached from '#lib/features/goals/Reached.svelte';
	import { endOf, monthName, weekLine, yearLine } from '#lib/features/goals/words.js';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const empty = pick(GOALS.empty);
	const goal = $derived(data.goal);
	const started = $derived(Boolean(goal && hasStarted(goal, data.today)));
	const over = $derived(Boolean(goal && isOver(goal, data.today)));
	const theme = $derived(goal ? themeOf(goal) : null);
	const reached = $derived(Boolean(goal?.reachedOn));
	const saved = $derived((goal && potOf(goal, data.today)?.saved) || 0);

	// Straight from setting it, the first eye is painted as you watch.
	let fresh = $state(false);
	afterNavigate(({ from }) => {
		if (from?.route.id !== '/(app)/goal/new') return;
		fresh = true;
		setTimeout(() => (fresh = false), 700);
	});
	/** The second eye, while it's being saved. */
	let painting = $state<boolean | null>(null);
	const eyes = $derived<0 | 1 | 2>(
		fresh || !goal ? 0 : painting === null ? eyesOf(goal) : painting ? 2 : 1
	);
	/** Been hard to get to: that's asked first, and the look back waits. */
	const heavy = $derived(Boolean(goal && feelsHeavy(goal, data.today)));
	const due = $derived(goal ? reviewMonth(goal, data.today) : null);

	/** The year a goal can be set for now, when there isn't one. */
	const settable = $derived.by(() => {
		const year = goalYearFor(data.today);
		return [goal, ...data.others].some((entry) => entry?.year === year) ? null : year;
	});

	function otherLine(other: Goal) {
		if (!hasStarted(other, data.today)) return weekLine(other, data.today);
		return yearLine(other, tally(weeksOf(other, data.today)));
	}
	const ANSWER = { keep: 'Kept going', easier: 'Made it easier', more: 'Stepped it up' };
</script>

<svelte:head>
	<title>Your goal · home base</title>
</svelte:head>

<PageHeader title="Your goal" back={{ href: '/home', name: 'Home' }}>
	{#snippet trailing()}
		{#if goal && !over && !reached}<a class="button-edit" href="/goal/edit?year={goal.year}">Edit</a
			>{/if}
	{/snippet}
</PageHeader>

{#if !goal}
	<div class="empty">
		<div class="doll"><Daruma eyes={0} size={172} tippable /></div>
		<h2 class="section-heading">{empty}</h2>
		<p class="muted">
			This is a Daruma, a good-luck doll from Japan. It comes with blank eyes: paint one when you
			set a goal, and the other when you get there. Knock it over and it gets back up.
		</p>
		<p class="muted">
			We’ll help you find one small step you can do most weeks, and look back with you once a month.
			It’s just for you unless you share it.
		</p>
		<a class="button-primary" href="/goal/new">Set a {settable} goal</a>
	</div>
{:else}
	<GoalHero {goal} today={data.today} {eyes} />
	{#if goal.why}<p class="why"><span class="muted">Why:</span> {goal.why}</p>{/if}

	<div class="sections">
		{#if heavy}<GoEasy {goal} {letGo} />{:else if due}<LookBack
				{goal}
				month={due}
				today={data.today}
			/>{/if}
		{#if !started}
			<p class="muted">{weekLine(goal, data.today)}</p>
		{:else if !over && !reached}
			<GoalWeek {goal} today={data.today} />
		{/if}

		{#if !over && !reached && !heavy}<GoalParts {goal} />{/if}

		<GoalMoney {goal} today={data.today} problem={form?.savings} />

		{#if goal.milestone && goal.milestoneBy && !over && !reached && !heavy}
			<section aria-labelledby="stop-heading">
				<h2 id="stop-heading" class="section-label section-heading">
					By {endOf(goal.milestoneBy)}
				</h2>
				<p>{goal.milestone}</p>
				{#if goal.treat}<p class="muted">Then: {goal.treat}</p>{/if}
				{#if milestoneDue(goal, data.today) && !due}
					<a class="button-secondary" href="/goal/edit?year={goal.year}">Pick the next stop</a>
				{/if}
			</section>
		{/if}

		{#if started && !over && !reached && !heavy}
			<ul class="grouped">
				<li>
					<a class="grouped-row" href="/plans/new">
						<span class="grouped-icon" style:--icon-colour="var(--colour-accent)"
							><Icon name="calendar" size={18} /></span
						>
						<span class="grouped-label"
							>Put a time in Plans<span class="grouped-sub"
								>People at home can see plans, so call it what you like</span
							></span
						>
						<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
					</a>
				</li>
			</ul>
		{/if}

		<!-- When it's all a bit much, the page is shorter too. -->
		{#if !heavy}<GoalYear {goal} today={data.today} />{/if}

		{#if started && !heavy}<Reached {goal} onpaint={(value) => (painting = value)} />{/if}

		{#if theme && !over}<Support {theme} />{/if}

		{#if goal.checkIns.length}
			<section aria-labelledby="back-heading">
				<h2 id="back-heading" class="section-label section-heading">Looking back</h2>
				<ul class="grouped">
					{#each goal.checkIns as entry (entry.month)}
						<li>
							<div class="grouped-row">
								<span class="grouped-label"
									>{monthName(entry.month)}<span class="grouped-sub"
										>{ANSWER[entry.answer]}{entry.note ? `. ${entry.note}` : ''}</span
									></span
								>
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}

{#if data.others.length || (goal && settable)}
	<section class="others" aria-labelledby="others-heading">
		<h2 id="others-heading" class="section-label section-heading">Other years</h2>
		<ul class="grouped">
			{#if goal && settable}
				<li>
					<a class="grouped-row" href="/goal/new">
						<span class="grouped-label">Set a {settable} goal</span>
						<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
					</a>
				</li>
			{/if}
			{#each data.others as other (other.id)}
				<li>
					<a class="grouped-row" href="/goal?year={other.year}">
						<span class="grouped-label"
							>{other.year}: {other.title}<span class="grouped-sub">{otherLine(other)}</span></span
						>
						<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#snippet letGo()}
	{#if goal}
		{#key goal.id}
			<ConfirmDelete
				action="?/delete&id={goal.id}"
				label={over || reached ? 'Delete this goal' : 'Let this goal go'}
				confirmLabel={over || reached ? 'Tap again to delete it' : 'Tap again to let it go'}
			/>
			<p class="goes">
				{heavy ? `${GOALS.heavy.letGo} ` : ''}{saved > 0
					? `Reminders, ticks and look backs go too. The ${formatMoney(saved)} in your savings pot stays in Money${goal.gear?.length ? ', with your list of what you need' : ''}.`
					: 'Reminders, ticks and look backs go too.'}
			</p>
		{/key}
	{/if}
{/snippet}
{#if !heavy}{@render letGo()}{/if}

<style>
	.muted {
		color: var(--colour-text-muted);
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-m);
	}

	.empty p,
	.empty h2 {
		margin: 0;
	}

	.doll {
		align-self: center;
	}

	.why {
		margin: var(--space-m) 0 0;
	}

	.sections {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
		margin-top: var(--space-xl);
	}

	.sections p {
		margin-top: 0;
	}

	.goes {
		margin: 0;
		padding: 0 4px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.others {
		margin-top: var(--space-xl);
	}
</style>
