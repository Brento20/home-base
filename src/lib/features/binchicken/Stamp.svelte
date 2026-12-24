<script lang="ts">
	/** A place's stamp, worth your best score there. Dashed and empty until you've been. */
	import { PLACES, type PlaceId } from './places.js';
	import '#lib/styles/paper.css';

	interface Props {
		place: PlaceId;
		best?: number;
	}
	let { place, best }: Props = $props();
</script>

{#if best === undefined}
	<span class="gap" aria-hidden="true"></span>
{:else}
	<span class="stamp paper-perforated" aria-hidden="true">
		<img src="/binchicken/stamps/{place}.webp" alt="" width="246" height="306" decoding="async" />
		<b>${best}</b>
	</span>
{/if}
<span class="visually-hidden">
	{PLACES[place].name}, {best === undefined ? 'no stamp yet' : `best score $${best}`}
</span>

<style>
	.stamp,
	.gap {
		position: relative;
		width: 100%;
		height: auto;
		aspect-ratio: 92 / 112;
	}

	.stamp {
		padding: 5px;
	}

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	b {
		position: absolute;
		left: 9px;
		top: 8px;
		padding: 2px 5px;
		border-radius: 4px;
		background: #fffcf4;
		color: #2a2118;
		font-family: var(--font-display);
		font-size: 13px;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}

	.gap {
		display: block;
		box-sizing: border-box;
		border: 1.5px dashed var(--colour-text-muted);
		border-radius: 4px;
		background: var(--colour-fill);
		opacity: 0.55;
	}
</style>
