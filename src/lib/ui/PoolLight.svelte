<script lang="ts">
	/**
	 * The pool light behind every page, for anyone who's switched it on (Preferences, under the
	 * snow globe): placed like the snow (SnowGlobe.svelte), between the backdrop and the page
	 * (z-index -1), so it shows behind the cards. Off with Reduce glow effects; with Reduce
	 * Motion it's one still frame. Day, night, or following the time of day in the home's time
	 * zone, with each person's speed, light focus and aberration, changed live (moving a slider
	 * doesn't restart the water). The engine is pool-light.ts.
	 */
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { skinnyDipOn, type DisplayPrefs, type PoolTime } from '#lib/display.js';
	import { zonedParts } from '#lib/time.js';
	import { askAgainIfAllowedBefore } from './phone-motion.js';
	import { DAY, FADE_IN_MS, lightAt, NIGHT, PoolLight, type Light } from './pool-light.js';

	interface Props {
		prefs: DisplayPrefs;
	}

	let { prefs }: Props = $props();
	let canvas = $state<HTMLCanvasElement>();
	let still = $state(false);
	/** Switched off, but still fading out: the canvas stays until it's gone. */
	let fading = $state(false);
	/** No WebGL here: nothing is shown. */
	let unavailable = $state(false);
	let engine = $state.raw<PoolLight | null>(null);
	/** The grain over the water shows with it (fading in and out together). */
	let grain = $state(false);
	/** Development only: frames a second and draw size, to check it on a phone. */
	let readout = $state('');

	$effect(() => {
		const query = matchMedia('(prefers-reduced-motion: reduce)');
		still = query.matches;
		const change = () => (still = query.matches);
		query.addEventListener('change', change);
		return () => query.removeEventListener('change', change);
	});

	// Baoyu's table and Bin Chicken's picnic cover the screen: water underneath would be a second
	// scene nobody can see, taking frames from the first. It comes back as you leave.
	const covered = $derived(['/games/baoyu', '/games/bin-chicken'].includes(page.url.pathname));
	const active = $derived(skinnyDipOn(prefs) && !prefs.reduceGlow && !covered);

	/** The hour now in the home's time zone, as 0 to 24. */
	function homeHours() {
		const [hours, minutes] = zonedParts(new Date()).time.split(':').map(Number);
		return hours + minutes / 60;
	}

	function lightFor(time: PoolTime): () => Light {
		if (time === 'day') return () => DAY;
		if (time === 'night') return () => NIGHT;
		return () => lightAt(homeHours());
	}

	$effect(() => {
		if (!active || !canvas) return;
		const settings = untrack(() => ({
			speed: prefs.poolSpeed,
			focus: prefs.poolFocus,
			aberration: prefs.poolAberration,
			light: lightFor(prefs.poolTime)
		}));
		const root = document.documentElement;
		const darkText = () => root.dataset.mode === 'light';
		const light = new PoolLight(canvas, { ...settings, still, darkText: darkText() });
		if (!light.start()) {
			unavailable = true;
			return;
		}
		unavailable = false;
		engine = light;
		// The page dresses for the water while it's showing (tokens.css): frostier, more solid
		// cards, and none of the backdrop-painted fades, which showed as bands over it.
		root.dataset.pool = '';
		grain = true;
		// Once the water has faded in it covers the usual backdrop completely, so that stops
		// drawing (it drifts and repaints a few times a second); it's back before the water goes.
		const settled = setTimeout(() => (root.dataset.poolCovered = ''), still ? 0 : FADE_IN_MS);

		// Softened to suit the page's text, following a change of light or dark mode straight away.
		const mode = new MutationObserver(() => light.setDarkText(darkText()));
		mode.observe(root, { attributeFilter: ['data-mode'] });

		// The snow's motion permission, nothing new: someone who's allowed it before is asked again
		// on their first tap (no prompt while it's still allowed).
		const stopAsking = still ? () => {} : askAgainIfAllowedBefore(() => light.hasMotion);

		let tick: ReturnType<typeof setInterval> | undefined;
		if (import.meta.env.DEV) {
			(window as unknown as { __pool?: PoolLight }).__pool = light;
			tick = setInterval(() => {
				const { fps, aim, scale, settled, resting } = light.stats;
				readout = settled
					? `pool: still (${scale})`
					: resting
						? `pool: resting (${scale}, retrying)`
						: `pool: ${fps}/${aim} fps · ${scale}`;
			}, 500);
		}

		return () => {
			clearInterval(tick);
			readout = '';
			stopAsking();
			mode.disconnect();
			clearTimeout(settled);
			delete root.dataset.poolCovered;
			delete root.dataset.pool;
			grain = false;
			engine = null;
			fading = true;
			void light.stop().then(() => (fading = false));
		};
	});

	// Sliders move the water as they're dragged.
	$effect(() => {
		const settings = {
			speed: prefs.poolSpeed,
			focus: prefs.poolFocus,
			aberration: prefs.poolAberration
		};
		untrack(() => engine)?.set(settings);
	});

	$effect(() => {
		const light = lightFor(prefs.poolTime);
		untrack(() => engine)?.setLight(light);
	});
</script>

{#if active || fading}
	<!-- A fresh canvas when Reduce Motion changes: stopping the water gives up the canvas's drawing
	     context for good, so the same one can't be started again. -->
	{#key still}
		<canvas class="pool" class:unavailable aria-hidden="true" bind:this={canvas}></canvas>
	{/key}
	{#if !unavailable}
		<!-- A soft film grain over the water, at the screen's own resolution (the water is drawn
		     at half and stretched, so grain in the shader would come out coarse). Still, so
		     it's drawn once and only laid over. -->
		<div class="pool-grain" class:shown={grain} class:still aria-hidden="true"></div>
		<!-- Behind the clock: the water's own colour, so text doesn't scroll up under it. -->
		<div class="pool-top" aria-hidden="true"></div>
	{/if}
	{#if import.meta.env.DEV && readout}
		<output class="pool-readout" aria-hidden="true">{readout}</output>
	{/if}
{/if}

<style>
	.pool {
		position: fixed;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		opacity: 0;
		pointer-events: none;
	}

	.unavailable {
		display: none;
	}

	.pool-grain {
		position: fixed;
		inset: 0;
		z-index: -1;
		background-image: var(--grain);
		background-size: var(--grain-size) var(--grain-size);
		opacity: 0;
		transition: opacity 0.7s ease;
		pointer-events: none;
	}

	.pool-grain.shown {
		opacity: 0.55;
		transition-duration: 1.4s;
	}

	.pool-grain.still {
		transition: none;
	}

	/* Under the clock and notch: solid behind the status bar, gone a little below it. */
	.pool-top {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 15;
		height: calc(env(safe-area-inset-top) + 22px);
		background: rgb(5 12 18 / 0.88);
		-webkit-mask-image: linear-gradient(
			to bottom,
			#000 calc(env(safe-area-inset-top) * 0.7),
			transparent
		);
		mask-image: linear-gradient(to bottom, #000 calc(env(safe-area-inset-top) * 0.7), transparent);
		pointer-events: none;
	}

	:global([data-mode='light']) .pool-top {
		background: rgb(236 246 250 / 0.9);
	}

	.pool-readout {
		position: fixed;
		top: calc(env(safe-area-inset-top) + 4px);
		left: 6px;
		z-index: 40;
		padding: 2px 6px;
		border-radius: 6px;
		background: rgb(0 0 0 / 0.55);
		color: #fff;
		font:
			600 11px/1.4 ui-monospace,
			monospace;
		pointer-events: none;
	}
</style>
