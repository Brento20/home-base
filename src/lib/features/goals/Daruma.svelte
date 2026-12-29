<script lang="ts">
	/**
	 * A Daruma, the Japanese good-luck doll a goal lives in. They come with blank eyes: you paint
	 * one when you set your heart on something (the doll's left, on our right) and the other when
	 * you get there. They're round and weighted at the bottom, so they always get back up.
	 *
	 * It rocks and rights itself when `rocks` goes up, and when tapped if it's `tippable`; an eye
	 * that opens while it's on screen is painted on. Decorative: say what the eyes mean in words.
	 */
	import { untrack } from 'svelte';

	interface Props {
		eyes: 0 | 1 | 2;
		/** Width in px; it's about as tall. */
		size?: number;
		tippable?: boolean;
		rocks?: number;
	}

	let { eyes, size = 96, tippable = false, rocks = 0 }: Props = $props();

	const id = $props.id();
	let doll = $state<SVGGElement>();

	function rock(far = 1) {
		if (!doll || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const lean = [0, 24, -17, 11, -7, 3, 0].map((degrees) => ({
			transform: `rotate(${degrees * far}deg)`
		}));
		doll.animate(lean, { duration: 1500 * Math.sqrt(far), easing: 'ease-in-out' });
	}

	let last = untrack(() => rocks);
	$effect(() => {
		if (rocks > last) rock(0.5);
		last = rocks;
	});
</script>

{#snippet drawing()}
	<svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
		<defs>
			<radialGradient id="{id}-body" cx="0.36" cy="0.24" r="0.85">
				<stop offset="0" stop-color="var(--daruma-light)" />
				<stop offset="0.45" stop-color="var(--daruma-body)" />
				<stop offset="1" stop-color="var(--daruma-shade)" />
			</radialGradient>
		</defs>
		<ellipse class="ground" cx="60" cy="113" rx="36" ry="4" />
		<g bind:this={doll} class="doll">
			<path
				d="M60 6C88 6 108 30 110 62C112 94 92 113 60 113C28 113 8 94 10 62C12 30 32 6 60 6Z"
				fill="url(#{id}-body)"
			/>
			<!-- The robe's folds, in gold. -->
			<g class="gold">
				<path d="M20 76C22 94 34 105 50 107" />
				<path d="M30 80C32 91 39 98 48 99C54 99 55 92 50 91" />
				<path d="M100 76C98 94 86 105 70 107" />
				<path d="M90 80C88 91 81 98 72 99C66 99 65 92 70 91" />
				<path d="M60 88V106" />
			</g>
			<!-- The face, looking out of the hood. -->
			<path
				class="face"
				d="M60 26C68 20 92 22 96 44C98 60 88 78 60 78C32 78 22 60 24 44C28 22 52 20 60 26Z"
			/>
			<!-- Brows like cranes, whiskers like a turtle: both for a long life. -->
			<g class="hair">
				<path d="M54 35C46 26 34 27 29 38C36 33 45 34 52 40Z" />
				<path d="M66 35C74 26 86 27 91 38C84 33 75 34 68 40Z" />
				<path d="M56 65C48 62 36 64 31 56C32 70 46 74 56 69Z" />
				<path d="M64 65C72 62 84 64 89 56C88 70 74 74 64 69Z" />
			</g>
			<path class="line" d="M57 56C57 60 63 60 63 56" />
			<path class="mouth" d="M55 71.5C58 73.5 62 73.5 65 71.5" />
			<circle class="eye" cx="44" cy="49" r="9" />
			<circle class="eye" cx="76" cy="49" r="9" />
			<circle class="pupil" class:open={eyes === 2} cx="45" cy="49.5" r="5" />
			<circle class="pupil" class:open={eyes >= 1} cx="75" cy="49.5" r="5" />
		</g>
	</svg>
{/snippet}

{#if tippable}
	<button type="button" class="tip" aria-label="Tip the Daruma over" onclick={() => rock()}>
		{@render drawing()}
	</button>
{:else}
	<span class="still" aria-hidden="true">{@render drawing()}</span>
{/if}

<style>
	.tip,
	.still {
		display: inline-grid;
		flex: none;
		padding: 0;
		border: 0;
		background: none;
		line-height: 0;
		-webkit-tap-highlight-color: transparent;
	}

	svg {
		overflow: visible;
	}

	.doll {
		transform-origin: 60px 108px;
	}

	.ground {
		fill: var(--shadow-colour);
		opacity: 0.55;
	}

	.gold {
		fill: none;
		stroke: var(--daruma-gold);
		stroke-width: 2.6;
		stroke-linecap: round;
	}

	.face {
		fill: var(--daruma-face);
	}

	.hair,
	.pupil {
		fill: var(--daruma-ink);
	}

	.eye {
		fill: var(--daruma-eye);
		stroke: var(--daruma-ink);
		stroke-width: 1.8;
	}

	.line,
	.mouth {
		fill: none;
		stroke: var(--daruma-ink);
		stroke-width: 1.8;
		stroke-linecap: round;
	}

	.mouth {
		stroke: var(--daruma-body);
		stroke-width: 2.4;
	}

	/* Blank until it's painted: the brush lands and the ink spreads. */
	.pupil {
		transform-box: fill-box;
		transform-origin: center;
		transform: scale(0);
		transition: transform 700ms var(--spring-soft);
	}

	.pupil.open {
		transform: scale(1);
	}

	@media (prefers-reduced-motion: reduce) {
		.pupil {
			transition: none;
		}
	}
</style>
