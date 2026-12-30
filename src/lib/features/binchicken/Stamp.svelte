<script lang="ts">
	/**
	 * A place's stamp, worth your best score there, laid out like a real Australia Post one: an even
	 * white border, close little holes, the name top right and what it's worth bottom right. It fills
	 * whatever width it's given, and everything on it scales with it. Paper in light and dark.
	 */
	import { PLACES, type PlaceId } from './places.js';
	import { STAMP_HEIGHT, STAMP_WIDTH, stampEdge } from './stamp-edge.js';

	interface Props {
		place: PlaceId;
		best: number;
		/** Too small for its name to be read, and the name's beside it. */
		small?: boolean;
	}
	let { place, best, small = false }: Props = $props();

	const EDGE = stampEdge();
	/** Its shadow, in steps: a filter would be redrawn on every frame of a page turning. */
	const SHADOW = [
		[2.3, 0.05],
		[1.8, 0.06],
		[1.35, 0.07],
		[0.95, 0.08],
		[0.55, 0.1]
	];
</script>

<span class="stamp" class:night={place === 'eve'} aria-hidden="true">
	<svg viewBox="0 0 {STAMP_WIDTH} {STAMP_HEIGHT}">
		{#each SHADOW as [drop, opacity] (drop)}
			<path class="shadow" d={EDGE} {opacity} transform="translate({-drop / 7} {drop})" />
		{/each}
		<path class="paper" d={EDGE} />
	</svg>
	<img src="/binchicken/stamps/{place}.webp" alt="" width="369" height="459" decoding="async" />
	{#if !small}<span class="name">{PLACES[place].name}</span>{/if}
	<b>${best}</b>
</span>
<span class="visually-hidden">{PLACES[place].name}, best score ${best}</span>

<style>
	/* 1cqw is a hundredth of the stamp's width, so the words are part of the picture. */
	.stamp {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 92 / 112;
		container-type: inline-size;
		--ink: #2a2118;
		--cut: #fffaf0;
	}

	.night {
		--ink: #fffcf4;
		--cut: #1d2350;
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.shadow {
		fill: #2a180e;
	}

	.paper {
		fill: #fffcf4;
	}

	img {
		position: absolute;
		left: 8.04cqw;
		top: 8.04cqw;
		width: 83.92cqw;
		height: 105.66cqw;
		object-fit: cover;
	}

	.name,
	b {
		position: absolute;
		right: 12cqw;
		color: var(--ink);
		font-family: var(--font-display);
		font-weight: 740;
		line-height: 1.12;
		white-space: nowrap;
		/* A thin cut edge round the letters, like everything else in the game. */
		-webkit-text-stroke: 2.1cqw var(--cut);
		paint-order: stroke fill;
	}

	.name {
		top: 11.5cqw;
		font-size: 9.1cqw;
		letter-spacing: -0.01em;
	}

	b {
		bottom: 11.4cqw;
		font-size: 17.4cqw;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}
</style>
