<script lang="ts">
	/** Everywhere there is to have a picnic, and a stamp for each one you've been to. */
	import type { Kept } from './phone.js';
	import { PLACE_IDS, PLACES, type PlaceId } from './places.js';
	import Stamp from './Stamp.svelte';

	let { stamps }: { stamps: Kept['stamps'] } = $props();

	const got = $derived(PLACE_IDS.filter((place) => place in stamps).length);
	const places: PlaceId[] = [...PLACE_IDS, 'eve'];
	const under = (place: PlaceId) =>
		PLACES[place].once && !(place in stamps) ? 'One night only' : PLACES[place].name;
</script>

<p class="count">
	{got === PLACE_IDS.length
		? 'All twelve. Well travelled.'
		: `${got} of ${PLACE_IDS.length}. Play somewhere once to get its stamp. It’s worth your best score there.`}
</p>
<ul class="album">
	{#each places as place (place)}
		<li>
			<span class="picture" class:got={place in stamps}><Stamp {place} best={stamps[place]} /></span
			>
			<span class="name" class:missing={!(place in stamps)} aria-hidden="true">{under(place)}</span>
		</li>
	{/each}
</ul>

<style>
	.count {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.album {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 18px 10px;
		margin: 18px 0 8px;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: 7px;
		text-align: center;
	}

	.picture {
		width: 100%;
		max-width: 104px;
	}

	.got {
		filter: drop-shadow(0 2px 3px rgb(42 24 14 / 0.35));
	}

	/* Stuck in by hand. */
	li:nth-child(3n + 1) .picture {
		rotate: -1.5deg;
	}
	li:nth-child(3n) .picture {
		rotate: 1.8deg;
	}

	.name {
		font-size: var(--text-caption, 13px);
		line-height: 1.25;
	}

	.missing {
		color: var(--colour-text-muted);
	}
</style>
