<script lang="ts">
	/**
	 * Letterbox's card in Today's row: the same glass, size and shape as every other card, more
	 * playful inside. Before you've played: five tiles, each a little tipped as if just posted,
	 * the mailbox etched where other cards have their drawing, who you know has played (faces
	 * only, never their grids), and "Play". Once you've played: your result in its place.
	 *
	 * The tiles do one small hop, left to right, the first time the card shows each day (not
	 * with Reduce Motion). The whole card opens the game.
	 */
	import { onMount } from 'svelte';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { triesWord, untilNext } from './game.js';
	import { MAILBOX } from './mailbox.js';
	import type { LetterboxCardData } from './types.js';
	import './letterbox.css';

	interface Props {
		game: LetterboxCardData;
		highlighted?: boolean;
		label?: string;
	}

	let { game, highlighted = false, label }: Props = $props();

	const finished = $derived(game.state === 'won' || game.state === 'lost');
	const title = $derived(
		game.state === 'won'
			? `In ${triesWord(game.tries)}.`
			: game.state === 'lost'
				? 'Not today.'
				: ''
	);
	const others = $derived(
		game.played === 0
			? 'Be the first today'
			: `${game.played} ${game.played === 1 ? 'person' : 'people'} played`
	);
	let next = $state('');
	let hop = $state(false);
	onMount(() => {
		next = untilNext();
		// The hop, once a day per phone.
		try {
			if (localStorage.getItem('letterbox-hop') !== game.day) {
				hop = true;
				localStorage.setItem('letterbox-hop', game.day);
			}
		} catch {
			// Storage off: no hop, no harm.
		}
	});
	const tilt = [-4, 2, -1, 3, -2];
</script>

<div class="letterbox-card" class:highlighted>
	<GlassSurface radius={28} squish lit />
	<a class="cover" href="/games/letterbox" aria-label={label ?? `Letterbox number ${game.number}`}
	></a>
	<div class="body">
		{#if finished}
			<span class="result" aria-hidden="true">
				{#each game.marks as row, index (index)}
					{#each row.split('') as mark, at (at)}<span class="dot {mark}"></span>{/each}
				{/each}
			</span>
		{:else}
			<span class="motif"><IconEtching drawing={MAILBOX} /></span>
		{/if}
		<span class="when caption-label">
			Letterbox · #{game.number}{#if finished}
				· {game.state === 'won' ? 'Solved' : 'Done'}{/if}
			{#if game.streak > 1 && !finished}<span class="streak"
					><Icon name="flame" size={13} />{game.streak}</span
				>{/if}
		</span>
		{#if finished}
			<span class="title">{title}</span>
		{:else}
			<span class="tiles" class:hop aria-hidden="true">
				{#each tilt as degrees, index (index)}
					<span class="tile" style:--tilt="{degrees}deg" style:--at={index}></span>
				{/each}
			</span>
		{/if}
		<span class="footer">
			{#if finished}
				<span class="who">
					<Icon name="flame" size={15} />
					{game.streak}
					{game.streak === 1 ? 'day' : 'days'}{#if next}&nbsp;· next in {next}{/if}
				</span>
				<span class="go">Challenge <Icon name="chevron" size={16} /></span>
			{:else}
				<span class="who">
					{#if game.faces.length}
						<span class="faces">
							{#each game.faces as face, index (index)}
								<span class="face" style:--face={face.colour}>{face.initials}</span>
							{/each}
						</span>
					{/if}
					{game.state === 'playing' ? `${game.tries} down, ${6 - game.tries} to go` : others}
				</span>
				<span class="go"
					>{game.state === 'playing' ? 'Carry on' : 'Play'}
					<Icon name="chevron" size={16} /></span
				>
			{/if}
		</span>
	</div>
</div>

<style>
	.letterbox-card {
		--highlight-speed: 450ms;
		position: relative;
		height: 100%;
		border-radius: var(--radius-card);
		-webkit-touch-callout: none;
	}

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
		box-sizing: border-box;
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
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--highlight-speed) var(--ease-out);
		pointer-events: none;
	}

	.highlighted .body::before {
		opacity: 1;
	}

	.motif {
		position: absolute;
		top: 16px;
		right: 18px;
		z-index: -1;
		width: 76px;
		pointer-events: none;
	}

	.highlighted .motif {
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.12;
	}

	.when {
		display: flex;
		align-items: center;
		gap: 6px;
		transition: color var(--highlight-speed) var(--ease-out);
	}

	.highlighted .when {
		color: var(--colour-accent);
	}

	.streak {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		margin-left: 2px;
	}

	.tiles {
		display: flex;
		gap: 6px;
		margin-top: 14px;
	}

	.tile {
		width: 36px;
		height: 36px;
		box-sizing: border-box;
		border-radius: 9px;
		border: 1.5px solid var(--lb-edge);
		background: var(--colour-well);
		transform: rotate(var(--tilt));
	}

	/* The day's hop: each tile lifts and settles, one after another. */
	.hop .tile {
		animation: hop 420ms var(--ease-out) calc(300ms + var(--at) * 70ms) both;
	}

	@keyframes hop {
		40% {
			transform: translateY(-7px) rotate(0deg);
		}
	}

	.title {
		margin-top: 10px;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	/* Your result where the drawing usually is: colours only. */
	.result {
		position: absolute;
		top: 20px;
		right: 22px;
		display: grid;
		grid-template-columns: repeat(5, 9px);
		gap: 2px;
	}

	.dot {
		width: 9px;
		height: 9px;
		border-radius: 2px;
		background: var(--lb-miss);
	}

	.dot.c {
		background: var(--lb-right);
	}

	.dot.p {
		background: var(--lb-near);
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-top: auto;
		padding-top: 12px;
		min-height: var(--tap-target);
	}

	.who {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.faces {
		display: flex;
		margin-right: 2px;
	}

	.face {
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: var(--face);
		box-shadow: 0 0 0 1.5px var(--colour-ground);
		color: #1d1606;
		font-size: 10px;
		font-weight: var(--weight-strong);
	}

	.face + .face {
		margin-left: -6px;
	}

	.go {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
	}

	@media (prefers-reduced-motion: reduce) {
		.hop .tile {
			animation: none;
		}
	}
</style>
