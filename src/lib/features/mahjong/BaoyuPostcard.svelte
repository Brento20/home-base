<script lang="ts">
	/**
	 * A Baoyu day as a little paper postcard, a match for Letterbox's: the game, the flips it took
	 * (fewer is better), the line that came with it and who from. The stamp is the tile the sender
	 * turned over that day, with its name underneath. The paper itself is paper.css.
	 */
	import '#lib/styles/paper.css';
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
	class="paper-card"
	role="img"
	aria-label="Baoyu, {day}: {flips} flips, and {english} on the stamp{line ? `: ${line}` : ''}"
>
	<div class="top">
		<div>
			<p class="paper-label">Baoyu · {day}</p>
			<p class="paper-score">{flips} flips</p>
			<p class="treasure">
				<span lang="zh-Hant">{chinese}</span>
				{english}
			</p>
		</div>
		<span class="paper-stamp" aria-hidden="true">
			<span class="paper-perforated">
				<span class="paper-picture stamp">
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
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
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

	.stamp {
		--stamp-ink: #3f6b55;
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
		color: rgb(42 33 24 / 0.72);
	}

	.small {
		margin: 10px 0 0;
		font-size: 11px;
		letter-spacing: 0.04em;
		color: rgb(42 33 24 / 0.72);
	}
</style>
