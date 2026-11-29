<script lang="ts">
	/**
	 * Work expenses for tax time: everything you've marked as work in a financial year, from every
	 * group, with the total to claim and a download of the lot (a spreadsheet and the receipts).
	 * Your marks are yours alone.
	 */
	import { categoryColour } from '#lib/features/expenses/categories.js';
	import { formatMoney } from '#lib/features/expenses/money.js';
	import { claimCents, financialYearLabel } from '#lib/features/expenses/work.js';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const label = $derived(financialYearLabel(data.year));
	const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
	const shortDate = (dateISO: string) =>
		new Date(`${dateISO}T00:00:00Z`).toLocaleDateString('en-AU', {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
</script>

<svelte:head>
	<title>Work expenses · home base</title>
</svelte:head>

<PageHeader title="Work expenses">
	{#snippet lead()}
		<a class="button-quiet" href="/money"><Icon name="back" size={18} /> Money</a>
	{/snippet}
</PageHeader>

<div class="period">
	<a
		class="step"
		href="/money/work?fy={data.year - 1}"
		aria-label="Financial year {financialYearLabel(data.year - 1)}"
		data-sveltekit-reset="false"><Icon name="back" size={20} /></a
	>
	<h2>{label}</h2>
	{#if data.year < data.thisYear}
		<a
			class="step"
			href="/money/work?fy={data.year + 1}"
			aria-label="Financial year {financialYearLabel(data.year + 1)}"
			data-sveltekit-reset="false"><Icon name="chevron" size={20} /></a
		>
	{:else}
		<span class="step" aria-hidden="true"></span>
	{/if}
</div>
<p class="year-note">1 July {data.year} to 30 June {data.year + 1}</p>

<GlassCard>
	<p class="total">{formatMoney(data.claimCents)}</p>
	<p class="total-label">
		to claim from {count(data.expenses.length, 'expense', 'expenses')}
	</p>
	{#if data.withoutReceipt > 0}
		<p class="missing">
			<Icon name="receipt" size={14} />
			{count(data.withoutReceipt, 'has', 'have')} no receipt
		</p>
	{/if}
	{#if data.expenses.length > 0}
		<a class="button-primary download" href="/money/work/export?fy={data.year}" download
			><Icon name="download" size={18} /> Download for tax</a
		>
		<p class="hint">A spreadsheet of these and every receipt, in one zip.</p>
	{/if}
</GlassCard>

{#if data.expenses.length === 0}
	<p class="empty">
		Nothing marked for work in {label}. Open something you paid for and tap
		<strong>Work</strong>: it’ll show up here, receipt and all.
	</p>
{:else}
	<ul class="rows">
		{#each data.expenses as expense (expense.id)}
			<li>
				<a href="/money/{expense.groupId}/expenses/{expense.id}">
					<span class="date">{shortDate(expense.spentOn)}</span>
					<span class="swatch" style:--swatch={categoryColour(expense.category)}></span>
					<span class="text">
						<span class="what"
							>{expense.description}{#if expense.receiptPath}<span
									class="tag"
									aria-label="Receipt kept"><Icon name="receipt" size={12} /></span
								>{/if}</span
						>
						<span class="meta"
							>{expense.groupName}{expense.workPercent < 100
								? ` · ${expense.workPercent}% of ${formatMoney(expense.amountCents)}`
								: ''}</span
						>
					</span>
					<span class="amount">{formatMoney(claimCents(expense))}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.period {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.period h2 {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.step {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		color: var(--colour-text-muted);
	}

	.year-note {
		margin: 2px 0 var(--space-l);
		text-align: center;
		font-size: var(--text-small);
		color: var(--colour-text-faint);
	}

	.total {
		font-family: var(--font-display);
		font-size: var(--text-event-title);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		font-variant-numeric: tabular-nums;
	}

	.total-label,
	.hint {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.missing {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 10px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.download {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		margin-top: var(--space-l);
	}

	.hint {
		margin-top: 8px;
		text-align: center;
	}

	.empty {
		max-width: 34ch;
		margin-top: var(--space-l);
		color: var(--colour-text-muted);
	}

	.rows {
		margin: var(--space-l) 0 0;
		padding: 0;
		list-style: none;
	}

	.rows a {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 60px;
		padding: 10px 0;
		border-bottom: var(--hairline) solid var(--colour-separator);
		color: inherit;
		text-decoration: none;
	}

	.date {
		flex: none;
		width: 50px;
		font-size: var(--text-small);
		color: var(--colour-text-faint);
	}

	.swatch {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--swatch);
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.what {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.tag {
		display: inline-flex;
		margin-left: 6px;
		color: var(--colour-text-faint);
		vertical-align: -1px;
	}

	.amount {
		font-variant-numeric: tabular-nums;
	}
</style>
