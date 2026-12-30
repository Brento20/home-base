<script lang="ts">
	/**
	 * A Daruma, the Japanese good-luck doll a goal lives in. They come with blank eyes: you paint
	 * one when you set your heart on something (the doll's left, on our right) and the other when
	 * you get there. They're round and weighted at the bottom, so they always get back up.
	 *
	 * The doll itself is a picture (tools/make-daruma.mjs paints it, eyes blank); the pupils, the
	 * brush, the shadow and the gold are drawn here, in the same 120 by 120 box.
	 *
	 * It's where a goal's joy lives, so the page around it can stay plain. It rocks when `rocks`
	 * goes up and jumps when the week comes good (`whole`); a brush paints an eye that opens while
	 * it's on screen, and the second one throws gold; tipped over seven times, it gets up an eighth
	 * with a flourish. All of it is still under Reduce Motion. Decorative: say it in words too.
	 */
	import { onMount, untrack } from 'svelte';
	import large from './daruma/large.webp';
	import medium from './daruma/medium.webp';
	import small from './daruma/small.webp';

	interface Props {
		eyes: 0 | 1 | 2;
		/** Width in px; it's about as tall. */
		size?: number;
		tippable?: boolean;
		rocks?: number;
		/** The week's done: a jump instead of a rock when it turns true. */
		whole?: boolean;
		/** Rolls in and rights itself when it first shows. */
		arrives?: boolean;
		/** Tipped seven times, up eight. */
		onup?: () => void;
	}

	let {
		eyes,
		size = 96,
		tippable = false,
		rocks = 0,
		whole = false,
		arrives = false,
		onup
	}: Props = $props();

	const picture = $derived(size < 56 ? small : size <= 100 ? medium : large);
	let doll = $state<SVGGElement>();
	let ball = $state<SVGGElement>();
	let brush = $state<SVGGElement>();
	let ground = $state<SVGEllipseElement>();
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	function rock(far = 1) {
		if (!doll || still()) return;
		const lean = [0, 24, -17, 11, -7, 3, 0].map((degrees) => ({
			transform: `rotate(${degrees * far}deg)`
		}));
		doll.animate(lean, { duration: 1500 * Math.sqrt(far), easing: 'ease-in-out' });
	}

	/** Crouch, up, a soft landing, and a wobble to settle. */
	function jump() {
		if (!doll || still()) return;
		const pose = (y: number, x: number, tall: number, lean = 0) =>
			`translateY(${y}px) rotate(${lean}deg) scale(${x}, ${tall})`;
		doll.animate(
			[
				{ transform: pose(0, 1, 1), offset: 0 },
				{ transform: pose(0, 1.08, 0.88), offset: 0.14 },
				{ transform: pose(-24, 0.96, 1.05, -5), offset: 0.38 },
				{ transform: pose(0, 1.07, 0.91), offset: 0.6 },
				{ transform: pose(0, 1, 1, 6), offset: 0.74 },
				{ transform: pose(0, 1, 1, -3), offset: 0.88 },
				{ transform: pose(0, 1, 1), offset: 1 }
			],
			{ duration: 1100, easing: 'ease-in-out' }
		);
	}

	/** A brush comes in from the right, dabs, and lifts away. The ink spreads under it (CSS). */
	function paint(x: number) {
		if (!brush || still()) return;
		const spot = (dx: number, dy: number, lean = 0) =>
			`translate(${x + dx}px, ${46.5 + dy}px) rotate(${lean}deg)`;
		brush.animate(
			[
				{ transform: spot(34, -30, 14), opacity: 0, offset: 0 },
				{ transform: spot(8, -9, 4), opacity: 1, offset: 0.26 },
				{ transform: spot(0, 0), opacity: 1, offset: 0.36 },
				{ transform: spot(2, 1.5, -5), opacity: 1, offset: 0.48 },
				{ transform: spot(-1.5, 1, 4), opacity: 1, offset: 0.6 },
				{ transform: spot(1, -1), opacity: 1, offset: 0.7 },
				{ transform: spot(30, -34, 12), opacity: 0, offset: 1 }
			],
			{ duration: PAINTING, easing: 'ease-in-out' }
		);
	}
	const PAINTING = 1500;

	/** Flecks of gold and red, thrown up and drifting down. The same ones each time. */
	const FLECKS = Array.from({ length: 18 }, (_, index) => {
		const side = (index / 17) * 2 - 1;
		return {
			x: side * 92 + (index % 3) * 6,
			up: -46 - ((index * 29) % 44),
			down: 34 + ((index * 17) % 30),
			turn: (index % 2 ? 1 : -1) * (200 + ((index * 53) % 260)),
			wait: (index * 37) % 160,
			colour: ['gold', 'light', 'gold', 'face'][index % 4]
		};
	});
	let thrown = $state(0);
	function flourish() {
		if (still()) return;
		jump();
		thrown += 1;
	}

	let tips = 0;
	function tip() {
		tips += 1;
		if (tips % 8) return rock();
		flourish();
		onup?.();
	}

	onMount(() => {
		if (!arrives || !ball || still()) return;
		const roll = { duration: 850, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' };
		ball.animate(
			[{ transform: 'translateX(-190px) rotate(-360deg)' }, { transform: 'none' }],
			roll
		);
		ground?.animate([{ transform: 'translateX(-190px)' }, { transform: 'none' }], roll);
		const settle = setTimeout(() => rock(0.6), 700);
		return () => clearTimeout(settle);
	});

	let was = untrack(() => ({ rocks, whole, eyes }));
	let cheer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const now = { rocks, whole, eyes };
		if (now.whole && !was.whole) jump();
		else if (now.rocks > was.rocks) rock(0.5);
		if (now.eyes > was.eyes) paint(now.eyes === 2 ? 45.5 : 74.5);
		if (now.eyes !== was.eyes) {
			clearTimeout(cheer);
			if (now.eyes === 2) cheer = setTimeout(flourish, PAINTING - 250);
			// Set going: a hop, with the gold kept for getting there.
			else if (now.eyes === 1 && was.eyes === 0) cheer = setTimeout(jump, PAINTING - 250);
		}
		was = now;
	});
	$effect(() => () => clearTimeout(cheer));
