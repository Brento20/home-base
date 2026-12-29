<script lang="ts">
	/**
	 * Training's big card, drawn the way Today's next plan is: glass that gives under a press, the
	 * dumbbell etched faint in the corner, a small eyebrow and a display-size title. A link when
	 * it has somewhere to go; `glow` warms it for the one thing that matters now.
	 */
	import type { Snippet } from 'svelte';
	import type { GlyphId } from '#lib/icons/glyphs.js';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';

	interface Props {
		eyebrow: string;
		title: string;
		href?: string;
		glow?: boolean;
		motif?: GlyphId;
		/** The line or two under the title. */
		children?: Snippet;
		/** A button or link at the foot of the card (only when it isn't a link itself). */
		action?: Snippet;
	}

	let {
		eyebrow,
		title,
		href,
		glow = false,
		motif = 'dumbbell',
		children,
		action
	}: Props = $props();
</script>

<svelte:element this={href ? 'a' : 'section'} class="hero-card" class:glow {href}>
	<GlassSurface radius={28} squish={Boolean(href)} lit {glow} />
	<div class="body">
		<span class="motif" aria-hidden="true"><IconEtching icon={motif} /></span>
		<span class="caption-label eyebrow">{eyebrow}</span>
		<h2 class="title">{title}</h2>
		{#if children}<p class="sub">{@render children()}</p>{/if}
		{#if action}<div class="action">{@render action()}</div>{/if}
	</div>
</svelte:element>

<style>
	.hero-card {
		position: relative;
		display: block;
		border-radius: var(--radius-card);
		color: inherit;
		text-decoration: none;
		-webkit-tap-highlight-color: transparent;
		-webkit-touch-callout: none;
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		min-height: 168px;
		padding: 18px 22px 22px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
		overflow: hidden;
	}

	.glow .body {
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-accent-separator),
			var(--glass-highlight);
	}

	.glow .body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 75%);
		pointer-events: none;
	}

	.motif {
		position: absolute;
		right: 18px;
		bottom: 16px;
		z-index: -1;
		width: 96px;
		pointer-events: none;
	}

	.glow .motif {
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.14;
	}

	.glow .eyebrow {
		color: var(--colour-accent);
	}

	.title {
		max-width: 78%;
		margin: 10px 0 0;
		font-family: var(--font-display);
		font-size: var(--text-event-title);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		line-height: 1.05;
		overflow-wrap: anywhere;
	}

	/* Larger Text: the whole width, or a long word breaks in two. */
	:global(html[data-text-size='large']) .title {
		max-width: none;
	}

	.sub {
		max-width: 78%;
		margin: 6px 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.action {
		display: block;
		width: 100%;
		margin-top: auto;
		padding-top: var(--space-l);
	}

	.action :global(.button-primary) {
		display: flex;
		justify-content: center;
		width: 100%;
	}
</style>
