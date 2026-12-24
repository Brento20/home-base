<script lang="ts">
	/**
	 * One answer in training setup: a glass card you tap, with an icon badge, a name and a line
	 * under it. A radio underneath (visually hidden), so it reads and works as one in a group.
	 * Picked, it lights up the way Today's next card does.
	 */
	import type { GlyphId } from '#lib/icons/glyphs.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	interface Props {
		name: string;
		value: string;
		group: string;
		label: string;
		line?: string;
		icon?: GlyphId;
	}

	let { name, value, group = $bindable(), label, line, icon }: Props = $props();
	const picked = $derived(group === value);
</script>

<label class="choice" class:picked>
	<GlassSurface radius={24} squish glow={picked} />
	<input class="visually-hidden" type="radio" {name} {value} bind:group />
	<span class="body">
		{#if icon}<span class="badge" aria-hidden="true"><Icon name={icon} size={20} /></span>{/if}
		<span class="words">
			<span class="label">{label}</span>
			{#if line}<span class="line">{line}</span>{/if}
		</span>
		<span class="tick" aria-hidden="true"><Icon name="check" size={16} /></span>
	</span>
</label>

<style>
	.choice {
		position: relative;
		display: block;
		border-radius: var(--radius-tile);
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		-webkit-touch-callout: none;
		user-select: none;
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 14px;
		min-height: 68px;
		padding: 12px 16px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	/* Picked: a warm wash and edge, on one layer that fades in (the card's own shadow and
	   background don't animate, so nothing is redrawn every frame). */
	.body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: linear-gradient(160deg, var(--colour-accent-soft), transparent 75%);
		box-shadow: inset 0 0 0 1px var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--duration-settle) var(--ease-out);
		pointer-events: none;
	}

	.picked .body::before {
		opacity: 1;
	}

	.choice:has(input:focus-visible) .body {
		outline: 2px solid var(--colour-accent);
		outline-offset: 2px;
	}

	.badge {
		display: grid;
		flex: none;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--colour-fill);
		color: var(--colour-text-muted);
		transition:
			background-color var(--duration-settle) var(--ease-out),
			color var(--duration-settle) var(--ease-out);
	}

	.picked .badge {
		background: var(--colour-accent-soft);
		color: var(--colour-accent);
	}

	.words {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.label {
		font-size: var(--text-body);
		font-weight: var(--weight-strong);
	}

	.line {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.tick {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		color: var(--colour-on-accent);
		background: var(--colour-accent);
		opacity: 0;
		transform: scale(0.6);
		transition:
			opacity var(--duration-settle) var(--ease-out),
			transform var(--duration-settle) var(--ease-spring);
	}

	.picked .tick {
		opacity: 1;
		transform: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.tick {
			transition: none;
		}
	}
</style>
