<script lang="ts">
	/**
	 * A plan card in Today's row. The next plan gets a live countdown and a larger title. A plan
	 * with a vibe wears its colour; one with a photo has it behind the card, blurred through frosted
	 * glass; a surprise that's hidden from you shows a gift and the hint, nothing more.
	 */
	import { describePlanWhen } from '#lib/features/plans/describe.js';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import { planIcon } from '#lib/icons/meaning.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import { describeCountdown } from '#lib/time.js';
	import { smallUrl } from '#lib/photo-sizes.js';
	import { vibeInfo } from '#lib/features/plans/vibes.js';
	import type { Plan } from '#lib/types.js';

	interface Props {
		plan: Plan;
		today: string;
		/** The next plan: live countdown and the larger title. */
		next?: boolean;
		/** The card you've swiped to: warm tint, edge and text. The glow itself is drawn by the row. */
		highlighted?: boolean;
		/** Client clock for the countdown; null during server render. */
		now?: Date | null;
		label?: string;
	}

	let { plan, today, next = false, highlighted = false, now = null, label }: Props = $props();

	const when = $derived(describePlanWhen(plan, today));
	const hiddenForMe = $derived(Boolean(plan.surprise?.hidden && !plan.surprise.mine));
	const vibe = $derived(hiddenForMe ? null : vibeInfo(plan.vibe));
	const detail = $derived(
		hiddenForMe ? (plan.surprise?.hint ?? '') : plan.notes.split('\n')[0] || plan.location
	);
	const motif = $derived(hiddenForMe ? 'gift' : (vibe?.icon ?? planIcon(plan)));
	const look = $derived(hiddenForMe ? 'surprise' : (plan.vibe ?? undefined));
	const photo = $derived(!hiddenForMe && plan.photoUrl ? smallUrl(plan.photoUrl) : null);
	const countdown = $derived(
		next && now && !plan.allDay ? describeCountdown(new Date(plan.startsAt), now) : null
	);
</script>

<a
	class="hero-card"
	class:next
	class:highlighted
	class:vibed={look}
	class:has-photo={photo}
	href="/plans/{plan.id}"
	aria-label={label}
	data-vibe={look}
>
	<!-- Before the glass, so it's behind it. -->
	{#if photo}<span class="photo" aria-hidden="true"
			><img src={photo} alt="" decoding="async" /></span
		>{/if}
	<GlassSurface radius={28} squish lit />
	<span class="body">
		{#if motif && !photo}<span class="motif"><IconEtching icon={motif} /></span>{/if}
		<span class="when caption-label"
			>{#if vibe}{`${vibe.name} · `}{/if}{when}{#if countdown}<span>{` · ${countdown}`}</span
				>{/if}</span
		>
		<span class="title">{plan.title}</span>
		{#if detail}<span class="detail">{detail}</span>{/if}
	</span>
</a>

<style>
	.hero-card {
		--highlight-speed: 450ms;
		position: relative;
		display: block;
		height: 100%;
		border-radius: var(--radius-card);
		text-decoration: none;
		color: inherit;
		-webkit-touch-callout: none;
	}

	/*
	 * The plan's photo, behind the card's glass: its colours and shapes come through the frost, the
	 * detail doesn't. The blur is on the photo itself, which never changes, so it's drawn once and
	 * carried along by a swipe (a live backdrop blur would be redrawn every frame).
	 */
	.photo {
		--frost: rgb(12 8 7 / 0.08);
		--photo-light: 0.86;
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		border-radius: inherit;
		transform: translateZ(0);
	}

	:global(:root[data-mode='light']) .photo {
		--frost: rgb(255 252 248 / 0.46);
		--photo-light: 1.05;
	}

	/* Wider than the card by the blur's reach, so its soft edge falls outside. */
	.photo img {
		position: absolute;
		inset: -28px;
		display: block;
		width: calc(100% + 56px);
		height: calc(100% + 56px);
		object-fit: cover;
		filter: blur(10px) saturate(1.4) brightness(var(--photo-light));
	}

	/* The frost: a little more of the card's own tint, and the app's grain. */
	.photo::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--grain), linear-gradient(var(--frost), var(--frost));
		background-size:
			var(--grain-size) var(--grain-size),
			100% 100%;
	}

	/* A photo can be any colour, so the small print is nearly full strength over it, and never
	   the accent. */
	.hero-card.has-photo .when,
	.hero-card.has-photo .detail {
		color: color-mix(in srgb, var(--colour-text) 86%, transparent);
	}

	/* A vibe's colour, still and soft, from the card's top corner. */
	.vibed:not(.has-photo) .body::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: radial-gradient(90% 70% at 85% 0%, var(--vibe-glow), transparent 70%);
		opacity: 0.45;
		pointer-events: none;
	}

	.vibed .when {
		color: var(--colour-accent);
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 18px 22px 20px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	/* The plan's drawing, etched into the glass in the corner, clear of the edges. */
	.motif {
		position: absolute;
		right: 20px;
		bottom: 20px;
		z-index: -1;
		width: 88px;
		pointer-events: none;
	}

	/* The card you've swiped to: the etching catches the warm light. */
	.highlighted .motif {
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.12;
	}

	/* Warm wash over the glass, faded rather than swapped so it travels smoothly. */
	.body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 70%);
		/* The warm edge comes with the wash, on this one layer that fades: animating the card's
		   own shadow would redraw the whole lit card every frame of a swipe. */
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--highlight-speed) var(--ease-out);
		pointer-events: none;
	}

	.highlighted .body::before {
		opacity: 1;
	}

	.when {
		transition: color var(--highlight-speed) var(--ease-out);
	}

	.highlighted .when {
		color: var(--colour-accent);
	}

	.title {
		margin-top: 10px;
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-family: var(--font-display);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	/* The next plan reads largest, wherever the highlight is. */
	.next .title {
		font-size: var(--text-event-title);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		line-height: 1.05;
	}

	.detail {
		margin-top: 6px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
