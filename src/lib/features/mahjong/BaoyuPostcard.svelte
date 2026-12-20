<script lang="ts">
	/**
	 * A Baoyu day as a little paper postcard, a match for Letterbox's: the game, the flips it took
	 * (fewer is better), the line that came with it and who from. The stamp is the tile the sender
	 * turned over that day, with its name underneath. Paper in both modes, a degree off straight.
	 */
	import { TILE_COUNT } from './tiles.js';

	interface Props {
		gameDate: string;
		tileId: string;
		english: string;
		chinese: string;
		flips: number;
		line?: string;
		from?: string;
	}

	let { gameDate, tileId, english, chinese, flips, line = '', from = '' }: Props = $props();
	const day = $derived(
		new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
			new Date(`${gameDate}T12:00:00Z`)
		)
	);
</script>

<div
	class="paper"
	role="img"
	aria-label="Baoyu, {day}: {flips} flips, and {english} on the stamp{line ? `: ${line}` : ''}"
>
	<div class="top">
		<div>
			<p class="game">Baoyu · {day}</p>
			<p class="score">{flips} flips</p>
			<p class="treasure">
				<span lang="zh-Hant">{chinese}</span>
				{english}
			</p>
		</div>
		<span class="stamp" aria-hidden="true">
			<span class="perforated">
				<span class="stamp-inner">
					<img src="/mahjong/tiles/{tileId}.webp" alt="" width="246" height="328" />
				</span>
			</span>
		</span>
	</div>
	{#if line || from}
		<p class="line">
			{#if line}“{line}”{/if}
			{#if from}<span class="from">{from}</span>{/if}
		</p>
	{/if}
	<p class="small">One of {TILE_COUNT} jade treasures</p>
</div>

<style>
	.paper {
		box-sizing: border-box;
		width: min(100%, 320px);
		padding: 16px 16px 14px;
		border-radius: 14px;
		background: #f6eedf;
		color: #2a2118;
		box-shadow: 0 18px 40px -18px rgb(0 0 0 / 0.55);
		transform: rotate(-1.2deg);
	}

	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
	}

	.game {
		margin: 0;
		font-size: 12px;
		font-weight: var(--weight-medium);
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: rgb(42 33 24 / 0.66);
	}

	.score {
		margin: 4px 0 0;
		font-family: var(--font-display);
		font-size: 36px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		font-variant-numeric: tabular-nums;
	}

	.treasure {
		margin: 8px 0 0;
		font-size: 13px;
		font-weight: var(--weight-medium);
		color: #3f6b55;
	}

	.treasure span {
		margin-right: 2px;
		font-family: 'Noto Serif TC', 'Songti TC', 'STSong', serif;
	}

	/* The tile as a postage stamp: perforated edge, a warm frame, set a few degrees off. */
	.stamp {
		flex: none;
		transform: rotate(4deg);
		filter: drop-shadow(0 2px 3px rgb(42 33 24 / 0.22));
	}

	/* Holes all over, then the middle filled back in: only the edge is perforated. */
	.perforated {
		display: grid;
		place-items: center;
		width: 62px;
		height: 76px;
		box-sizing: border-box;
		padding: 4px;
		background: #fffaf0;
		-webkit-mask:
			radial-gradient(circle at 3px 3px, transparent 2.2px, #000 2.4px) -3px -3px / 6px 6px,
			linear-gradient(#000 0 0) content-box;
		mask:
			radial-gradient(circle at 3px 3px, transparent 2.2px, #000 2.4px) -3px -3px / 6px 6px,
			linear-gradient(#000 0 0) content-box;
	}

	.stamp-inner {
		display: grid;
		place-items: center;
		width: 50px;
		height: 64px;
		box-sizing: border-box;
		border: 1.5px solid rgb(63 107 85 / 0.45);
		background: rgb(63 107 85 / 0.1);
	}

	.stamp img {
		width: 38px;
		height: auto;
	}

	.line {
		margin: 12px 0 0;
		font-size: 15px;
		font-weight: var(--weight-medium);
		line-height: 1.35;
		overflow-wrap: anywhere;
	}

	.from {
		display: block;
		margin-top: 4px;
		font-size: 13px;
		font-weight: var(--weight-regular);
		color: rgb(42 33 24 / 0.7);
	}

	.small {
		margin: 10px 0 0;
		font-size: 11px;
		letter-spacing: 0.04em;
		color: rgb(42 33 24 / 0.5);
	}
</style>
