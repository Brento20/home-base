<script lang="ts">
	/**
	 * A card in Today's row: the glass, the small line at the top, a big title, a drawing in the
	 * corner and a footer. Chores, your goal and the games all sit in this, so they're one size and
	 * shape. The whole card is a link; only a form or a button in the footer takes its own taps.
	 */
	import type { Snippet } from 'svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	interface Props {
		href: string;
		label: string;
		/** The card you've swiped to. */
		highlighted?: boolean;
		/** Its name in the page, for the tests ("task-card"). */
		kind: string;
		/** The small line at the top, in the accent when it's `late`. */
		eyebrow: Snippet;
		late?: boolean;
		/** What's in the top corner, placed by whoever draws it, and the room the words leave it. */
		corner?: Snippet;
		clear?: string;
		title?: Snippet;
		/** The title is ours and short, so it's balanced rather than cut at two lines. */
		balanced?: boolean;
		/** Between the title and the footer. */
		children?: Snippet;
		footer?: Snippet;
		/** A game's footer instead: a quiet note, and what a tap does. */
		note?: Snippet;
		action?: string;
		/** Ticked: the words fade, and what's in the footer stays bright. */
		done?: boolean;
	}

	let {
		href,
		label,
		highlighted = false,
		kind,
		eyebrow,
		late = false,
		corner,
		clear = '0px',
		title,
		balanced = false,
		children,
		footer,
		note,
		action,
		done = false
	}: Props = $props();
</script>

<div class="today-card {kind}" class:highlighted class:done style:--clear={clear}>
	<GlassSurface radius={28} squish lit />
	<a class="cover" {href} aria-label={label}></a>
	<div class="body">
		{@render corner?.()}
		<span class="when caption-label" class:late>{@render eyebrow()}</span>
		{#if title}<span class="title" class:balanced>{@render title()}</span>{/if}
		{@render children?.()}
		<span class="footer" class:game={note}>
			{#if note}
				<span class="note">{@render note()}</span>
				{#if action}<span class="go">{action} <Icon name="chevron" size={16} /></span>{/if}
			{/if}
			{@render footer?.()}
		</span>
	</div>
</div>

<style>
	.today-card {
		--highlight-speed: 450ms;
		position: relative;
		height: 100%;
		border-radius: var(--radius-card);
		-webkit-touch-callout: none;
	}

	/*
	 * The whole card is one link. The text layer sits above it but lets taps through to it; only
	 * what's in the footer takes taps itself.
	 */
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

	.body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 70%);
		/* The highlighted edge comes with the tint, on this one layer that fades: animating the
		   card's own shadow would redraw the whole lit card every frame. */
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--highlight-speed) var(--ease-out);
		pointer-events: none;
	}

	.highlighted .body::before {
		opacity: 1;
	}

	/* An etching in the corner catches the warm light too. */
	.highlighted .body {
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.12;
	}

	.when {
		display: flex;
		align-items: center;
		gap: 6px;
		padding-right: var(--clear);
		transition:
			color var(--highlight-speed) var(--ease-out),
			opacity var(--duration-settle) var(--ease-out);
	}

	.highlighted .when,
	.when.late {
		color: var(--colour-accent);
	}

	.title {
		margin-top: 10px;
		margin-right: var(--clear);
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		transition: opacity var(--duration-settle) var(--ease-out);
	}

	.title.balanced {
		text-wrap: balance;
	}

	/* :where, so Larger Text's rule (base.css) still wins and a long title wraps in full. */
	.title:where(:not(.balanced)) {
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.done .when,
	.done .title {
		opacity: 0.45;
	}

	.done .title {
		text-decoration: line-through;
		text-decoration-color: var(--colour-strike);
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-top: auto;
		padding-top: 12px;
	}

	.footer.game {
		min-height: var(--tap-target);
	}

	.footer :global(form) {
		position: relative;
		flex: none;
		margin: 0;
		pointer-events: auto;
	}

	.note {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		white-space: nowrap;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.go {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 2px;
		white-space: nowrap;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
	}
</style>
