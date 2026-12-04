<script lang="ts">
	/**
	 * The summer pool light behind every page, Boxing Day to the end of February, for anyone
	 * who's switched it on (Preferences): the snow globe's summer counterpart, and placed the same
	 * way (SnowGlobe.svelte). It sits between the backdrop and the page (z-index -1), so it shows
	 * behind the cards. Off with Reduce glow effects; with Reduce Motion it's one still frame.
	 * Only in its season, or for a short preview from Preferences. The engine is pool-light.ts.
	 */
	import type { DisplayPrefs } from '#lib/display.js';
	import { askAgainIfAllowedBefore } from './phone-motion.js';
	import { PoolLight } from './pool-light.js';
	import { isPoolPreviewing, isPoolSeason } from './pool.svelte.js';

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
	/** Development only: frames a second and draw size, to check it on a phone. */
	let readout = $state('');

	$effect(() => {
		const query = matchMedia('(prefers-reduced-motion: reduce)');
		still = query.matches;
		const change = () => (still = query.matches);
		query.addEventListener('change', change);
		return () => query.removeEventListener('change', change);
	});

	const active = $derived(
		prefs.poolLight && !prefs.reduceGlow && (isPoolSeason() || isPoolPreviewing())
	);

	$effect(() => {
		if (!active || !canvas) return;
		const root = document.documentElement;
		const light = new PoolLight(canvas, { night: root.dataset.mode !== 'light', still });
		if (!light.start()) {
			unavailable = true;
			return;
		}
		unavailable = false;

		// Light is a day pool, dark a night one, following a change straight away.
		const mode = new MutationObserver(() => light.setNight(root.dataset.mode !== 'light'));
		mode.observe(root, { attributeFilter: ['data-mode'] });

		// The snow's motion permission, nothing new: someone who's allowed it before is asked again
		// on their first tap (no prompt while it's still allowed).
		const stopAsking = still ? () => {} : askAgainIfAllowedBefore(() => light.hasMotion);

		let tick: ReturnType<typeof setInterval> | undefined;
		if (import.meta.env.DEV) {
			(window as unknown as { __pool?: PoolLight }).__pool = light;
			tick = setInterval(() => {
				const { fps, scale, settled } = light.stats;
				readout = settled ? `pool: still (${scale})` : `pool: ${fps} fps · ${scale}`;
			}, 500);
		}

		return () => {
			clearInterval(tick);
			readout = '';
			stopAsking();
			mode.disconnect();
			fading = true;
			void light.stop().then(() => (fading = false));
		};
	});
</script>

{#if active || fading}
	<canvas class="pool" class:unavailable aria-hidden="true" bind:this={canvas}></canvas>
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
