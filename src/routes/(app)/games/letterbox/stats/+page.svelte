<script lang="ts">
	/**
	 * Your Letterbox numbers (Home › Games): how many played and solved, days in a row and the
	 * longest run, this week at a glance, and how many tries it usually takes, today's in colour.
	 */
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import '#lib/features/letterbox/letterbox.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const most = $derived(data.ready ? Math.max(1, ...data.tries) : 1);
</script>

<svelte:head>
	<title>Letterbox stats · home base</title>
</svelte:head>

<PageHeader title="Letterbox">
	{#snippet lead()}
		<a class="button-quiet" href="/home"><Icon name="back" size={18} /> Home</a>
	{/snippet}
</PageHeader>

{#if !data.ready}
	<p class="muted">Letterbox isn’t set up here yet.</p>
{:else}
	<div class="stats">
		<dl class="numbers">
			<div>
				<dt>Played</dt>
				<dd>{data.played}</dd>
			</div>
			<div>
				<dt>Solved</dt>
				<dd>{data.solvedPercent}%</dd>
			</div>
			<div>
				<dt>Days in a row</dt>
				<dd>{data.current}</dd>
			</div>
			<div>
				<dt>Longest run</dt>
				<dd>{data.longest}</dd>
			</div>
		</dl>

		<section aria-labelledby="week-title">
			<h2 id="week-title" class="group-title">This week</h2>
			<ol class="week">
				{#each data.week as day (day.day)}
					<li>
						<span
							class="day-score"
							class:today={day.today}
							class:none={!day.score}
							aria-label="{day.weekday}: {day.score
								? day.score === 'X'
									? 'not solved'
									: `${day.score} tries`
								: 'not played'}">{day.score ?? '·'}</span
						>
						<span class="weekday" aria-hidden="true">{day.weekday}</span>
					</li>
				{/each}
			</ol>
		</section>

		<section aria-labelledby="tries-title">
			<h2 id="tries-title" class="group-title">How many tries</h2>
			<ol class="tries">
				{#each data.tries as count, index (index)}
					<li>
						<span class="try">{index + 1}</span>
						<span
							class="bar"
							class:now={data.todayTries === index + 1}
							class:zero={count === 0}
							style:--share={count / most}><span class="count">{count}</span></span
						>
					</li>
				{/each}
			</ol>
		</section>

		<a class="button-secondary play" href="/games/letterbox">
			<Icon name="mailbox" size={18} /> Today’s word
		</a>
	</div>
{/if}

<style>
	.stats {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl, 32px);
	}

	.muted {
		color: var(--colour-text-muted);
	}

	.numbers {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		margin: 0;
		padding: 18px 6px;
		border-radius: 22px;
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.numbers div {
		display: flex;
		flex-direction: column-reverse;
		align-items: center;
		gap: 6px;
		text-align: center;
	}

	.numbers dd {
		margin: 0;
		font-family: var(--font-display);
		font-size: 28px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		font-variant-numeric: tabular-nums;
	}

	.numbers dt {
		font-size: var(--text-caption);
		line-height: 1.25;
		color: var(--colour-text-muted);
	}

	.week {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.week li {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		gap: 6px;
	}

	.day-score {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 10px;
		background: var(--colour-fill-strong);
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
	}

	.day-score.none {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--lb-edge);
		color: var(--colour-text-faint);
	}

	.day-score.today:not(.none) {
		background: var(--lb-right);
		color: var(--lb-right-ink);
	}

	.weekday {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.tries {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tries li {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.try {
		width: 14px;
		text-align: right;
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.bar {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		width: calc(34px + (100% - 64px) * var(--share));
		height: 26px;
		box-sizing: border-box;
		padding: 0 8px;
		border-radius: 6px;
		background: var(--colour-fill-strong);
		font-size: 13px;
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
	}

	.bar.now {
		background: var(--lb-right);
		color: var(--lb-right-ink);
	}

	/* None yet: a sliver, with the 0 beside it. */
	.bar.zero {
		width: 4px;
		padding: 0;
		overflow: visible;
	}

	.bar.zero .count {
		transform: translateX(14px);
		color: var(--colour-text-muted);
	}

	.play {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}
</style>
