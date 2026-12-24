<script lang="ts">
	/**
	 * The six rows of five. A row you've guessed turns over tile by tile, left to right (each
	 * 480ms, 90ms after the one before, its colour changing as it's edge-on), so the answer
	 * arrives as a little reveal rather than all at once. The row you're typing in pops each
	 * letter in, shakes once when a word isn't counted, and shows a hinted letter faintly in its
	 * place. A solved row does a small bounce. With Reduce Motion the colours simply change.
	 */
	import { TRIES, WORD_LENGTH } from './game.js';
	import './letterbox.css';

	interface Props {
		rows: { word: string; marks: string }[];
		typed: string;
		/** A letter hint: shown faintly in the row being typed. */
		revealed?: { position: number; letter: string } | null;
		/** The row turning over now. */
		flipping?: number | null;
		/** Bumped to shake the row being typed. */
		shake?: number;
		/** The solved row, bouncing. */
		bouncing?: number | null;
		/** Over: no row being typed. */
		finished?: boolean;
		/** Tile size in px: the board shrinks to fit shorter screens. */
		size?: number;
		/** Only the rows guessed (the finished view), not all six. */
		compact?: boolean;
	}

	let {
		rows,
		typed,
		revealed = null,
		flipping = null,
		shake = 0,
		bouncing = null,
		finished = false,
		size = 56,
		compact = false
	}: Props = $props();

	const active = $derived(finished ? -1 : rows.length);
	const cells = Array.from({ length: WORD_LENGTH }, (_, index) => index);
	const lines = $derived(
		Array.from({ length: compact ? rows.length : TRIES }, (_, index) => index)
	);

	const described = $derived(
		rows
			.map(
				(row) =>
					`${row.word.toUpperCase()}: ${[...row.marks]
						.map((mark, index) =>
							mark === 'c'
								? `${row.word[index].toUpperCase()} right`
								: mark === 'p'
									? `${row.word[index].toUpperCase()} elsewhere`
									: `${row.word[index].toUpperCase()} not in it`
						)
						.join(', ')}`
			)
			.join('. ')
	);
</script>

<div class="board" style:--tile="{size}px" role="img" aria-label={described || 'No guesses yet'}>
	{#each lines as line (line)}
		{@const row = rows[line]}
		{#key line === active ? shake : 0}
			<div
				class="row"
				class:shaking={line === active && shake > 0}
				class:bouncing={line === bouncing}
			>
				{#each cells as cell (cell)}
					{#if row}
						<span class="tile {row.marks[cell]}" class:flip={line === flipping} style:--at={cell}
							>{row.word[cell]}</span
						>
					{:else if line === active}
						{@const letter = typed[cell]}
						{#if letter}
							<span class="tile typed">{letter}</span>
						{:else if revealed?.position === cell}
							<span class="tile empty ghost">{revealed.letter}</span>
						{:else}
							<span class="tile empty"></span>
						{/if}
					{:else}
						<span class="tile empty"></span>
					{/if}
				{/each}
			</div>
		{/key}
	{/each}
</div>

<style>
	.board {
		display: grid;
		gap: 6px;
		justify-content: center;
		user-select: none;
	}

	.row {
		display: grid;
		grid-template-columns: repeat(5, var(--tile));
		gap: 6px;
	}

	.tile {
		display: grid;
		place-items: center;
		width: var(--tile);
		height: var(--tile);
		box-sizing: border-box;
		border-radius: calc(var(--tile) * 0.18);
		font-size: calc(var(--tile) * 0.46);
		font-weight: var(--weight-strong);
		text-transform: uppercase;
		line-height: 1;
	}

	.empty {
		background: var(--lb-empty);
		border: 1.5px solid var(--lb-edge);
	}

	.ghost {
		color: var(--colour-text-faint);
	}

	.typed {
		background: var(--lb-empty);
		border: 1.5px solid var(--lb-edge-strong);
		animation: pop 120ms var(--ease-out);
	}

	@keyframes pop {
		50% {
			transform: scale(1.08);
		}
	}

	.c {
		background: var(--lb-right);
		color: var(--lb-right-ink);
	}

	.p {
		background: var(--lb-near);
		color: var(--lb-near-ink);
	}

	.a {
		background: var(--lb-miss);
		color: var(--lb-miss-ink);
	}

	/* Turning over: edge-on halfway, where the colour arrives. */
	.flip {
		animation:
			turn 480ms var(--ease-in-out) calc(var(--at) * 90ms) both,
			paint 480ms steps(1, end) calc(var(--at) * 90ms) both;
	}

	@keyframes turn {
		0% {
			transform: rotateX(0deg);
		}
		50% {
			transform: rotateX(90deg);
		}
		100% {
			transform: rotateX(0deg);
		}
	}

	/* Until it's edge-on the tile still looks typed. */
	@keyframes paint {
		0% {
			background: transparent;
			color: var(--colour-text);
			box-shadow: inset 0 0 0 1.5px var(--lb-edge-strong);
		}
		50% {
			box-shadow: none;
		}
	}

	.shaking {
		animation: shake 320ms var(--ease-out);
	}

	@keyframes shake {
		20% {
			transform: translateX(-7px);
		}
		40% {
			transform: translateX(6px);
		}
		60% {
			transform: translateX(-4px);
		}
		80% {
			transform: translateX(2px);
		}
	}

	.bouncing .tile {
		animation: bounce 520ms var(--ease-out) calc(var(--at) * 80ms) both;
	}

	@keyframes bounce {
		35% {
			transform: translateY(-14px);
		}
		60% {
			transform: translateY(2px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.typed,
		.flip,
		.shaking,
		.bouncing .tile {
			animation: none;
		}
	}
</style>