</script>

{#snippet drawing()}
	<svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
		<ellipse bind:this={ground} class="ground" cx="60" cy="111.5" rx="33" ry="4" />
		<g bind:this={ball} class="ball">
			<g bind:this={doll} class="doll">
				<image href={picture} width="120" height="120" />
				<circle class="pupil" class:open={eyes === 2} cx="45.5" cy="46.5" r="4.9" />
				<circle class="pupil" class:open={eyes >= 1} cx="74.5" cy="46.5" r="4.9" />
			</g>
		</g>
		<!-- The brush, its tip at 0,0. Only there while it paints. -->
		<g bind:this={brush} class="brush">
			<g transform="rotate(40)">
				<path class="hair" d="M0 1C-4 -4 -4 -10 -2.6 -14H2.6C4 -10 4 -4 0 1Z" />
				<rect class="ferrule" x="-3" y="-18" width="6" height="4.5" rx="1" />
				<path class="handle" d="M-2.6 -18L-1.6 -58Q0 -61 1.6 -58L2.6 -18Z" />
			</g>
		</g>
		{#key thrown}
			{#if thrown}
				{#each FLECKS as fleck, index (index)}
					<rect
						class="fleck"
						x="57"
						y="50"
						width="6"
						height={index % 3 ? 6 : 10}
						rx="1.5"
						style:fill="var(--daruma-{fleck.colour})"
						style:--x="{fleck.x}px"
						style:--up="{fleck.up}px"
						style:--down="{fleck.down}px"
						style:--turn="{fleck.turn}deg"
						style:animation-delay="{fleck.wait}ms"
					/>
				{/each}
			{/if}
		{/key}
	</svg>
{/snippet}

{#if tippable}
	<button type="button" class="tip" aria-label="Tip the Daruma over" onclick={tip}>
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

	.ball {
		transform-origin: 60px 60px;
	}

	.brush,
	.fleck {
		opacity: 0;
		pointer-events: none;
	}

	.ferrule {
		fill: var(--daruma-gold);
	}

	.handle {
		fill: var(--daruma-shade);
	}

	.fleck {
		transform-box: fill-box;
		transform-origin: center;
		animation: flutter 1700ms both;
	}

	@keyframes flutter {
		0% {
			opacity: 0;
			transform: translate(0, 0) scale(0.4);
			animation-timing-function: cubic-bezier(0.15, 0.7, 0.4, 1);
		}
		8% {
			opacity: 1;
		}
		38% {
			opacity: 1;
			transform: translate(calc(var(--x) * 0.75), var(--up)) rotate(calc(var(--turn) * 0.5));
			animation-timing-function: ease-in;
		}
		75% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translate(var(--x), var(--down)) rotate(var(--turn));
		}
	}

	.ground {
		fill: var(--shadow-colour);
		opacity: 0.55;
	}

	.hair,
	.pupil {
		fill: var(--daruma-ink);
	}

	/* Blank until it's painted: the brush lands and the ink spreads. */
	.pupil {
		transform-box: fill-box;
		transform-origin: center;
		transform: scale(0);
		transition: transform var(--duration-quick) var(--ease-out);
	}

	/* Waits for the brush to land. */
	.pupil.open {
		transform: scale(1);
		transition: transform 700ms var(--spring-soft) 540ms;
	}

	@media (prefers-reduced-motion: reduce) {
		.pupil,
		.pupil.open {
			transition: none;
		}

		.fleck {
			display: none;
		}
	}
</style>
