<script lang="ts">
	/**
	 * The goal cards in Today's row: glass, the doll in the corner, a big line and a footer. What
	 * it says is up to GoalCard (your goal) and GoalInvite (setting one).
	 */
	import type { Snippet } from 'svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Daruma from './Daruma.svelte';

	interface Props {
		href: string;
		label: string;
		eyebrow: string;
		eyes: 0 | 1 | 2;
		rocks?: number;
		whole?: boolean;
		highlighted?: boolean;
		title: Snippet;
		footer: Snippet;
	}

	let {
		href,
		label,
		eyebrow,
		eyes,
		rocks,
		whole,
		highlighted = false,
		title,
		footer
	}: Props = $props();
</script>

<div class="goal-card" class:highlighted>
	<GlassSurface radius={28} squish lit />
	<a class="cover" {href} aria-label={label}></a>
	<div class="body">
		<span class="doll"><Daruma {eyes} size={76} {rocks} {whole} /></span>
		<span class="when caption-label">{eyebrow}</span>
		<span class="title">{@render title()}</span>
		<span class="footer">{@render footer()}</span>
	</div>
</div>

<style>
	.goal-card {
		--highlight-speed: 450ms;
		position: relative;
		height: 100%;
		border-radius: var(--radius-card);
		-webkit-touch-callout: none;
	}

	/* The whole card opens the goal; only the tick takes its own taps (as TaskCard). */
	.cover {
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
	}

	.body {
		position: relative;
		z-index: 2;
		pointer-events: none;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 18px 22px 16px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.doll {
		position: absolute;
		top: 16px;
		right: 18px;
	}

	.body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 70%);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--highlight-speed) var(--ease-out);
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

	/* Clear of the doll. */
	.when,
	.title {
		max-width: calc(100% - 84px);
	}

	.title {
		margin-top: 10px;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-top: auto;
		padding-top: 12px;
	}

	/* Its buttons take their own taps; the rest of the card opens the goal. */
	.footer :global(form) {
		flex: none;
		margin: 0;
		pointer-events: auto;
	}
</style>
