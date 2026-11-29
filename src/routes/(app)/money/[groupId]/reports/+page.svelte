<script lang="ts">
	import { pick } from '#lib/copy/pick.js';
	import { HEADINGS } from '#lib/copy/voice.js';
	import { page } from '$app/state';
	import CategoryBars from '#lib/features/expenses/CategoryBars.svelte';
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

	/** This page's URL with some query values changed (null removes one). */
	function hrefWith(changes: Record<string, string | null>) {
		const merged = { ...Object.fromEntries(page.url.searchParams), ...changes };
		const kept = Object.entries(merged).filter(
			(entry): entry is [string, string] => entry[1] !== null
		);
		const query = new URLSearchParams(kept).toString();
		return query ? `${base}?${query}` : base;
	}

	const categoryHref = (key: string | null) => hrefWith({ category: key });
	const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

	/** A week, fortnight or month: by a day in it, with the category and dates cleared. */
	const periodHref = (range: DateRange) =>
		hrefWith({ at: range.from, from: null, to: null, category: null });

	// Categories left out of every figure ("without rent"), and the picker for them.
	let picking = $state(false);
	const hidden = $derived(new Set(data.hidden));
	const hiddenWords = $derived(
		CATEGORIES.filter((c) => hidden.has(c.key))
			.map((c) => c.label)
			.join(', ')
	);
	/** The page's query, less what the picker sets, for its hidden fields. */
	const carried = $derived(
		[...page.url.searchParams].filter(
			([key]) => !['hide', 'show', 'hiding', 'category'].includes(key)
		)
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
		const { report, previous, pace } = data;
		const soFar = data.isCurrent && pace.now.length > 0;
		const days = soFar ? pace.now.length : daysBetween(report.range.from, report.range.to) + 1;
		const against = soFar
			? (pace.before[Math.min(pace.now.length, pace.before.length) - 1] ?? 0)
			: previous.totalCents;
		const change = report.totalCents - against;
		const ratio = against > 0 ? change / against : null;
		const when = soFar ? data.soFarName : data.beforeName;
		return {
			daily: Math.round(report.totalCents / Math.max(days, 1)),
			change,
			words:
				against === 0 && report.totalCents === 0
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

<div class="filters">
	<button
		type="button"
		class="filter-chip"
		class:on={hidden.size > 0}
		onclick={() => (picking = true)}
	>
		<Icon name="filter" size={16} />
		{hidden.size ? `Without ${hiddenWords}` : 'All categories'}
	</button>
	{#if hidden.size}
		<a
			class="button-quiet"
			href={hrefWith({ hide: '', hiding: null, show: null })}
			data-sveltekit-noscroll>Show all</a
		>
	{/if}
</div>

<Sheet open={picking} title="Categories" onclose={() => (picking = false)}>
	<form method="GET" action={base} class="picker" onsubmit={() => (picking = false)}>
		{#each carried as [key, value] (key + value)}
			<input type="hidden" name={key} {value} />
		{/each}
		<input type="hidden" name="hiding" value="1" />
		<p class="picker-note">Turn off anything you want left out, like rent.</p>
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
							checked={!hidden.has(category.key)}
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
		<ul class="drill">
			{#each expenses as expense (expense.id)}
				<li>
					<a href="/money/{data.group.id}/expenses/{expense.id}">
						<span class="drill-date">{shortDate(expense.spentOn)}</span>
						<span class="drill-text">
							<span>{expense.description}</span>
							<span class="drill-meta">{nameOf(data.people, expense.paidBy, data.me.id)} paid</span>
						</span>
						<span class="drill-amount">{formatMoney(expense.amountCents)}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#if data.mode === 'overview'}
	{@const { report } = data}
	<div class="period">
		{#if data.period}
			{@const before = shiftPeriod(data.period, report.range, -1)}
			{@const after = shiftPeriod(data.period, report.range, 1)}
			<a
				class="step"
				href={periodHref(before)}
				aria-label="Previous {data.period}"
				data-sveltekit-noscroll><Icon name="back" size={20} /></a
			>
			<span class="period-title">
				<h2>{data.title}</h2>
				{#if data.title !== data.dates}<span class="period-dates">{data.dates}</span>{/if}
			</span>
			{#if data.isCurrent}
				<span class="step" aria-hidden="true"></span>
			{:else}
				<a
					class="step"
					href={after.from > data.today
						? hrefWith({ at: null, from: null, to: null })
						: periodHref(after)}
					aria-label="Next {data.period}"
					data-sveltekit-noscroll><Icon name="chevron" size={20} /></a
				>
			{/if}
		{:else}
			<span class="period-title"><h2>{data.title}</h2></span>
			<a class="button-quiet" href={hrefWith({ from: null, to: null, at: null })}>Back to now</a>
		{/if}
	</div>

	<details class="custom" open={!data.period}>
		<summary>Pick dates&nbsp;·&nbsp;<a href="{base}?mode=compare">compare two ranges</a></summary>
		<form method="GET" action={base} class="range-form">
			<label class="field">
				<span class="field-label">From</span>
				<input class="field-input" type="date" name="from" value={report.range.from} required />
			</label>
			<label class="field">
				<span class="field-label">To</span>
				<input class="field-input" type="date" name="to" value={report.range.to} required />
			</label>
			<button class="button-secondary">Show</button>
		</form>
	</details>

	<GlassCard>
		<p class="total">{formatMoney(report.totalCents)}</p>
		<p class="total-label">
			{data.category ? `on ${categoryLabel(data.category).toLowerCase()} · ` : ''}spent across {count(
				report.count
			)}
		</p>
		{#if headline}
			<div class="facts">
				{#if headline.words}
					<p class="fact">
						<span
							class="change"
							class:up={headline.change > 0}
							class:down={headline.change < 0}
							aria-hidden="true">{headline.change > 0 ? '↑' : headline.change < 0 ? '↓' : '='}</span
						>
						{headline.words}
					</p>
				{/if}
				<p class="fact">
					<span class="fact-figure">{formatMoney(headline.daily)}</span> a day on average
				</p>
			</div>
		{/if}
	</GlassCard>

	{#if data.period && data.history.length}
		<section aria-labelledby="history-heading">
			<h2 id="history-heading" class="section-label caption-label">
				{data.category
					? `${categoryLabel(data.category)}, ${data.period} by ${data.period}`
					: capitalise(`${data.period} by ${data.period}`)}
			</h2>
			<PeriodBars
				history={data.history}
				current={report.range}
				hrefFor={periodHref}
				unit={data.period}
				colour={data.category ? categoryColour(data.category) : 'var(--chart-1)'}
			/>
		</section>
	{/if}

	{#if report.count === 0}
		<p class="quiet spaced">No expenses in {describeRange(report.range)}.</p>
	{:else}
		<section aria-labelledby="where-heading">
			<h2 id="where-heading" class="section-label caption-label">Where it went</h2>
			<CategoryRing
				categories={report.categories}
				totalCents={report.totalCents}
				selected={data.category}
				hrefFor={categoryHref}
			/>
			<CategoryBars
				categories={report.categories}
				selected={data.category}
				hrefFor={categoryHref}
				changes={data.changes}
				against={data.isCurrent ? data.soFarName : data.beforeName}
			/>
		</section>

		{#if data.category && data.drill}
			<section aria-labelledby="drill-heading">
				<div class="drill-head">
					<h2 id="drill-heading" class="section-label caption-label">
						{categoryLabel(data.category)} · {count(data.drill.length)}
					</h2>
					<a class="button-quiet" href={categoryHref(null)} data-sveltekit-reset="false"
						>All categories</a
					>
				</div>
				{@render drillList(data.drill)}
			</section>
		{/if}

		<section aria-labelledby="trend-heading">
			<h2 id="trend-heading" class="section-label caption-label">
				{data.category ? `${categoryLabel(data.category)} over time` : 'Over time'}
			</h2>
			<TrendChart
				series={data.trend}
				bucket={report.bucket}
				colour={data.category ? categoryColour(data.category) : 'var(--chart-1)'}
				title={data.category ? categoryLabel(data.category) : 'Spending'}
				today={data.today}
			/>
		</section>

		<section aria-labelledby="pace-heading">
			<h2 id="pace-heading" class="section-label caption-label">Pace</h2>
			<PaceChart
				now={data.pace.now}
				before={data.pace.before}
				nowLabel={data.title}
				beforeLabel={capitalise(data.beforeName)}
				colour={data.category ? categoryColour(data.category) : 'var(--chart-1)'}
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
				<ul class="split-key">
					{#each data.paidBy as row (row.personId)}
						<li>
							<span class="split-dot" style:background={personColour(row.personId)}></span>
							<span class="split-name">{nameOf(data.people, row.personId, data.me.id)}</span>
							<span class="split-share">{Math.round((row.cents / paidTotal) * 100)}%</span>
							<span class="drill-amount">{formatMoney(row.cents)}</span>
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
	.filters {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 14px 0 var(--space-m);
	}

	.filter-chip {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		max-width: 100%;
		min-height: 36px;
		padding: 0 14px 0 12px;
		overflow: hidden;
		border: 1px solid var(--colour-fill-strong);
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		color: var(--colour-text-muted);
		font-size: var(--text-small);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.filter-chip.on {
		border-color: var(--colour-accent);
		color: var(--colour-text);
	}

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

	.period-title {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		text-align: center;
	}

	.period-dates {
		font-size: var(--text-small);
		color: var(--colour-text-faint);
	}

	.modes {
		margin-bottom: var(--space-l);
	}

	.period {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-s);
	}

	.period h2 {
		flex: 1;
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
		text-align: center;
		font-family: var(--font-display);
	}

	.step {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border-radius: 50%;
		color: var(--colour-text-muted);
	}

	a.step:active {
		background: var(--colour-accent-soft);
	}

	.custom {
		margin: var(--space-s) 0 var(--space-l);
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		text-align: center;
	}

	.custom summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		cursor: pointer;
		list-style: none;
	}

	.custom summary::-webkit-details-marker {
		display: none;
	}

	.range-form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-s);
		margin-top: var(--space-s);
		text-align: left;
	}

	.range-form .button-secondary {
		min-height: 50px;
		padding: 0 18px;
	}

	.total {
		font-size: var(--text-event-title);
		line-height: 1.05;
		font-family: var(--font-display);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		font-variant-numeric: tabular-nums;
	}

	.total-label {
		margin-top: var(--space-xs);
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.facts {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: var(--space-m);
		padding-top: var(--space-s);
		border-top: var(--hairline) solid var(--colour-separator);
	}

	.fact {
		font-size: var(--text-small);
		font-variant-numeric: tabular-nums;
	}

	.fact-figure {
		font-weight: var(--weight-strong);
	}

	/* Spending more is worth noticing, not alarming: the arrow carries it, words say it. */
	.change {
		display: inline-grid;
		place-items: center;
		width: 20px;
		height: 20px;
		margin-right: 4px;
		border-radius: 50%;
		background: var(--colour-fill);
		font-size: 0.75rem;
		font-weight: var(--weight-strong);
		vertical-align: 1px;
	}

	.change.up {
		background: color-mix(in oklab, var(--colour-danger) 22%, transparent);
	}

	.change.down {
		background: color-mix(in oklab, var(--colour-veg) 26%, transparent);
	}

	/* Who paid: one bar split in each person's colour, a 2px gap between. */
	.split {
		display: flex;
		gap: 2px;
		height: 12px;
		overflow: hidden;
		border-radius: 6px;
	}

	/* A hairline edge, so a pale colour (Silver) still shows on a light background. */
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

	.split-key {
		margin: var(--space-s) 0 0;
		padding: 0;
		list-style: none;
	}

	.split-key li {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 40px;
		font-size: var(--text-small);
	}

	.split-dot {
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}

	.split-name {
		flex: 1;
	}

	.split-share {
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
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

	.spaced {
		margin-top: var(--space-l);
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

	.drill {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.drill a {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		border-bottom: var(--hairline) solid var(--colour-separator);
		color: inherit;
		text-decoration: none;
	}

	.drill-date {
		width: 48px;
		flex: none;
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
	}

	.drill-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.drill-meta {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.drill-amount {
		font-variant-numeric: tabular-nums;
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

	.range-row .field-input,
	.range-form .field-input {
		min-width: 0;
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
</style>
