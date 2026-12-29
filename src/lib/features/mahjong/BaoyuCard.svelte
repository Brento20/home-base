<script lang="ts">
	/**
	 * Baoyu's card in Today's row: the same glass, size and shape as every other card, with one
	 * action for where your day's game is (the brief's five states):
	 *
	 * - Ready: the jade back, "Your daily game is ready", Play.
	 * - Playing: "Round 2 of 3" and the flips, Resume (yesterday's game too, until it's finished).
	 * - Saving: a finish the game page couldn't send (it leaves a note on the phone, card.ts) is
	 *   sent from here, "Saving your game…", and "Couldn't save your game" with Retry if it fails.
	 * - Waiting: face down, "A treasure is waiting", Turn the tile.
	 * - Revealed: the tile face up, "Today's treasure" and its name, when the next game opens,
	 *   Read its story.
	 *
	 * Who you know has played shows as faces, never their tiles. Opening Today never starts a game.
	 */
	import { onMount } from 'svelte';
	import { staleDomains } from '#lib/data/client.js';
	import PlayedBy from '#lib/features/today/PlayedBy.svelte';
	import TodayCard from '#lib/features/today/TodayCard.svelte';
	import { readUnsaved, writeUnsaved, type BaoyuCardData } from './card.js';
	import { nextGameLine } from './day.js';
	import { TILE_COUNT } from './tiles.js';

	interface Props {
		game: BaoyuCardData;
		highlighted?: boolean;
		label?: string;
	}

	let { game, highlighted = false, label }: Props = $props();

	/** A finish being sent from here: sending, failed, or through (until the fresh card arrives). */
	let sending = $state<'saving' | 'failed' | 'sent' | null>(null);
	let now = $state<Date | null>(null);

	const view = $derived(
		game.state !== 'playing' ? game.state : sending === 'sent' ? 'waiting' : (sending ?? 'playing')
	);

	const words = $derived(
		view === 'ready'
			? 'Your daily game is ready'
			: view === 'playing'
				? `Round ${game.game?.round ?? 1} of 3`
				: view === 'saving'
					? 'Saving your game…'
					: view === 'failed'
						? 'Couldn’t save your game'
						: view === 'waiting'
							? 'A treasure is waiting'
							: (game.treasure?.english ?? 'Today’s treasure')
	);
	const flips = $derived(game.game?.flips ?? 0);
	const next = $derived(nextGameLine(game.nextOpening, now ?? game.now, game.zone));
	const href = $derived(
		view === 'revealed' && game.treasure
			? `/games/baoyu/cabinet/${game.treasure.id}`
			: '/games/baoyu'
	);
	const action = $derived(
		view === 'ready'
			? 'Play'
			: view === 'playing'
				? 'Resume'
				: view === 'waiting'
					? 'Turn the tile'
					: view === 'revealed'
						? 'Read its story'
						: ''
	);
	const picture = $derived(
		view === 'revealed' && game.treasure
			? `/mahjong/tiles/${game.treasure.id}.webp`
			: '/mahjong/tiles/back.webp'
	);

	/** Sends the finish the game page couldn't, once; asking again never draws a second treasure. */
	async function send() {
		const unsaved = readUnsaved();
		if (!unsaved) return;
		sending = 'saving';
		try {
			const response = await fetch('/games/baoyu/play', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ op: 'complete', game: unsaved.game, flips: unsaved.flips })
			});
			if (response.ok || response.status === 409) {
				// Through, or the game's over anyway (another phone finished it): nothing left to send.
				writeUnsaved(null);
				sending = response.ok ? 'sent' : null;
				staleDomains(['mahjong']);
				return;
			}
			sending = 'failed';
		} catch {
			sending = 'failed';
		}
	}

	onMount(() => {
		now = new Date();
		const unsaved = readUnsaved();
		if (!unsaved) return;
		// Only for the game on the table; anything else has been finished (or put away) already.
		if (game.state === 'playing' && game.game?.id === unsaved.game) void send();
		else if (game.state !== 'playing') writeUnsaved(null);
	});
</script>

<TodayCard
	kind="baoyu-card"
	{href}
	label="{label ?? 'Baoyu'}: {words}"
	clear="64px"
	{action}
	{highlighted}
	balanced
>
	{#snippet corner()}
		<img
			class="tile"
			class:turned={view === 'revealed'}
			src={picture}
			alt=""
			width="246"
			height="328"
			aria-hidden="true"
		/>
	{/snippet}
	{#snippet eyebrow()}
		<span class="figures">
			Baoyu · {#if view === 'revealed'}{game.treasure?.kind === 'familiar'
					? 'A familiar treasure'
					: 'Today’s treasure'}{:else}{game.collected} of {TILE_COUNT}{/if}
		</span>
	{/snippet}
	{#snippet title()}{words}{/snippet}
	{#if view === 'playing'}
		<span class="line figures"
			>{game.game?.older ? 'Yesterday’s game · ' : ''}{flips}
			{flips === 1 ? 'flip' : 'flips'}</span
		>
	{/if}
	{#snippet note()}
		{#if view === 'revealed'}
			{next}
		{:else if view === 'ready' || game.played}
			<PlayedBy faces={game.faces} played={game.played} />
		{/if}
	{/snippet}
	{#snippet footer()}
		{#if view === 'failed'}
			<button type="button" class="retry" onclick={send}>Retry</button>
		{/if}
	{/snippet}
</TodayCard>

<style>
	/* The tile where other cards have their drawing: its jade back, or today's face once turned. */
	.tile {
		position: absolute;
		top: 16px;
		right: 20px;
		width: 52px;
		height: auto;
		transform: rotate(6deg);
		filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.28));
	}

	.tile.turned {
		transform: rotate(-4deg);
	}

	.figures {
		font-variant-numeric: tabular-nums;
	}

	.line {
		margin-top: 6px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.retry {
		pointer-events: auto;
		min-height: var(--tap-target);
		padding: 0 4px;
		border: 0;
		background: none;
		font: inherit;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
		cursor: pointer;
	}
</style>
