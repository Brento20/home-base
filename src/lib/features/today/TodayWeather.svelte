<script lang="ts" module>
	import type { Weather } from '#lib/features/weather/weather.js';

	/** A copy younger than this is shown and left alone; older, it's shown while a fresh one comes. */
	const FRESH_MS = 10 * 60_000;
	/** Older than this, a copy isn't shown at all: "Rain from 5pm" at 7pm would be wrong, not quiet. */
	const SHOWABLE_MS = 60 * 60_000;

	const keyFor = (home: string) => `hb-weather:${home}`;

	function readCopy(home: string): { at: number; weather: Weather | null } | null {
		try {
			const copy = JSON.parse(localStorage.getItem(keyFor(home)) ?? 'null');
			return copy && typeof copy.at === 'number' ? copy : null;
		} catch {
			return null;
		}
	}

	/** Home settings, after a new suburb: Today asks again rather than showing the old place. */
	export function forgetWeather(home: string) {
		try {
			localStorage.removeItem(keyFor(home));
		} catch {
			// Storage off: there's no copy to forget.
		}
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';

	interface Props {
		/** The home's id: each home's weather is kept apart. */
		home: string;
		/** The forecast once it's here (for the line the parent shows under the date). */
		weather?: Weather | null;
		/** Whether that line is showing. */
		open?: boolean;
		/** The id of that line, for aria-controls. */
		controls: string;
	}

	let { home, weather = $bindable(null), open = $bindable(false), controls }: Props = $props();

	// Arriving after the page is drawn, it fades in; a copy from earlier is simply there.
	let arrived = $state(false);
	let askedAt = 0;

	async function ask() {
		askedAt = Date.now();
		try {
			const response = await fetch('/weather', { headers: { accept: 'application/json' } });
			if (!response.ok) return;
			const answer = (await response.json()) as { weather: Weather | null };
			if (!weather && answer.weather) arrived = true;
			weather = answer.weather;
			try {
				localStorage.setItem(keyFor(home), JSON.stringify({ at: Date.now(), weather }));
			} catch {
				// Storage full or off: it's asked for again next time.
			}
		} catch {
			// Offline or Open-Meteo's down: the date stands alone, as it always has.
		}
	}

	onMount(() => {
		const copy = readCopy(home);
		const age = copy ? Date.now() - copy.at : Infinity;
		if (copy && age < SHOWABLE_MS) weather = copy.weather;
		if (age >= FRESH_MS) ask();
		else askedAt = copy!.at;

		// Back to the app after a while (it stays open in the background): a fresh reading.
		const back = () => {
			if (document.visibilityState === 'visible' && Date.now() - askedAt >= FRESH_MS) ask();
		};
		document.addEventListener('visibilitychange', back);
		return () => document.removeEventListener('visibilitychange', back);
	});
</script>

{#if weather}
	<button
		type="button"
		class="weather"
		class:arrived
		aria-expanded={open}
		aria-controls={controls}
		aria-label="{weather.now}° in {weather.place}"
		onclick={() => (open = !open)}
	>
		<span aria-hidden="true">· {weather.now}°</span>
	</button>
{/if}

<style>
	/* Part of the month's line: the same size, weight and colour, just a tap target. */
	.weather {
		appearance: none;
		background: none;
		border: 0;
		cursor: pointer;
		font: inherit;
		color: inherit;
		letter-spacing: inherit;
		/* A thumb-sized target without moving the text: the padding is taken back by the margin. */
		padding: 6px 8px;
		margin: -6px -8px;
		margin-inline-start: calc(0.25em - 8px);
		border-radius: 8px;
		-webkit-tap-highlight-color: transparent;
	}

	.weather:active {
		opacity: 0.6;
	}

	.arrived {
		animation: arrive 900ms ease-out both;
	}

	@keyframes arrive {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.arrived {
			animation: none;
		}
	}
</style>
