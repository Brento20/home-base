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
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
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

	const title = $derived(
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
	const others = $derived(
		game.played === 0
			? 'Be the first today'
			: `${game.played} ${game.played === 1 ? 'person' : 'people'} played`
	);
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

<div class="baoyu-card" class:highlighted>
	<GlassSurface radius={28} squish lit />
	<a class="cover" {href} aria-label={label ? `${label}: ${title}` : `Baoyu: ${title}`}></a>
	<div class="body">
		<img
			class="tile"
			class:turned={view === 'revealed'}
			src={picture}
			alt=""
			width="246"
			height="328"
			aria-hidden="true"
		/>
		<span class="when caption-label">
			Baoyu · {#if view === 'revealed'}{game.treasure?.kind === 'familiar'
					? 'A familiar treasure'
					: 'Today’s treasure'}{:else}{game.collected} of {TILE_COUNT}{/if}
		</span>
		<span class="title">{title}</span>
		{#if view === 'playing'}
			<span class="line"
				>{game.game?.older ? 'Yesterday’s game · ' : ''}{flips}
				{flips === 1 ? 'flip' : 'flips'}</span
			>
		{/if}
		<span class="footer">
			<span class="who">
				{#if view === 'revealed'}
					{next}
				{:else if view === 'ready' || game.played}
					{#if game.faces.length}
						<span class="faces">
							{#each game.faces as face, index (index)}
								<span class="face" style:--face={face.colour}>{face.initials}</span>
							{/each}
						</span>
					{/if}
					{others}
				{/if}
			</span>
			{#if view === 'failed'}
				<button type="button" class="retry" onclick={send}>Retry</button>
			{:else if action}
				<span class="go">{action} <Icon name="chevron" size={16} /></span>
			{/if}
		</span>
	</div>
</div>

<style>
	.baoyu-card {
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

	.when {
		display: flex;
		align-items: center;
		gap: 6px;
		/* Clear of the tile. */
		padding-right: 64px;
		font-variant-numeric: tabular-nums;
		transition: color var(--highlight-speed) var(--ease-out);
	}

	.highlighted .when {
		color: var(--colour-accent);
	}

	.title {
		margin-top: 10px;
		padding-right: 64px;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		text-wrap: balance;
	}

	.line {
		margin-top: 6px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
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
		white-space: nowrap;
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

	.go,
	.retry {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
		white-space: nowrap;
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
		cursor: pointer;
	}
</style>
