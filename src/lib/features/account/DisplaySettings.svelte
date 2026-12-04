<script lang="ts">
	/**
	 * Display preferences on Preferences: a few independent ways to make home base calmer to look
	 * at, just for you. Appearance (glow, placeholders) and Today (summary line, how many cards,
	 * cards or a list). Each change shows straight away and saves itself
	 * (src/lib/display.svelte.ts); everyone else in the home keeps their own.
	 */
	import { CARD_LIMITS, type CardLimit, type DisplayPrefs } from '#lib/display.js';
	import { NUDGE_AMOUNTS, type NudgeAmount } from '#lib/features/expenses/nudge.js';
	import { askForMotion, motionAnswer, motionNeedsAsking } from '#lib/ui/snow-globe.js';
	import {
		endPreview,
		isSnowSeason,
		isPreviewing,
		motionSensed,
		previewSnow,
		shakeSnow
	} from '#lib/ui/snow.svelte.js';
	import { endPoolPreview, isPoolSeason, previewPool } from '#lib/ui/pool.svelte.js';
	import { displayPrefs, setDisplay } from '#lib/display.svelte.js';

	interface Props {
		/** What the server sent with the page. */
		saved: DisplayPrefs;
	}

	let { saved }: Props = $props();
	const prefs = $derived(displayPrefs(saved));

	function change<K extends keyof DisplayPrefs>(key: K, value: DisplayPrefs[K]) {
		setDisplay({ ...prefs, [key]: value });
	}

	// The snow globe: whether tilting can work here, and why it might be off.
	let motion = $state<'granted' | 'denied' | 'unneeded' | null>(null);
	let reducedMotion = $state(false);
	$effect(() => {
		motion = motionNeedsAsking() ? motionAnswer() : 'unneeded';
		reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
	});

	function toggleSnow(on: boolean) {
		change('snowGlobe', on);
		if (!on) return endPreview();
		// A taste of it straight away, whatever the date.
		if (!isSnowSeason()) previewSnow();
		// iOS only allows asking from a tap, so this has to happen right here.
		if (motionNeedsAsking()) void askForMotion().then((answer) => (motion = answer));
	}

	const snowNote = $derived(
		reducedMotion
			? 'Off while your phone’s Reduce Motion is on.'
			: prefs.reduceGlow
				? 'Off while Reduce glow effects is on.'
				: prefs.snowGlobe && motion === 'denied' && !motionSensed()
					? 'Motion access is off for home base, so the snow just falls. Allow it in your phone’s settings to tilt it.'
					: isSnowSeason()
						? 'Tilt your phone to move the snow, shake it to swirl.'
						: 'Snows from late November until Christmas. Tilt your phone to move it, shake it to swirl.'
	);
	const snowing = $derived(
		prefs.snowGlobe && !prefs.reduceGlow && !reducedMotion && (isSnowSeason() || isPreviewing())
	);

	// The pool light: a taste of it straight away outside its season, like the snow. It never asks
	// for motion itself (tilting uses what the snow globe was allowed).
	function togglePool(on: boolean) {
		change('poolLight', on);
		if (!on) return endPoolPreview();
		if (!isPoolSeason()) previewPool();
	}

	const poolNote = $derived(
		prefs.reduceGlow
			? 'Off while Reduce glow effects is on.'
			: reducedMotion
				? 'Still while your phone’s Reduce Motion is on.'
				: isPoolSeason()
					? 'Tap anywhere for a ripple. Tilt your phone to move the light.'
					: 'Shimmers from Boxing Day to the end of February. Tap anywhere for a ripple.'
	);

	const NUDGES: { value: NudgeAmount; label: string }[] = [
		{ value: 0, label: 'Off' },
		...NUDGE_AMOUNTS.map((value) => ({ value, label: `$${value}` }))
	];

	const LIMITS: { value: CardLimit; label: string }[] = [
		...CARD_LIMITS.map((value) => ({ value, label: String(value) })),
		{ value: 'all', label: 'All' }
	];
</script>

