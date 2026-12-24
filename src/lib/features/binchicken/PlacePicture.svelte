<script lang="ts">
	/** A place's view, by day or by night to match the app. */
	import type { PlaceId } from './places.js';

	let { place }: { place: PlaceId } = $props();
</script>

<!-- The one that's hidden is never fetched (lazy, and not laid out). -->
{#each ['', '-night'] as hour (hour)}
	<img
		class={hour ? 'night' : 'day'}
		src="/binchicken/places/{place}{hour}.webp"
		alt=""
		width="936"
		height="636"
		loading="lazy"
		decoding="async"
	/>
{/each}

<style>
	img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 936 / 636;
		object-fit: cover;
		border-radius: var(--radius-field);
	}

	:global(:root[data-mode='light']) .night,
	:global(:root:not([data-mode='light'])) .day {
		display: none;
	}
</style>
