<script lang="ts">
	/**
	 * The year as a dot a week, by month: filled when it was done as often as planned, soft when
	 * it was done at all, hollow when it wasn't, dashed for a week off. No streaks to break.
	 * Counted by the month or year, it's a dot a time instead, so there's nothing hollow to look at.
	 */
	import { monthsOf, perOf, tally, weeksOf, type Goal } from './goal.js';
	import { monthName, yearLine } from './words.js';

	let { goal, today }: { goal: Goal; today: string } = $props();

	const weekly = $derived(perOf(goal) === 'week');
	const weeks = $derived(weekly ? weeksOf(goal, today) : []);
	const months = $derived.by(() => {
		const list: { name: string; dots: { key: string; state: string }[] }[] = [];
		if (!weekly)
			return monthsOf(goal, today).map(({ month, done }) => ({
				name: monthName(month).slice(0, 3),
				// One faint dot holds the place of a month with none, gone or to come.
				dots: Array.from({ length: done || 1 }, (_, at) => ({
					key: String(at),
					state: done ? 'good' : 'ahead'
				}))
			}));
		for (const week of weeks) {
			// The first week can start in the old year (or before the goal did).
			const name = monthName(week.monday < goal.startsOn ? goal.startsOn : week.monday).slice(0, 3);
			if (list.at(-1)?.name === name)
				list.at(-1)!.dots.push({ key: week.monday, state: week.state });
			else list.push({ name, dots: [{ key: week.monday, state: week.state }] });
		}
		return list;
	});
	const line = $derived(yearLine(goal, tally(weeks)));
</script>

<section aria-labelledby="year-heading">
	<h2 id="year-heading" class="section-label section-heading">{goal.year}</h2>
	<p class="line">{line}</p>
	<div class="months" aria-hidden="true">
		{#each months as month (month.name)}
			<div class="month">
				<span class="name">{month.name}</span>
				<span class="dots">
					{#each month.dots as dot (dot.key)}<span class="dot {dot.state}"></span>{/each}
				</span>
			</div>
		{/each}
	</div>
	{#if weekly}<p class="key" aria-hidden="true">
			<span><span class="dot good"></span> As planned</span>
			<span><span class="dot some"></span> Some</span>
			<span><span class="dot off"></span> Week off</span>
		</p>{/if}
</section>

<style>
	.line {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
	}

	.months {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
		gap: var(--space-m) var(--space-s);
	}

	.month {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.name,
	.key {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.dots {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}

	.dot {
		display: inline-block;
		flex: none;
		box-sizing: border-box;
		width: 12px;
		height: 12px;
		border: 1.5px solid var(--colour-text-faint);
		border-radius: 50%;
	}

	.dot.good {
		border-color: var(--colour-accent);
		background: var(--colour-accent);
	}

	.dot.some {
		border-color: var(--colour-accent);
		background: var(--colour-accent-soft);
	}

	.dot.now {
		border-color: var(--colour-accent);
	}

	.dot.off {
		border-style: dashed;
	}

	.dot.ahead,
	.dot.part {
		border-color: transparent;
		background: var(--colour-fill-strong);
	}

	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		margin: var(--space-m) 0 0;
	}

	.key > span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
</style>
