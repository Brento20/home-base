<script lang="ts">
	/**
	 * A Bin Chicken challenge as a little paper postcard, a match for Letterbox's and Baoyu's: where
	 * the picnic was, what they got away with, the best trip's food stuck on, the line that came
	 * with it and who from. The stamp is the place's own. The paper itself is paper.css.
	 */
	import '#lib/styles/paper.css';
	import { foodOf, haulWords, type FoodId } from './food.js';
	import type { Tally } from './picnic.js';
	import { PLACES, type PlaceId } from './places.js';

	interface Props {
		date: string;
		place: PlaceId;
		dollars: number;
		best: Tally['best'];
		line?: string;
		from?: string;
	}
	let { date, place, dollars, best, line = '', from = '' }: Props = $props();

	const day = $derived(
		new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
			new Date(`${date}T12:00:00Z`)
		)
	);
	/** The dearest few of the trip, one of each. */
	const stuck = $derived(
		[...new Set<FoodId>(best?.kinds)]
			.sort((a, b) => foodOf(b).dollars - foodOf(a).dollars)
			.slice(0, 5)
	);
</script>

<div
	class="paper-card"
	role="img"
	aria-label="Bin Chicken, {day}: ${dollars} from a picnic {PLACES[place].at}{line
		? `: ${line}`
		: ''}"
>
	<div class="top">
		<div>
			<p class="paper-label">Bin Chicken · {day}</p>
			<p class="paper-score">${dollars}</p>
			<p class="place">{PLACES[place].name}</p>
		</div>
		<span class="paper-stamp" aria-hidden="true">
			<span class="paper-perforated">
				<img src="/binchicken/stamps/{place}.webp" alt="" width="369" height="459" />
			</span>
		</span>
	</div>
	{#if best}
		<div class="haul">
			<span class="food" aria-hidden="true">
				{#each stuck as kind, i (kind)}
					<img
						src="/binchicken/food/{kind}.webp"
						alt=""
						width="48"
						height="38"
						style:rotate="{[-6, 4, -3, 7, -5][i]}deg"
					/>
				{/each}
			</span>
			<p class="small">Best trip: {haulWords(best.kinds)}, ${best.dollars}</p>
		</div>
	{/if}
	{#if line || from}
		<p class="line">
			{#if line}“{line}”{/if}
			{#if from}<span class="from">{from}</span>{/if}
		</p>
	{/if}
</div>

<style>
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
	}

	.place {
		margin: 6px 0 0;
		font-size: 14px;
		font-weight: var(--weight-medium);
		color: #8a4b1f;
	}

	.paper-perforated img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.haul {
		margin-top: 8px;
	}

	.food {
		display: flex;
		margin-left: -4px;
	}

	.food img {
		flex: none;
		display: block;
	}

	.food img + img {
		margin-left: -3px;
	}

	.small {
		margin: 2px 0 0;
		font-size: 12px;
		line-height: 1.35;
		color: rgb(42 33 24 / 0.72);
	}

	.line {
		margin: 12px 0 0;
		font-size: 15px;
		font-weight: var(--weight-medium);
		line-height: 1.35;
		overflow-wrap: anywhere;
	}

	.from {
		display: block;
		margin-top: 4px;
		font-size: 13px;
		font-weight: var(--weight-regular);
		color: rgb(42 33 24 / 0.72);
	}
</style>
