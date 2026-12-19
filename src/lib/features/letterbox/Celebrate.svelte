<script lang="ts">
	/**
	 * The win: a burst of little tiles in the game's colours from behind the board, flung out and
	 * falling away over about a second, then gone. Transform and opacity only, so it stays smooth.
	 * Not shown with Reduce Motion (the bounce and the headline still say it).
	 */
	import { onMount } from 'svelte';

	let pieces = $state<
		{ x: number; y: number; spin: number; delay: number; size: number; colour: string }[]
	>([]);

	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const colours = ['var(--lb-right)', 'var(--lb-near)', 'var(--colour-accent)', '#ffffff'];
		pieces = Array.from({ length: 34 }, (_, index) => {
			const angle = (index / 34) * Math.PI * 2 + Math.random() * 0.4;
			const reach = 110 + Math.random() * 120;
			return {
				x: Math.cos(angle) * reach,
				y: Math.sin(angle) * reach * 0.8 - 60,
				spin: (Math.random() - 0.5) * 540,
				delay: Math.random() * 120,
				size: 7 + Math.random() * 7,
				colour: colours[index % colours.length]
			};
		});
		const done = setTimeout(() => (pieces = []), 1700);
		return () => clearTimeout(done);
	});
</script>

<div class="burst" aria-hidden="true">
	{#each pieces as piece, index (index)}
		<span
			class="piece"
			style:--x="{piece.x}px"
			style:--y="{piece.y}px"
			style:--spin="{piece.spin}deg"
			style:--size="{piece.size}px"
			style:--colour={piece.colour}
			style:animation-delay="{piece.delay}ms"
		></span>
	{/each}
</div>

<style>
	.burst {
		position: absolute;
		left: 50%;
		top: 45%;
		width: 0;
		height: 0;
		pointer-events: none;
		z-index: 5;
	}

	.piece {
		position: absolute;
		left: calc(var(--size) / -2);
		top: calc(var(--size) / -2);
		width: var(--size);
		height: var(--size);
		border-radius: 3px;
		background: var(--colour);
		opacity: 0;
		animation: fling 1400ms cubic-bezier(0.15, 0.7, 0.3, 1) both;
	}

	/* Out fast, then a slower fall as it fades. */
	@keyframes fling {
		0% {
			opacity: 1;
			transform: translate(0, 0) rotate(0deg) scale(0.4);
		}
		45% {
			opacity: 1;
			transform: translate(var(--x), var(--y)) rotate(calc(var(--spin) * 0.6)) scale(1);
		}
		100% {
			opacity: 0;
			transform: translate(calc(var(--x) * 1.1), calc(var(--y) + 140px)) rotate(var(--spin))
				scale(0.9);
		}
	}
</style>
