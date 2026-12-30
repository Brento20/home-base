<script lang="ts">
	/**
	 * Your goal for the year: what it is and why, this week's days to tick, the month's look back
	 * when it's due, where you're heading, and the year so far. Only you see this page; a shared
	 * goal shows on Home without the why, the notes or which days.
	 */
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { formatMoney } from '#lib/features/expenses/money.js';
	import { GOALS } from '#lib/copy/voice.js';
	import {
		eyesOf,
		feelsHeavy,
		gettingReady,
		goalYearFor,
		hasStarted,
		isOver,
		milestoneDue,
		reviewMonth,
		tally,
		weeksOf,
		type Goal
	} from '#lib/features/goals/goal.js';
	import GoEasy from '#lib/features/goals/GoEasy.svelte';
	import GetReady from '#lib/features/goals/GetReady.svelte';
	import GoalHero from '#lib/features/goals/GoalHero.svelte';
	import GoalParts from '#lib/features/goals/GoalParts.svelte';
	import GoalMeasure from '#lib/features/goals/GoalMeasure.svelte';
	import GoalMoney from '#lib/features/goals/GoalMoney.svelte';
	import GoalStart from '#lib/features/goals/GoalStart.svelte';
	import GoalWeek from '#lib/features/goals/GoalWeek.svelte';
	import GoalYear from '#lib/features/goals/GoalYear.svelte';
	import { potOf, themeOf } from '#lib/features/goals/helpers.js';
	import Support from '#lib/features/goals/Support.svelte';
	import Reached from '#lib/features/goals/Reached.svelte';
	import { arrivedFrom, wayBack } from '#lib/features/goals/way-back.svelte.js';
	import { endOf, monthName, weekLine, yearLine } from '#lib/features/goals/words.js';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	afterNavigate(({ from }) => arrivedFrom(from?.url.pathname));

	/** Just let one go: the first screen, ready to start again, even with last year's still on. */
	const letGoNow = $derived(page.url.searchParams.get('after') === 'letgo');
	const again = $derived(
		letGoNow &&
			[data.goal, ...data.others].every((entry) => entry?.year !== goalYearFor(data.today))
	);
	const goal = $derived(again ? null : data.goal);
	const others = $derived(again && data.goal ? [data.goal, ...data.others] : data.others);
	/** Something from here has just gone on a list or in Plans: say so, with the way to it. */
	const added = $derived.by(() => {
		const list = page.url.searchParams.get('list');
		if (list)
			return {
				line: 'That’s on your list.',
				href: `/lists/${encodeURIComponent(list)}`,
				to: 'See the list'
			};
		const plan = page.url.searchParams.get('plan');
		if (plan)
			return {
				line: 'That’s in Plans.',
				href: `/plans/${encodeURIComponent(plan)}`,
				to: 'See the plan'
			};
		const done = page.url.searchParams.get('done');
		if (done && /^\d{4}-\d{2}-01$/.test(done))
			return { line: `That’s ${monthName(done)} done. Nice one.`, href: null, to: '' };
		return null;
	});
	const started = $derived(Boolean(goal && hasStarted(goal, data.today)));
	const over = $derived(Boolean(goal && isOver(goal, data.today)));
	const theme = $derived(goal ? themeOf(goal) : null);
	/** Its first eye isn't painted: all that's asked is getting it ready. */
	const ready = $derived(Boolean(goal && gettingReady(goal) && !over));
	const reached = $derived(Boolean(goal?.reachedOn));
	const saved = $derived((goal && potOf(goal, data.today)?.saved) || 0);

	/**
	 * How many eyes it has while one's being painted (or taken back) and saved. A count, not which
	 * button it was: the goal changes underneath before the save is done.
	 */
	let painting = $state<0 | 1 | 2 | null>(null);
	const eyes = $derived<0 | 1 | 2>(!goal ? 0 : (painting ?? eyesOf(goal)));
	/** Been hard to get to: that's asked first, and the look back waits. */
	const heavy = $derived(Boolean(goal && feelsHeavy(goal, data.today)));
	const due = $derived(goal ? reviewMonth(goal, data.today) : null);

	const goes = $derived(
		goal?.measure
			? 'Reminders, ticks, look backs and what you’ve measured go too.'
			: 'Reminders, ticks and look backs go too.'
	);

	/** The year a goal can be set for now, when there isn't one. */
	const settable = $derived.by(() => {
		const year = goalYearFor(data.today);
		return [goal, ...others].some((entry) => entry?.year === year) ? null : year;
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

<PageHeader title="Your goal" back={wayBack()}>
	{#snippet trailing()}
		{#if goal && !over && !reached}<a class="button-edit" href="/goal/edit?year={goal.year}">Edit</a
			>{/if}
	{/snippet}
</PageHeader>

{#if !goal}
	{#if settable}<GoalStart
			again={letGoNow}
			pot={letGoNow ? page.url.searchParams.get('pot') : null}
		/>{/if}
{:else}
	<GoalHero {goal} today={data.today} {eyes} />
	{#if added}
		<p class="added" role="status">
			{added.line}
			{#if added.href}<a class="button-quiet" href={added.href}>{added.to}</a>{/if}
		</p>
	{/if}
	{#if ready}
		<div class="sections">
			<GetReady {goal} today={data.today} onpaint={(value) => (painting = value)} />
			{#if theme}<Support {theme} />{/if}
		</div>
	{:else}
		{#if goal.why}<p class="why"><span class="muted">Why:</span> {goal.why}</p>{/if}

		<div class="sections">
			{#if heavy}<GoEasy {goal} {letGo} />{:else if due}
				<section aria-labelledby="update-heading">
					<h2 id="update-heading" class="section-label section-heading">
						How was {monthName(due)}?
					</h2>
					<p class="muted before-button">A minute to look back, if you like.</p>
					<a class="button-primary" href="/goal/update">Do your goal update</a>
				</section>
			{/if}
			{#if !started}
				<p class="muted">{weekLine(goal, data.today)}</p>
			{:else if !over && !reached}
				<GoalWeek {goal} today={data.today} />
			{/if}

			{#if !over && !reached && !heavy}<GoalParts {goal} />{/if}

			{#if !heavy}<GoalMeasure {goal} />{/if}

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
						<a class="grouped-row" href="/plans/new?from=goal">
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
{/if}

{#if others.length || (goal && settable)}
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
			{#each others as other (other.id)}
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
				{heavy ? `${GOALS.heavy.letGo} ` : ''}{ready
					? 'What you’ve set up goes with it.'
					: saved > 0
						? `${goes} The ${formatMoney(saved)} in your savings pot stays in Money${goal.gear?.length ? ', with your list of what you need' : ''}.`
						: goes}
			</p>
		{/key}
	{/if}
{/snippet}
{#if !heavy}{@render letGo()}{/if}

<style>
	.muted {
		color: var(--colour-text-muted);
	}

	.added {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0 var(--space-s);
		margin: var(--space-m) 0 0;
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

	.sections .before-button {
		margin-bottom: var(--space-m);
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
