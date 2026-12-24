<script lang="ts">
	/**
	 * A Letterbox result as a little paper postcard: the number, the score, the colours (never the
	 * letters), the line that came with it and who from, with a stamp of the mailbox. The paper
	 * itself (shared with Baoyu's) is paper.css.
	 */
	import { scoreText } from './game.js';
	import './letterbox.css';
	import '#lib/styles/paper.css';

	interface Props {
		number: number;
		marks: string[];
		solved: boolean;
		hint: boolean;
		line?: string;
		from?: string;
	}

	let { number, marks, solved, hint, line = '', from = '' }: Props = $props();
	const score = $derived(scoreText({ solved, guesses: marks }));
</script>

<div
	class="paper-card"
	role="img"
	aria-label="Letterbox number {number}, {solved ? `solved in ${marks.length}` : 'not solved'}{hint
		? ', with a hint'
		: ''}{line ? `: ${line}` : ''}"
>
	<div class="top">
		<div>
			<p class="paper-label">Letterbox #{number}</p>
			<p class="paper-score score">
				{score}{#if hint}<span class="hint">with a hint</span>{/if}
			</p>
		</div>
		<span class="paper-stamp" aria-hidden="true">
			<span class="paper-perforated">
				<span class="paper-picture stamp">
					<!-- The mailbox (mailbox.ts), drawn here as plain markup. -->
					<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor">
						<path
							d="M7.5 6.75h9a4.25 4.25 0 0 1 4.25 4.25v4.25H3.25V11A4.25 4.25 0 0 1 7.5 6.75Z"
						/>
						<path d="M7.5 6.75A4.25 4.25 0 0 1 11.75 11v4.25" />
						<path d="M15.25 11V3.75h3.25v2.5h-3.25" />
						<path d="M14 15.25v5.5" />
						<path d="M11 20.75h6" />
					</svg>
				</span>
			</span>
		</span>
	</div>
	<div class="bottom">
		<span class="grid" aria-hidden="true">
			{#each marks as row, index (index)}
				{#each row.split('') as mark, at (at)}<span class="dot paper-chip {mark}"></span>{/each}
			{/each}
		</span>
		{#if line || from}
			<p class="line">
				{#if line}“{line}”{/if}
				{#if from}<span class="from">{from}</span>{/if}
			</p>
		{/if}
	</div>
</div>

<style>
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
	}

	.score {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.hint {
		font-family: var(--font-sans);
		font-size: 13px;
		font-weight: var(--weight-medium);
		color: rgb(42 33 24 / 0.72);
	}

	.stamp {
		--stamp-ink: #8a620c;
	}

	.stamp :global(*) {
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.bottom {
		display: flex;
		align-items: flex-end;
		gap: 14px;
		margin-top: 12px;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(5, 13px);
		gap: 3px;
		flex: none;
	}

	.dot {
		width: 13px;
		height: 13px;
		border-radius: 3px;
		background: var(--lb-paper-miss);
	}

	.dot.c {
		background: var(--lb-paper-right);
	}

	.dot.p {
		background: var(--lb-paper-near);
	}

	.line {
		margin: 0;
		flex: 1;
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
</style>
