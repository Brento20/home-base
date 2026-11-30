<script lang="ts">
	import { forgetAddress } from '#lib/data/client.js';
	import { SvelteSet, SvelteURLSearchParams } from 'svelte/reactivity';
	import { pick } from '#lib/copy/pick.js';
	import { HEADINGS } from '#lib/copy/voice.js';
	import { page } from '$app/state';
	import CategoryList from '#lib/features/expenses/CategoryList.svelte';
	import CategoryRing from '#lib/features/expenses/CategoryRing.svelte';
	import PaceChart from '#lib/features/expenses/PaceChart.svelte';
	import SegmentedNav from '#lib/ui/SegmentedNav.svelte';
	import CompareBars from '#lib/features/expenses/CompareBars.svelte';
	import PeriodBars from '#lib/features/expenses/PeriodBars.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import TrendChart from '#lib/features/expenses/TrendChart.svelte';
	import { CATEGORIES, categoryColour, categoryLabel } from '#lib/features/expenses/categories.js';
	import { nameOf } from '#lib/features/expenses/describe.js';
	import { formatMoney } from '#lib/features/expenses/money.js';
	import { daysBetween } from '#lib/time.js';
	import {
		describeChange,
		describeRange,
		PERIODS,
		shiftPeriod,
		type DateRange,
		type ReportExpense
	} from '#lib/features/expenses/report.js';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// A fresh way of asking each visit (src/lib/copy/voice.ts).
	const heading = pick(HEADINGS.reports);

	const base = $derived(`/money/${data.group.id}/reports`);

	/**
	 * This page's URL with some query values changed (null removes one). The filter's own fields
	 * (?hiding, ?show, ?hide) never carry over: they're applied once and remembered (a cookie), and
	 * carried on they'd apply again. ?show comes once per category, and kept as a single value it
	 * left out every category but the last: the "8 hidden" that came back after a step.
	 */
	function hrefWith(changes: Record<string, string | null>) {
		const query = new SvelteURLSearchParams();
		for (const [key, value] of page.url.searchParams)
			if (!FILTER_FIELDS.includes(key) && !(key in changes)) query.append(key, value);
		for (const [key, value] of Object.entries(changes)) if (value !== null) query.set(key, value);
		const text = query.toString();
		return text ? `${base}?${text}` : base;
	}

	const FILTER_FIELDS = ['hiding', 'show', 'hide'];

	/**
	 * What's left out is remembered by the server (a cookie), not the address, so every period's
	 * figures this phone has kept are now wrong: they go, and each is fetched again as it's opened.
	 */
	function filterChanged() {
		picking = false;
		forgetAddress(base);
	}
	const categoryHref = (key: string | null) => hrefWith({ category: key });

	/** A week, fortnight or month: by a day in it. The category you picked stays picked. */
	const periodHref = (range: DateRange) => hrefWith({ at: range.from, from: null, to: null });

	// Categories left out of every figure ("without rent"), and the picker for them.
	let picking = $state(false);
	// What the switches show while the sheet is open: what's left in now, until you press Show.
	// Kept here rather than in the checkboxes, so closing without Show forgets your taps and the
	// switches always match the figures when it opens.
	const draft = new SvelteSet<string>();
	function openPicker() {
		draft.clear();
		for (const category of CATEGORIES) if (!hidden.has(category.key)) draft.add(category.key);
		picking = true;
	}
	// Any dates you like.
	let choosing = $state(false);
	const hidden = $derived(new Set(data.hidden));
	const hiddenWords = $derived(
		CATEGORIES.filter((c) => hidden.has(c.key))
			.map((c) => c.label)
			.join(', ')
	);
	/** The page's query, less what the picker sets, for its hidden fields. */
	const carried = $derived(
		[...page.url.searchParams].filter(([key]) => !['hide', 'show', 'hiding'].includes(key))
	);
	const shortDate = (dateISO: string) =>
		new Date(`${dateISO}T00:00:00Z`).toLocaleDateString('en-AU', {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
	const count = (n: number) => `${n} ${n === 1 ? 'expense' : 'expenses'}`;

	// Overview's headline: the total, how it compares, and the daily average. This month is
	// measured against the same point last month, not all of it, so day 5 isn't "down 80%".
	const headline = $derived.by(() => {
		if (data.mode !== 'overview') return null;
		const { report, summary, previous, pace } = data;
		const soFar = data.isCurrent && pace.now.length > 0;
		const days = soFar ? pace.now.length : daysBetween(report.range.from, report.range.to) + 1;
		const against = soFar
			? (pace.before[Math.min(pace.now.length, pace.before.length) - 1] ?? 0)
			: previous.totalCents;
		const change = summary.totalCents - against;
		const ratio = against > 0 ? change / against : null;
		const when = soFar ? data.soFarName : data.beforeName;
		return {
			daily: Math.round(summary.totalCents / Math.max(days, 1)),
			change,
			words:
				against === 0 && summary.totalCents === 0
					? null
					: against === 0
						? `Nothing spent by ${when}`
						: change === 0
							? `Level with ${when}`
							: `${formatMoney(Math.abs(change))}${ratio === null ? '' : ` (${Math.round(Math.abs(ratio) * 100)}%)`} ${change > 0 ? 'more' : 'less'} than ${when}`
		};
	});

	const personColour = (id: string) =>
		data.people.find((person) => person.id === id)?.accentColour ?? 'var(--colour-text-faint)';
</script>

<svelte:head>
	<title>Reports · {data.group.name} · home base</title>
</svelte:head>

<PageHeader title={heading}>
	{#snippet lead()}
		<a class="button-quiet" href="/money/{data.group.id}"
			><Icon name="back" size={18} /> {data.group.name}</a
		>
	{/snippet}
	{#snippet trailing()}
		<button
			type="button"
			class="button-quiet filter-button"
			class:on={hidden.size > 0}
			onclick={openPicker}
			aria-label={hidden.size ? `Filter: ${hidden.size} left out` : 'Filter categories'}
		>
			<Icon name="filter" size={18} />
			{hidden.size ? `${hidden.size} hidden` : 'Filter'}
		</button>
	{/snippet}
</PageHeader>

<div class="modes">
	<SegmentedNav
		label="Report by"
		items={PERIODS.map((period) => ({ href: `${base}?period=${period.key}`, label: period.label }))}
		active={data.mode === 'overview' && data.period
			? PERIODS.findIndex((period) => period.key === data.period)
			: -1}
	/>
</div>

<!-- Leaving categories out of every figure ("without rent"): opened from Filter, top right. -->
<Sheet open={picking} title="Categories" onclose={() => (picking = false)}>
	<form
		method="GET"
		action={base}
		class="picker"
		data-sveltekit-reset="false"
		onsubmit={filterChanged}
	>
		{#each carried as [key, value] (key + value)}
			<input type="hidden" name={key} {value} />
		{/each}
		<input type="hidden" name="hiding" value="1" />
		<p class="picker-note">Turn off anything you want left out of the figures, like rent.</p>
		<ul class="grouped">
			{#each CATEGORIES as category (category.key)}
				<li>
					<label class="grouped-row switch-row">
						<span class="grouped-label picker-label"
							><span class="swatch" style:--swatch={category.colour}></span>{category.label}</span
						>
						<input
							class="hidden-input"
							type="checkbox"
							role="switch"
							name="show"
							value={category.key}
							checked={draft.has(category.key)}
							onchange={(event) =>
								event.currentTarget.checked ? draft.add(category.key) : draft.delete(category.key)}
						/>
						<span class="switch" aria-hidden="true"></span>
					</label>
				</li>
			{/each}
		</ul>
		<button class="button-primary">Show</button>
	</form>
</Sheet>

{#snippet drillList(expenses: ReportExpense[])}
	{#if expenses.length === 0}
		<p class="quiet">Nothing in this category.</p>
	{:else}
		<ul class="grouped">
			{#each expenses as expense (expense.id)}
				<li>
					<a class="grouped-row" href="/money/{data.group.id}/expenses/{expense.id}">
						<span class="grouped-label"
							>{expense.description}<span class="grouped-sub"
								>{shortDate(expense.spentOn)}{data.group.personal
									? ''
									: ` · ${nameOf(data.people, expense.paidBy, data.me.id)} paid`}</span
							></span
						>
						<span class="amount">{formatMoney(expense.amountCents)}</span>
						<span class="grouped-chevron" aria-hidden="true"><Icon name="chevron" size={16} /></span
						>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#if data.mode === 'overview'}
	{@const { report } = data}
	<!--
		The summary, as Health and Screen Time do it: which period and its dates, with arrows to
		step back and forward; the ring at a glance (Wallet's, with the total in the middle); how
		many and a day's average; how it compares, in words; then the last six periods as bars
		with the average marked.
	-->
	<GlassCard>
		<div class="summary-head">
			<div class="summary-when">
				<h2 class="period-name">{data.title}</h2>
				<!-- Always there, so the card keeps its height from one period to the next. -->
				<p class="period-dates">{data.title !== data.dates ? data.dates : '\u00a0'}</p>
			</div>
			{#if data.period}
				{@const before = shiftPeriod(data.period, report.range, -1)}
				{@const after = shiftPeriod(data.period, report.range, 1)}
				<div class="steppers">
					<a
						class="step"
						href={periodHref(before)}
						aria-label="Previous {data.period}"
						data-sveltekit-reset="false"><Icon name="back" size={18} /></a
					>
					{#if data.isCurrent}
						<span class="step off" aria-hidden="true"><Icon name="chevron" size={18} /></span>
					{:else}
						<a
							class="step"
							href={after.from > data.today
								? hrefWith({ at: null, from: null, to: null })
								: periodHref(after)}
							aria-label="Next {data.period}"
							data-sveltekit-reset="false"><Icon name="chevron" size={18} /></a
						>
					{/if}
				</div>
			{:else}
				<a
					class="button-quiet"
					href={hrefWith({ from: null, to: null, at: null })}
					data-sveltekit-reset="false">Back to now</a
				>
			{/if}
		</div>

		{#if data.category}
			<p class="focus">
				<span class="focus-dot" style:background={categoryColour(data.category)}></span>
				{categoryLabel(data.category)}
				<a href={categoryHref(null)} data-sveltekit-reset="false" aria-label="Show all categories"
					><Icon name="close" size={14} /></a
				>
			</p>
		{/if}
		<!-- At a glance: the split by category, the total (or the picked one's) in the middle. -->
		<div class="glance">
			<CategoryRing
				categories={report.categories}
				totalCents={report.totalCents}
				selected={data.category}
				hrefFor={categoryHref}
			/>
		</div>
		<p class="total-sub">
			{#if data.summary.count === 0}
				{data.isCurrent ? 'Nothing spent yet' : 'Nothing spent'}
			{:else}
				{count(data.summary.count)}{headline ? ` · ${formatMoney(headline.daily)} a day` : ''}
			{/if}
		</p>
		<!-- A line kept for the comparison even when there's none, so the card doesn't jump. -->
		<p class="change">
			{#if headline?.words}
				<span class="change-mark" aria-hidden="true"
					>{headline.change > 0 ? '▲' : headline.change < 0 ? '▼' : '='}</span
				>
				{headline.words}
			{:else}
				&nbsp;
			{/if}
		</p>
		{#if hidden.size}
			<p class="without">
				Without {hiddenWords} ·
				<a
					href={hrefWith({ hide: '', hiding: null, show: null })}
					data-sveltekit-reset="false"
					onclick={() => forgetAddress(base)}>Show all</a
				>
			</p>
		{/if}

		{#if data.period && data.history.length}
			<div class="history">
				<PeriodBars
					history={data.history}
					current={report.range}
					hrefFor={periodHref}
					unit={data.period}
					colour={data.category ? categoryColour(data.category) : 'var(--chart-1)'}
				/>
			</div>
		{/if}
	</GlassCard>

	{#if report.count > 0}
		<section aria-labelledby="where-heading">
			<h2 id="where-heading" class="section-label caption-label">Categories</h2>
			<CategoryList
				categories={report.categories}
				changes={data.changes}
				against={data.isCurrent ? data.soFarName : data.beforeName}
				selected={data.category}
				hrefFor={categoryHref}
			/>
		</section>

		{#if data.category && data.drill}
			<section aria-labelledby="drill-heading">
				<h2 id="drill-heading" class="section-label caption-label">
					{categoryLabel(data.category)} · {count(data.drill.length)}
				</h2>
				{@render drillList(data.drill)}
			</section>
		{/if}

		<section aria-labelledby="trend-heading">
			<h2 id="trend-heading" class="section-label caption-label">
				{report.bucket === 'day'
					? 'Each day'
					: report.bucket === 'week'
						? 'Each week'
						: 'Each month'}
			</h2>
			<TrendChart
				series={data.trend}
				bucket={report.bucket}
				colour={data.category ? categoryColour(data.category) : 'var(--chart-1)'}
				title={data.category ? categoryLabel(data.category) : 'Spending'}
				today={data.today}
			/>
		</section>

		{#if data.paidBy.length > 1}
			{@const paidTotal = data.paidBy.reduce((sum, row) => sum + row.cents, 0)}
			<section aria-labelledby="paid-heading">
				<h2 id="paid-heading" class="section-label caption-label">Who paid</h2>
				<div class="split" aria-hidden="true">
					{#each data.paidBy as row, index (row.personId)}
						<span
							class="split-part"
							style:flex-grow={row.cents}
							style:background={personColour(row.personId)}
							style:--i={index}
						></span>
					{/each}
				</div>
				<ul class="grouped">
					{#each data.paidBy as row (row.personId)}
						<li class="grouped-row">
							<span class="split-dot" style:background={personColour(row.personId)}></span>
							<span class="grouped-label"
								>{nameOf(data.people, row.personId, data.me.id)}<span class="grouped-sub"
									>{Math.round((row.cents / paidTotal) * 100)}% of the total</span
								></span
							>
							<span class="amount">{formatMoney(row.cents)}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if !data.category && data.biggest.length > 0}
			<section aria-labelledby="biggest-heading">
				<h2 id="biggest-heading" class="section-label caption-label">Biggest spends</h2>
				{@render drillList(data.biggest)}
			</section>
		{/if}
	{/if}

	<section aria-labelledby="other-heading">
		<h2 id="other-heading" class="section-label caption-label">Other dates</h2>
		<ul class="grouped">
			<li>
				<button type="button" class="grouped-row" onclick={() => (choosing = true)}>
					<span class="grouped-icon" style:--icon-colour="var(--chart-1)"
						><Icon name="calendar" size={16} /></span
					>
					<span class="grouped-label">Choose dates</span>
					<span class="grouped-chevron" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				</button>
			</li>
			<li>
				<a class="grouped-row" href="{base}?mode=compare">
					<span class="grouped-icon" style:--icon-colour="var(--chart-3)"
						><Icon name="chart" size={16} /></span
					>
					<span class="grouped-label">Compare two periods</span>
					<span class="grouped-chevron" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		</ul>
	</section>

	<Sheet open={choosing} title="Choose dates" onclose={() => (choosing = false)}>
		<form
			method="GET"
			action={base}
			class="picker"
			data-sveltekit-reset="false"
			onsubmit={() => (choosing = false)}
		>
			<label class="field">
				<span class="field-label">From</span>
				<input class="field-input" type="date" name="from" value={report.range.from} required />
			</label>
			<label class="field">
				<span class="field-label">To</span>
				<input class="field-input" type="date" name="to" value={report.range.to} required />
			</label>
			<button class="button-primary">Show</button>
		</form>
	</Sheet>
{:else}
	{@const { comparison } = data}
	{@const aLabel = describeRange(comparison.a.range)}
	{@const bLabel = describeRange(comparison.b.range)}
	<form method="GET" action={base} class="compare-form">
		<input type="hidden" name="mode" value="compare" />
		<fieldset class="field">
			<legend class="field-label">Compare</legend>
			<div class="range-row">
				<input
					class="field-input"
					type="date"
					name="aFrom"
					value={comparison.a.range.from}
					aria-label="First range from"
					required
				/>
				<input
					class="field-input"
					type="date"
					name="aTo"
					value={comparison.a.range.to}
					aria-label="First range to"
					required
				/>
			</div>
		</fieldset>
		<fieldset class="field">
			<legend class="field-label">With</legend>
			<div class="range-row">
				<input
					class="field-input"
					type="date"
					name="bFrom"
					value={comparison.b.range.from}
					aria-label="Second range from"
					required
				/>
				<input
					class="field-input"
					type="date"
					name="bTo"
					value={comparison.b.range.to}
					aria-label="Second range to"
					required
				/>
			</div>
		</fieldset>
		<div class="compare-actions">
			<a class="button-quiet" href="{base}?mode=compare">This month and last</a>
			<button class="button-secondary">Compare</button>
		</div>
	</form>

	<GlassCard>
		<div class="versus">
			<div>
				<p class="versus-label">{aLabel}</p>
				<p class="versus-total">{formatMoney(comparison.a.totalCents)}</p>
			</div>
			<div>
				<p class="versus-label">{bLabel}</p>
				<p class="versus-total">{formatMoney(comparison.b.totalCents)}</p>
			</div>
		</div>
		<p class="versus-change">
			{comparison.a.totalCents === 0 && comparison.b.totalCents === 0
				? 'No spending in either range.'
				: `${describeChange(comparison.changeCents, comparison.changeRatio)} in ${bLabel}`}
		</p>
	</GlassCard>

	{#if data.pace.a.length || data.pace.b.length}
		<section aria-labelledby="compare-pace-heading">
			<h2 id="compare-pace-heading" class="section-label caption-label">
				{data.category ? `${categoryLabel(data.category)} pace` : 'Pace'}
			</h2>
			<PaceChart
				now={data.pace.b}
				before={data.pace.a}
				nowLabel={bLabel}
				beforeLabel={aLabel}
				colour={data.category ? categoryColour(data.category) : 'var(--chart-1)'}
			/>
		</section>
	{/if}

	{#if comparison.categories.length > 0}
		<section aria-labelledby="compare-heading">
			<h2 id="compare-heading" class="section-label caption-label">By category</h2>
			<CompareBars
				categories={comparison.categories}
				{aLabel}
				{bLabel}
				selected={data.category}
				hrefFor={categoryHref}
			/>
		</section>
	{/if}

	{#if data.category && data.drill}
		<section aria-labelledby="drill-heading">
			<div class="drill-head">
				<h2 id="drill-heading" class="section-label caption-label">
					{categoryLabel(data.category)}
				</h2>
				<a class="button-quiet" href={categoryHref(null)} data-sveltekit-reset="false"
					>All categories</a
				>
			</div>
			<h3 class="drill-range">{aLabel}</h3>
			{@render drillList(data.drill.a)}
			<h3 class="drill-range">{bLabel}</h3>
			{@render drillList(data.drill.b)}
		</section>
	{/if}
{/if}

<style>
	.picker {
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
	}
	.picker-note {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
	.picker-label {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: flex-start;
		gap: 10px;
		text-align: left;
	}
	.picker .swatch {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--swatch);
	}
	.period-dates {
		font-size: var(--text-small);
		color: var(--colour-text-faint);
	}
	.modes {
		margin-bottom: var(--space-l);
	}
	a.step:active {
		background: var(--colour-accent-soft);
	}
	.split {
		display: flex;
		gap: 2px;
		height: 12px;
		overflow: hidden;
		border-radius: 6px;
	}
	.split-part {
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		flex-basis: 0;
		min-width: 4px;
		animation: split-in 700ms var(--spring-soft) both;
		animation-delay: calc(var(--i) * 80ms);
		transform-origin: left;
	}
	@keyframes split-in {
		from {
			transform: scaleX(0);
		}
	}
	.split-dot {
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	@media (prefers-reduced-motion: reduce) {
		.split-part {
			animation: none;
		}
	}
	section {
		margin-top: var(--space-xl);
	}
	.section-label {
		margin-bottom: var(--space-s);
	}
	.quiet {
		color: var(--colour-text-muted);
	}
	.drill-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.drill-head .section-label {
		margin: 0;
	}
	.drill-range {
		margin: var(--space-m) 0 var(--space-xs);
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
	}
	.compare-form {
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
		margin-bottom: var(--space-l);
	}
	.range-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-s);
	}
	.compare-actions {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.compare-actions .button-secondary {
		min-height: 44px;
	}
	.versus {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-m);
	}
	.versus-label {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}
	.versus-total {
		margin-top: 2px;
		font-size: var(--text-page-title);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		font-variant-numeric: tabular-nums;
		font-family: var(--font-display);
	}
	.versus-change {
		margin-top: var(--space-m);
		padding-top: var(--space-s);
		border-top: var(--hairline) solid var(--colour-separator);
		font-size: var(--text-small);
	}

	/* Filter, top right, as an iOS bar button: accent when something's left out. */
	.filter-button {
		gap: 6px;
	}

	.filter-button.on {
		color: var(--colour-accent);
	}

	.summary-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.period-name {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.period-dates {
		margin-top: 2px;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.steppers {
		display: flex;
		flex: none;
		gap: 8px;
	}

	.step {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--colour-fill);
		color: var(--colour-text);
	}

	.step.off {
		color: var(--colour-text-faint);
		opacity: 0.4;
	}

	/* The picked category, as a removable token above the figure. */
	.focus {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-top: var(--space-m);
		padding: 4px 6px 4px 12px;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		font-size: var(--text-small);
	}

	.focus-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}

	.focus a {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		color: var(--colour-text-muted);
	}

	.glance {
		margin: var(--space-m) auto var(--space-s);
		max-width: 240px;
	}

	.total-sub {
		text-align: center;
	}

	.change,
	.without {
		text-align: center;
	}

	.total-sub,
	.change,
	.without {
		margin-top: 4px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	/* Room for two lines whether the comparison takes one, two or none, so the card's height
	   holds steady as you step through periods. */
	.change {
		min-height: 2lh;
		text-wrap: balance;
	}

	.change-mark {
		font-size: 0.75em;
	}

	.without a {
		color: var(--colour-accent);
	}

	.history {
		margin-top: var(--space-l);
		padding-top: var(--space-m);
		border-top: var(--hairline) solid var(--colour-separator);
	}

	.amount {
		flex: none;
		font-variant-numeric: tabular-nums;
	}

	section {
		margin-top: var(--space-xl);
	}
</style>
