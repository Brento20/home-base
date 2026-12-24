<script lang="ts">
	/**
	 * A number on a small glass tile: a label, the figure in the display face, its unit small,
	 * and how it moved since last time (an arrow and a few words). `tint` warms it with the
	 * accent, for the things worth a cheer; `badge` puts a word top right ("Best"). Anything
	 * extra (comparison bars, a line) goes underneath in `children`. Training's tiles all use it,
	 * so a number looks the same on every page.
	 */
	import type { Snippet } from 'svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';

	interface Props {
		label: string;
		value: string | number;
		unit?: string;
		/** Since last time. `up` is the good direction (accent); `down` and `flat` stay quiet. */
		change?: { text: string; way: 'up' | 'down' | 'flat'; good?: boolean } | null;
		tint?: boolean;
		badge?: string;
		/** The figure smaller, for tiles three to a row. */
		small?: boolean;
		children?: Snippet;
	}

	let {
		label,
		value,
		unit,
		change = null,
		tint = false,
		badge,
		small = false,
		children
	}: Props = $props();
</script>

{#snippet moved(change: NonNullable<Props['change']>)}
	<span class="change" class:good={change.good ?? change.way === 'up'}
		>{#if change.way !== 'flat'}<svg viewBox="0 0 10 10" aria-hidden="true"
				><path d={change.way === 'up' ? 'M5 2 8.5 7h-7z' : 'M5 8 8.5 3h-7z'} /></svg
			>{/if}{change.text}</span
	>
{/snippet}

<div class="tile" class:tint class:small>
	<GlassSurface radius={18} />
	<div class="body">
		<div class="top">
			<span class="label">{label}</span>
			{#if badge}<span class="badge">{badge}</span>{:else if change}{@render moved(change)}{/if}
		</div>
		<span class="stat-figure"
			>{value}{#if unit}<span class="unit"> {unit}</span>{/if}</span
		>
		{#if badge && change}{@render moved(change)}{/if}
		{#if children}{@render children()}{/if}
	</div>
</div>

<style>
	.tile {
		position: relative;
		border-radius: var(--radius-field);
		min-width: 0;
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		gap: 4px;
		height: 100%;
		padding: 12px 14px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.tint .body {
		background: linear-gradient(
			160deg,
			color-mix(in srgb, var(--colour-accent) 22%, transparent),
			color-mix(in srgb, var(--colour-accent) 5%, transparent)
		);
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-accent-separator),
			var(--glass-highlight);
	}

	.top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.label {
		min-width: 0;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.stat-figure {
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		line-height: 1.05;
		font-variant-numeric: tabular-nums;
	}

	.small .stat-figure {
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
	}

	.unit {
		margin-left: 3px;
		font-family: var(--font-sans);
		font-size: var(--text-caption);
		font-weight: var(--weight-medium);
		letter-spacing: 0;
		color: var(--colour-text-muted);
	}

	.change {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 3px;
		font-size: var(--text-caption);
		font-weight: var(--weight-strong);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.change.good {
		color: var(--colour-accent);
	}

	.change svg {
		width: 9px;
		height: 9px;
		fill: currentColor;
	}

	.badge {
		flex: none;
		padding: 3px 8px;
		border-radius: var(--radius-pill);
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
</style>
