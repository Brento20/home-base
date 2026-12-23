<script lang="ts">
	/**
	 * A Letterbox result as a little paper postcard: the number, the score, the colours (never the
	 * letters), the line that came with it and who from, with a stamp of the mailbox. Paper in
	 * both modes, so it reads as something sent, set a degree off straight.
	 */
	import { scoreText } from './game.js';
	import './letterbox.css';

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
	class="paper"
	role="img"
	aria-label="Letterbox number {number}, {solved ? `solved in ${marks.length}` : 'not solved'}{hint
		? ', with a hint'
		: ''}{line ? `: ${line}` : ''}"
>
	<div class="top">
		<div>
			<p class="number">Letterbox #{number}</p>
			<p class="score">
				{score}{#if hint}<span class="hint">with a hint</span>{/if}
			</p>
		</div>
		<span class="stamp" aria-hidden="true">
			<!-- The mailbox (mailbox.ts), drawn here as plain markup. -->
			<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor">
				<path d="M7.5 6.75h9a4.25 4.25 0 0 1 4.25 4.25v4.25H3.25V11A4.25 4.25 0 0 1 7.5 6.75Z" />
				<path d="M7.5 6.75A4.25 4.25 0 0 1 11.75 11v4.25" />
				<path d="M15.25 11V3.75h3.25v2.5h-3.25" />
				<path d="M14 15.25v5.5" />
				<path d="M11 20.75h6" />
			</svg>
		</span>
	</div>
	<div class="bottom">
		<span class="grid" aria-hidden="true">
			{#each marks as row, index (index)}
				{#each row.split('') as mark, at (at)}<span class="dot {mark}"></span>{/each}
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

	.number {
		margin: 0;
		font-size: 12px;
		font-weight: var(--weight-medium);
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: rgb(42 33 24 / 0.66);
	}

	.score {
		display: flex;
		align-items: baseline;
		gap: 8px;
		margin: 4px 0 0;
		font-family: var(--font-display);
		font-size: 36px;
		line-height: 1;
		font-weight: var(--weight-display-l);
	}

	.hint {
		font-family: var(--font-sans);
		font-size: 13px;
		font-weight: var(--weight-medium);
		color: rgb(42 33 24 / 0.66);
	}

	.stamp {
		display: grid;
		place-items: center;
		flex: none;
		width: 46px;
		height: 54px;
		box-sizing: border-box;
		border: 2px dashed rgb(42 33 24 / 0.35);
		border-radius: 4px;
		color: #9a6f10;
		background: rgb(217 165 33 / 0.12);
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
		color: rgb(42 33 24 / 0.7);
	}
</style>
