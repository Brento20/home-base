<script lang="ts">
	/**
	 * A Daruma, the Japanese good-luck doll a goal lives in. They come with blank eyes: you paint
	 * one when you set your heart on something (the doll's left, on our right) and the other when
	 * you get there. They're round and weighted at the bottom, so they always get back up.
	 *
	 * It's where a goal's joy lives, so the page around it can stay plain. It rocks when `rocks`
	 * goes up and jumps when the week comes good (`whole`); a brush paints an eye that opens while
	 * it's on screen, and the second one throws gold; tipped over seven times, it gets up an eighth
	 * with a flourish. All of it is still under Reduce Motion. Decorative: say it in words too.
	 */
	import { onMount, untrack } from 'svelte';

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

	const id = $props.id();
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
			`translate(${x + dx}px, ${49.5 + dy}px) rotate(${lean}deg)`;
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
		if (now.eyes > was.eyes) paint(now.eyes === 2 ? 45 : 75);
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
		<defs>
			<radialGradient id="{id}-body" cx="0.36" cy="0.24" r="0.85">
				<stop offset="0" stop-color="var(--daruma-light)" />
				<stop offset="0.45" stop-color="var(--daruma-body)" />
				<stop offset="1" stop-color="var(--daruma-shade)" />
			</radialGradient>
		</defs>
		<ellipse bind:this={ground} class="ground" cx="60" cy="113" rx="36" ry="4" />
		<g bind:this={ball} class="ball">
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
