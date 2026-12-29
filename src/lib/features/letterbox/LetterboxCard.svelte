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
	import PlayedBy from '#lib/features/today/PlayedBy.svelte';
	import TodayCard from '#lib/features/today/TodayCard.svelte';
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
	const result = $derived(
		game.state === 'won'
			? `In ${triesWord(game.tries)}.`
			: game.state === 'lost'
				? 'Not today.'
				: ''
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

<TodayCard
	kind="letterbox-card"
	href="/games/letterbox"
	label={label ?? `Letterbox number ${game.number}`}
	title={finished ? title : undefined}
	action={finished ? 'Challenge' : game.state === 'playing' ? 'Carry on' : 'Play'}
	{highlighted}
	balanced
>
	{#snippet corner()}
		{#if finished}
			<span class="result" aria-hidden="true">
				{#each game.marks as row, index (index)}
					{#each row.split('') as mark, at (at)}<span class="dot {mark}"></span>{/each}
				{/each}
			</span>
		{:else}
			<span class="motif"><IconEtching drawing={MAILBOX} /></span>
		{/if}
	{/snippet}
	{#snippet eyebrow()}
		Letterbox · #{game.number}{#if finished}
			· {game.state === 'won' ? 'Solved' : 'Done'}{/if}
		{#if game.streak > 1 && !finished}<span class="streak"
				><Icon name="flame" size={13} />{game.streak}</span
			>{/if}
	{/snippet}
	{#if !finished}
		<span class="tiles" class:hop aria-hidden="true">
			{#each tilt as degrees, index (index)}
				<span class="tile" style:--tilt="{degrees}deg" style:--at={index}></span>
			{/each}
		</span>
	{/if}
	{#snippet note()}
		{#if finished}
			<Icon name="flame" size={15} />
			{game.streak}
			{game.streak === 1 ? 'day' : 'days'}{#if next}&nbsp;· next in {next}{/if}
		{:else}
			<PlayedBy
				faces={game.faces}
				played={game.played}
				line={game.state === 'playing' ? `${game.tries} down, ${6 - game.tries} to go` : undefined}
			/>
		{/if}
	{/snippet}
</TodayCard>
{#snippet title()}{result}{/snippet}

<style>
	.motif {
		position: absolute;
		top: 16px;
		right: 18px;
		z-index: -1;
		width: 76px;
		pointer-events: none;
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

	@media (prefers-reduced-motion: reduce) {
		.hop .tile {
			animation: none;
		}
	}
</style>
