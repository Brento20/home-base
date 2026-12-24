<script lang="ts">
	/**
	 * Bin Chicken: thirty seconds as an ibis at somebody else's picnic. Three goes a day, the best
	 * one counts, then as many as you like for fun. The game is its own file (game/engine.ts,
	 * canvas and sound), loaded only here; this page has the words, the clock and the scores.
	 *
	 * The picnic follows from the date (picnic.ts), so the start card is right before the game's
	 * arrived. Goes and stamps are kept on this phone (phone.ts).
	 *
	 * A go starts counting when it starts: walking out halfway keeps whatever was in the bin.
	 * Putting the phone down only pauses it.
	 */
	import { onMount, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import type { PicnicGame } from '#lib/features/binchicken/game/engine.js';
	import {
		goesOn,
		keep,
		loadKept,
		readKept,
		withGo,
		type Tally
	} from '#lib/features/binchicken/phone.js';
	import { GO_SECONDS, GOES, picnicFor } from '#lib/features/binchicken/picnic.js';
	import { PLACES } from '#lib/features/binchicken/places.js';
	import Results from '#lib/features/binchicken/Results.svelte';
	import StampAlbum from '#lib/features/binchicken/StampAlbum.svelte';
	import StartCard from '#lib/features/binchicken/StartCard.svelte';
	import { puzzleDay } from '#lib/features/letterbox/game.js';
	import Icon from '#lib/ui/Icon.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** How long he stands there at the end before the results come up. */
	const A_MOMENT = 650;

	let canvas = $state<HTMLCanvasElement>();
	let card = $state<HTMLElement>();
	let game = $state.raw<PicnicGame | null>(null);
	let problem = $state(false);

	let screen = $state<'start' | 'playing' | 'paused' | 'results'>('start');
	let today = $state(puzzleDay());
	const picnic = $derived(picnicFor(today));
	let kept = $state.raw(readKept(null));
	const goes = $derived(goesOn(kept, today));

	let left = $state(GO_SECONDS);
	let dollars = $state(0);
	/** The go just had, for the results. */
	let last = $state.raw<{ go: Tally; forFun: boolean; newStamp: boolean } | null>(null);
	let forFun = false;
	let albumOpen = $state(false);

	/** Writes a go down, unless it was just for fun. */
	function count(go: Tally) {
		const newStamp = !forFun && !(picnic.place in kept.stamps);
		if (!forFun) {
			kept = withGo(kept, picnic, go);
			keep(data.me.id, kept);
		}
		last = { go, forFun, newStamp };
	}

	let ending: ReturnType<typeof setTimeout> | undefined;
	const events = {
		score(seconds: number, inTheBin: number) {
			left = seconds;
			dollars = inTheBin;
		},
		finished(go: Tally) {
			count(go);
			ending = setTimeout(() => (screen = 'results'), A_MOMENT);
		}
	};

	function play() {
		if (!game) return;
		if (newDay()) return;
		forFun = goes.length >= GOES;
		screen = 'playing';
		game.start();
	}
	function carryOn() {
		screen = 'playing';
		game?.carryOn();
	}

	/** After 2am there's a new picnic: back to the start card for it. */
	function newDay() {
		const now = puzzleDay();
		if (now === today || screen === 'playing' || screen === 'paused') return false;
		today = now;
		screen = 'start';
		game?.show(picnic);
		return true;
	}

	function toggleSound() {
		kept = { ...kept, sound: !kept.sound };
		keep(data.me.id, kept);
		game?.sound(kept.sound);
	}

	// He stands on top of the start card, however tall today's is.
	const standOnCard = () => {
		if (!game || !card || !canvas) return;
		game.standOn(card.getBoundingClientRect().top - canvas.getBoundingClientRect().top);
	};

	onMount(() => {
		document.documentElement.dataset.game = 'bin-chicken';
		kept = loadKept(data.me.id);
		let closed = false;
		const sizes = new ResizeObserver(standOnCard);
		(async () => {
			const { load } = await import('virtual:bin-chicken');
			const { createPicnic } = await load();
			if (closed || !canvas) return;
			const made = createPicnic(canvas, events);
			made.sound(kept.sound);
			made.show(picnic);
			game = made;
			if (import.meta.env.DEV) Object.assign(window, { picnicGame: made });
			await tick();
			if (card) sizes.observe(card);
			sizes.observe(canvas);
			standOnCard();
		})().catch((failure) => {
			if (closed) return;
			console.error('[bin chicken]', failure);
			problem = true;
		});
		const visibility = () => {
			if (document.visibilityState === 'visible') newDay();
			else if (game?.pause()) screen = 'paused';
		};
		document.addEventListener('visibilitychange', visibility);
		return () => {
			closed = true;
			clearTimeout(ending);
			if (game && (screen === 'paused' || (screen === 'playing' && game.go.left > 0)))
				count(game.soFar());
			sizes.disconnect();
			document.removeEventListener('visibilitychange', visibility);
			game?.destroy();
			delete document.documentElement.dataset.game;
		};
	});
</script>

<svelte:head>
	<title>Bin Chicken · home base</title>
</svelte:head>

<div class="page">
	<nav class="bar" aria-label="Bin Chicken">
		<a class="button-quiet back" href="/"><Icon name="back" size={18} /> Today</a>
		<h1 class="name"><Icon name="ibis" size={22} />Bin Chicken</h1>
		<button
			type="button"
			class="round"
			aria-label="Sound"
			aria-pressed={kept.sound}
			onclick={toggleSound}><Icon name={kept.sound ? 'sound' : 'muted'} size={21} /></button
		>
	</nav>

	<!-- The picnic: a shadow box, set into the page. It keeps its place behind the results. -->
	<div class="box" class:away={screen === 'results'} inert={screen === 'results'}>
		<canvas
			bind:this={canvas}
			class:ready={game}
			aria-label="A picnic {PLACES[picnic.place]
				.at}. Drag anywhere, or use the arrow keys, to walk your ibis."
		></canvas>
		<div class="grain" aria-hidden="true"></div>

		{#if screen === 'playing' || screen === 'paused'}
			<div class="chips">
				<p class="chip" class:low={left <= 5} role="timer" aria-label="{left} seconds left">
					<Icon name="stopwatch" size={18} />{left}
				</p>
				<p class="chip" aria-label="${dollars} in the bin">
					<Icon name="bin" size={18} />${dollars}
				</p>
			</div>
		{/if}

		{#if screen === 'start'}
			<section class="card" bind:this={card} aria-label="Today’s picnic">
				{#if problem}
					<p class="problem" role="alert">The picnic didn’t load. Check you’re online.</p>
					<button type="button" class="button-secondary" onclick={() => location.reload()}
						>Try again</button
					>
				{:else}
					<StartCard
						{picnic}
						{goes}
						ready={game !== null}
						onplay={play}
						onstamps={() => (albumOpen = true)}
					/>
				{/if}
			</section>
		{:else if screen === 'paused'}
			<section class="card" aria-label="Paused">
				<h2 class="paused">He’ll wait</h2>
				<p class="quiet">{left} seconds left, and ${dollars} in the bin.</p>
				<!-- svelte-ignore a11y_autofocus (it's the one thing to do) -->
				<button type="button" class="button-primary" autofocus onclick={carryOn}>Carry on</button>
			</section>
		{/if}
	</div>

	{#if screen === 'results' && last}
		<div class="over" in:fade={{ duration: 260 }}>
			<Results {picnic} {...last} {goes} onplay={play} onstamps={() => (albumOpen = true)} />
		</div>
	{/if}
	<p class="visually-hidden" role="status">
		{screen === 'results' && last ? `Time’s up. $${last.go.dollars} in the bin.` : ''}
	</p>
</div>

<Sheet open={albumOpen} title="Stamps" onclose={() => (albumOpen = false)}>
	<StampAlbum stamps={kept.stamps} />
</Sheet>

<style>
	.page {
		position: fixed;
		inset: 0;
		z-index: 2;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		width: 100%;
		/* A tall phone's shape on anything wider, so the picnic's always the same picnic. */
		max-width: calc(100dvh * 0.6);
		margin: 0 auto;
		user-select: none;
		-webkit-user-select: none;
	}

	.bar {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 8px;
		padding: calc(env(safe-area-inset-top) + 8px) 14px 8px;
	}

	.back {
		justify-self: start;
	}

	.name {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-family: var(--font-display);
		font-size: 21px;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	.name :global(svg) {
		color: var(--colour-accent);
	}

	.round {
		justify-self: end;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--colour-text-muted);
	}

	.box,
	.over {
		grid-area: 2 / 1;
		min-height: 0;
	}

	.box {
		position: relative;
		overflow: hidden;
		border-radius: 28px 28px 0 0;
		box-shadow: 0 -1px 0 var(--colour-separator-strong);
	}

	/* Still there, so its size is kept, but not to look at. */
	.box.away {
		visibility: hidden;
	}

	/* The inside edge of the box, throwing its shadow on the picnic. */
	.box::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
		pointer-events: none;
		box-shadow:
			inset 0 9px 20px -4px rgb(40 20 12 / 0.5),
			inset 9px 0 18px -10px rgb(40 20 12 / 0.45),
			inset -9px 0 18px -10px rgb(40 20 12 / 0.45);
	}

	canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		opacity: 0;
		transition: opacity 420ms ease;
	}

	canvas.ready {
		opacity: 1;
	}

	.grain {
		position: absolute;
		inset: 0;
		background: var(--grain);
		opacity: 0.42;
		pointer-events: none;
	}

	.chips {
		position: absolute;
		inset: 0 0 auto;
		z-index: 2;
		display: flex;
		justify-content: space-between;
		padding: 10px 12px;
		pointer-events: none;
	}

	.chip {
		display: flex;
		align-items: center;
		gap: 6px;
		height: 38px;
		margin: 0;
		padding: 0 13px 0 10px;
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--colour-ground) 88%, transparent);
		box-shadow:
			var(--glass-highlight),
			0 10px 22px -12px rgb(40 20 10 / 0.6);
		font-family: var(--font-display);
		font-size: 22px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		font-variant-numeric: tabular-nums;
	}

	.chip :global(svg) {
		opacity: 0.72;
	}

	.chip.low {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
	}

	.card {
		position: absolute;
		left: 12px;
		right: 12px;
		bottom: max(12px, env(safe-area-inset-bottom));
		z-index: 2;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		padding: 20px 20px 18px;
		border-radius: 28px;
		background: color-mix(in srgb, var(--colour-ground) 96%, transparent);
		box-shadow:
			var(--glass-highlight),
			0 24px 50px -20px rgb(40 20 10 / 0.7);
	}

	.paused {
		margin: 0;
		font-family: var(--font-display);
		font-size: 29px;
		line-height: 1.05;
		font-weight: var(--weight-display-l);
	}

	.quiet,
	.problem {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.over {
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	:global(html[data-game] .edge-fade.bottom) {
		display: none;
	}
</style>
