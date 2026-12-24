<script lang="ts">
	/**
	 * What a session works, in a card: the small figure on the left (front and back split down the
	 * middle), the hard sets on the right, and the busiest groups as chips, the top two brighter.
	 * Anything else worth a line (ready in Hevy, a lighter week) goes in `children`.
	 */
	import type { Snippet } from 'svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import BodyMap from './BodyMap.svelte';
	import type { BodyGroup } from './program.js';

	interface Props {
		load: Record<string, number>;
		groups: { key: BodyGroup; label: string; sets: number }[];
		children?: Snippet;
	}

	let { load, groups, children }: Props = $props();
	const total = $derived(groups.reduce((sum, group) => sum + group.sets, 0));
	const busiest = $derived(
		groups
			.filter((group) => group.sets > 0)
			.toSorted((a, b) => b.sets - a.sets)
			.slice(0, 5)
	);
</script>

<section class="work" aria-label="What it works">
	<GlassSurface radius={24} />
	<div class="body">
		<div class="figure"><BodyMap {load} compact /></div>
		<div class="words">
			<p class="total"><strong>{total}</strong> hard sets</p>
			{#if busiest.length}
				<ul class="chips">
					{#each busiest as group, index (group.key)}
						<li class:lead={index < 2}>{group.label} <strong>{group.sets}</strong></li>
					{/each}
				</ul>
			{/if}
			{#if children}<div class="more">{@render children()}</div>{/if}
		</div>
	</div>
</section>

<style>
	.work {
		position: relative;
		border-radius: var(--radius-tile);
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 14px 16px;
		border-radius: inherit;
		background: radial-gradient(
			closest-side at 22% 50%,
			color-mix(in srgb, var(--colour-accent) 14%, transparent),
			transparent
		);
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.figure {
		flex: none;
		width: 82px;
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 10px;
		flex: 1;
		min-width: 0;
	}

	.total {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.total strong {
		margin-right: 6px;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		font-variant-numeric: tabular-nums;
		color: var(--colour-text);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.chips li {
		padding: 5px 10px;
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--colour-accent) 7%, transparent);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.chips li.lead {
		background: color-mix(in srgb, var(--colour-accent) 15%, transparent);
	}

	.chips strong {
		margin-left: 2px;
		color: var(--colour-text);
		font-variant-numeric: tabular-nums;
	}

	.more {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
</style>