<section class="display" aria-labelledby="calmer-heading">
	<h2 id="calmer-heading" class="section-label caption-label">Calmer screens</h2>
	<ul class="grouped">
		<li>
			<label class="grouped-row switch-row">
				<span class="grouped-label"
					>Reduce glow effects<span class="grouped-sub"
						>A softer, still background and no glow behind cards</span
					></span
				>
				<input
					class="hidden-input"
					type="checkbox"
					role="switch"
					checked={prefs.reduceGlow}
					onchange={(event) => change('reduceGlow', event.currentTarget.checked)}
				/>
				<span class="switch" aria-hidden="true"></span>
			</label>
		</li>
		<li>
			<label class="grouped-row switch-row">
				<span class="grouped-label"
					>Steady placeholders<span class="grouped-sub"
						>Example text in fields and page headings stay the same</span
					></span
				>
				<input
					class="hidden-input"
					type="checkbox"
					role="switch"
					checked={prefs.staticPlaceholders}
					onchange={(event) => change('staticPlaceholders', event.currentTarget.checked)}
				/>
				<span class="switch" aria-hidden="true"></span>
			</label>
		</li>
	</ul>

	<h2 class="section-label caption-label today-label" id="today-heading">Today</h2>
	<ul class="grouped" aria-labelledby="today-heading">
		<li>
			<label class="grouped-row switch-row">
				<span class="grouped-label"
					>Daily summary<span class="grouped-sub">The line about your day under the date</span
					></span
				>
				<input
					class="hidden-input"
					type="checkbox"
					role="switch"
					checked={!prefs.hideDailySummary}
					onchange={(event) => change('hideDailySummary', !event.currentTarget.checked)}
				/>
				<span class="switch" aria-hidden="true"></span>
			</label>
		</li>
		<li class="grouped-row stacked">
			<span class="grouped-label" id="limit-label"
				>Cards shown<span class="grouped-sub">The rest are a tap away</span></span
			>
			<div class="segmented" role="radiogroup" aria-labelledby="limit-label">
				{#each LIMITS as option (option.value)}
					<label class:on={prefs.todayCardLimit === option.value}>
						<input
							class="hidden-input"
							type="radio"
							name="today-card-limit"
							checked={prefs.todayCardLimit === option.value}
							onchange={() => change('todayCardLimit', option.value)}
						/>
						{option.label}
					</label>
				{/each}
			</div>
		</li>
		<li class="grouped-row stacked">
			<span class="grouped-label" id="layout-label"
				>Layout<span class="grouped-sub">Big cards to swipe, or a compact list</span></span
			>
			<div class="segmented" role="radiogroup" aria-labelledby="layout-label">
				{#each [{ value: 'cards', label: 'Cards' }, { value: 'list', label: 'List' }] as const as option (option.value)}
					<label class:on={prefs.todayCardLayout === option.value}>
						<input
							class="hidden-input"
							type="radio"
							name="today-card-layout"
							checked={prefs.todayCardLayout === option.value}
							onchange={() => change('todayCardLayout', option.value)}
						/>
						{option.label}
					</label>
				{/each}
			</div>
		</li>
	</ul>

	<h2 class="section-label caption-label today-label" id="fun-heading">Just for fun</h2>
	<ul class="grouped" aria-labelledby="fun-heading">
		<li>
			<label class="grouped-row switch-row">
				<span class="grouped-label">Snow globe<span class="grouped-sub">{snowNote}</span></span>
				<input
					class="hidden-input"
					type="checkbox"
					role="switch"
					checked={prefs.snowGlobe}
					onchange={(event) => toggleSnow(event.currentTarget.checked)}
				/>
				<span class="switch" aria-hidden="true"></span>
			</label>
		</li>
		{#if snowing}
			<li>
				<button type="button" class="grouped-row shake" onclick={shakeSnow}>
					<span class="grouped-label"
						>Shake it<span class="grouped-sub">For when you can’t shake your phone</span></span
					>
				</button>
			</li>
		{/if}
		<li>
			<label class="grouped-row switch-row">
				<span class="grouped-label">Pool light<span class="grouped-sub">{poolNote}</span></span>
				<input
					class="hidden-input"
					type="checkbox"
					role="switch"
					checked={prefs.poolLight}
					onchange={(event) => togglePool(event.currentTarget.checked)}
				/>
				<span class="switch" aria-hidden="true"></span>
			</label>
		</li>
	</ul>

	<h2 class="section-label caption-label today-label" id="money-heading">Money</h2>
	<ul class="grouped" aria-labelledby="money-heading">
		<li class="grouped-row stacked">
			<span class="grouped-label" id="nudge-label"
				>Settle-up nudge<span class="grouped-sub"
					>A gentle note on Today once you owe more than this</span
				></span
			>
			<div class="segmented" role="radiogroup" aria-labelledby="nudge-label">
				{#each NUDGES as option (option.value)}
					<label class:on={prefs.settleNudge === option.value}>
						<input
							class="hidden-input"
							type="radio"
							name="settle-nudge"
							checked={prefs.settleNudge === option.value}
							onchange={() => change('settleNudge', option.value)}
						/>
						{option.label}
					</label>
				{/each}
			</div>
		</li>
	</ul>
</section>

<style>
	.display {
		margin-top: var(--space-2xl);
	}

	.section-label {
		margin: 0 0 10px 4px;
	}

	.today-label {
		margin-top: var(--space-xl);
	}

	.shake {
		width: 100%;
		border: 0;
		background: none;
		color: var(--colour-accent);
		text-align: left;
	}

	.shake .grouped-label {
		color: var(--colour-accent);
	}

	/* A label above its segmented control, for the choices with more than two options. */
	.stacked {
		flex-direction: column;
		align-items: stretch;
		gap: 10px;
		padding-block: 12px;
	}

	/* iOS's segmented control: equal segments on a well, the chosen one raised. */
	.segmented {
		display: grid;
		grid-auto-columns: 1fr;
		grid-auto-flow: column;
		gap: 2px;
		padding: 2px;
		border-radius: 12px;
		background: var(--colour-fill);
	}

	.segmented label {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 36px;
		border-radius: 10px;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		color: var(--colour-text-muted);
		cursor: pointer;
		transition:
			background-color var(--duration-quick) var(--ease-out),
			color var(--duration-quick) var(--ease-out);
	}

	/* The chosen segment: raised and lit, clear in light and dark. */
	.segmented label.on {
		background: var(--colour-fill-stronger);
		color: var(--colour-text);
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator-strong),
			0 1px 4px rgb(0 0 0 / 0.18);
	}

	.segmented label:has(input:focus-visible) {
		outline: 2px solid var(--colour-accent);
		outline-offset: 1px;
	}

	@media (prefers-reduced-motion: reduce) {
		.segmented label {
			transition: none;
		}
	}
</style>
