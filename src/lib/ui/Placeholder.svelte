<script lang="ts" module>
	/** A block's height in pixels, or that with a section heading above it (inside the height). */
	export type PlaceholderBlock = number | { height: number; heading: true };
</script>

<script lang="ts">
	/**
	 * Stand-ins for a section whose data is on its way, the same size as what will replace them
	 * so nothing below moves when it lands. Each is the cards' own glass with faint lines where
	 * the words will be, so the screen reads as itself loading rather than as grey slabs. Only
	 * the lines breathe, a little out of step block to block; the glass holds still.
	 */
	interface Props {
		heights: PlaceholderBlock[];
		radius?: number;
		gap?: number;
		label?: string;
	}

	let { heights, radius = 24, gap = 14, label = 'Loading' }: Props = $props();

	/** Room a heading takes above its card: its line, and the space under it. */
	const HEADING = 40;
	/** One row of words in a card: a line for the name and a shorter one under it. */
	const ROW = 64;
	/** Name lines vary in length so the rows don't look stamped out. */
	const WIDTHS = [52, 64, 44, 58, 48, 60];

	const blocks = $derived(
		heights.map((block, index) => {
			const heading = typeof block === 'object';
			const total = typeof block === 'object' ? block.height : block;
			const card = Math.max(24, total - (heading ? HEADING : 0));
			const rows = Math.max(1, Math.min(6, Math.floor((card - 12) / ROW)));
			return { index, heading, card, rows };
		})
	);
</script>

<div class="placeholder" role="status" aria-label={label} style:gap="{gap}px">
	{#each blocks as block (block.index)}
		<div class="section" style:--delay="{block.index * 140}ms">
			{#if block.heading}
				<span class="heading-line"></span>
			{/if}
			<div class="card" style:height="{block.card}px" style:border-radius="{radius}px">
				{#each { length: block.rows }, row (row)}
					<span class="row">
						<span class="line name" style:width="{WIDTHS[(block.index * 3 + row) % 6]}%"></span>
						{#if block.card >= 56}
							<span
								class="line detail"
								style:width="{WIDTHS[(block.index + row * 2 + 1) % 6] - 16}%"
							></span>
						{/if}
					</span>
				{/each}
			</div>
		</div>
	{/each}
</div>

<style>
	.placeholder {
		display: flex;
		flex-direction: column;
	}

	.section {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.heading-line {
		width: 128px;
		height: 18px;
		margin-top: 6px;
		border-radius: 9px;
		background: var(--colour-fill);
		animation: breathe 2.4s var(--delay) ease-in-out infinite;
	}

	/* The cards' glass (GlassSurface): see-through body, light inside the top edge, no rim. */
	.card {
		display: flex;
		flex-direction: column;
		justify-content: space-evenly;
		padding: 6px 20px;
		background: var(--glass-body);
		box-shadow: var(--glass-inner-light), var(--shadow-lift);
		overflow: hidden;
	}

	.row {
		display: flex;
		flex-direction: column;
		gap: 9px;
	}

	.line {
		display: block;
		border-radius: 6px;
		background: var(--colour-fill);
		animation: breathe 2.4s var(--delay) ease-in-out infinite;
	}

	.name {
		height: 13px;
	}

	.detail {
		height: 10px;
		opacity: 0.7;
	}

	@keyframes breathe {
		50% {
			opacity: 0.45;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.line,
		.heading-line {
			animation: none;
		}
	}
</style>
