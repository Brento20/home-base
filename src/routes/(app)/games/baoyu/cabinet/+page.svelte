<script lang="ts">
	import PageHeader from '#lib/ui/PageHeader.svelte';
	/**
	 * The Jade Cabinet: every tile's place on its family's shelf, in the cabinet's order. Found
	 * treasures rest face up (pictures drawn by the game's own table, tools/make-mahjong-tiles.mjs)
	 * and open their story; one drawn but not yet turned over waits face down and opens its
	 * reveal; the rest are a subdued jade back that tells you how to find one.
	 *
	 * Arriving from a reveal (?new=<tile>), the cabinet scrolls to that family first, then the
	 * new tile settles into its place with a brief warm glint. The 42nd shows the closing words,
	 * once. Coming back from a story returns to the same shelf, scroll and tile.
	 */
	import { onMount, tick, untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { nextGameLine } from '#lib/features/mahjong/day.js';
	import { FAMILIES, TILES, TILE_COUNT } from '#lib/features/mahjong/tiles.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const OPENED = 'hb-cabinet-opened';
	const COMPLETE_SEEN = 'hb-cabinet-complete-seen';
	const waiting = $derived(new Set(data.waiting));
	const NUMBERS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
	/** A shelf label: Spring, Plum, East, Red, Five. The full name is on the story. */
	const shortName = (tile: (typeof TILES)[number]) =>
		['Characters', 'Circles', 'Bamboo'].includes(tile.family)
			? NUMBERS[tile.rank - 1]
			: tile.face.replace(/ (wind|dragon|flower)$/, '');
	const counted = (family: string) =>
		TILES.filter((tile) => tile.family === family && (data.cards[tile.id] || waiting.has(tile.id)))
			.length;

	// Where you came from, for Back: the game, Today, Home, or a story.
	let from = $state<string | null>(null);
	let arriving = $state<string | null>(null);
	let settled = $state(false);
	let complete = $state(false);
	let note = $state<string | null>(null);
	let noteTimer: ReturnType<typeof setTimeout> | undefined;
	// The tile last opened, so Back from its story lands on it (and its picture grows back into
	// its slot: view-transition-name, matched by the reader's tile).
	let returning = $state<string | null>(null);

	const backLabel = $derived(
		from === '/'
			? 'Today'
			: from === '/home'
				? 'Home'
				: from?.startsWith('/games/baoyu')
					? 'Baoyu'
					: 'Baoyu'
	);

	function back() {
		if (from && !from.startsWith('/games/baoyu/cabinet/')) history.back();
		else void goto('/games/baoyu');
	}

	afterNavigate(async ({ from: origin, type }) => {
		from = origin?.url.pathname ?? null;
		if (type === 'popstate') {
			const opened = sessionStorage.getItem(OPENED);
			if (opened) {
				await tick();
				document
					.querySelector<HTMLElement>(`[data-tile="${opened}"]`)
					?.focus({ preventScroll: true });
			}
		}
	});

	onMount(() => {
		try {
			returning = sessionStorage.getItem(OPENED);
		} catch {
			returning = null;
		}
		const fresh = page.url.searchParams.get('new');
		if (fresh && untrack(() => data.cards[fresh])) {
			arriving = fresh;
			// The family first, then the tile settles.
			const slot = document.querySelector<HTMLElement>(`[data-tile="${fresh}"]`);
			slot?.closest('section')?.scrollIntoView({ block: 'center' });
			slot?.scrollIntoView({ block: 'nearest', inline: 'center' });
			history.replaceState(history.state, '', page.url.pathname);
			setTimeout(() => {
				settled = true;
				try {
					if (
						untrack(() => data.collected) === TILE_COUNT &&
						!localStorage.getItem(COMPLETE_SEEN)
					) {
						complete = true;
						localStorage.setItem(COMPLETE_SEEN, '1');
					}
				} catch {
					// Without storage it may show again; no harm.
				}
			}, 1300);
		}
		return () => clearTimeout(noteTimer);
	});

	function opening(id: string, event: MouseEvent) {
		try {
			sessionStorage.setItem(OPENED, id);
		} catch {
			// Back still works; it just won't land on the tile.
		}
		// The picture grows into the story's tile, when it's on screen to grow from.
		const picture = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('img');
		const box = picture?.getBoundingClientRect();
		returning = null;
		if (picture && box && box.bottom > 0 && box.top < innerHeight)
			picture.style.viewTransitionName = 'mahjong-tile';
	}

	/** An undiscovered slot says how to find a treasure. */
	function nextStep() {
		const done = data.status.session?.status === 'complete';
		note = done
			? nextGameLine(data.status.nextOpening, new Date(), data.status.zone)
			: 'Finish your daily game to discover a treasure.';
		clearTimeout(noteTimer);
		noteTimer = setTimeout(() => (note = null), 3200);
	}

	// What the day offers, for an empty cabinet: the same action as Today.
	const action = $derived.by(() => {
		const today = data.status.session;
		if (data.waiting.length) return 'Turn the tile';
		if (today?.status === 'playing') return 'Resume game';
		if (today?.status === 'complete') return null;
		return 'Play Baoyu';
	});
</script>

<svelte:head>
	<title>The Jade Cabinet · home base</title>
</svelte:head>

<div class="cabinet">
	<PageHeader
		title="The Jade Cabinet"
		back={{ name: backLabel, onclick: back }}
		intro="Each tile you collect comes with a short story. Finish a day’s game to add one."
	/>

	<div class="head">
		<p class="count">{data.collected} of {TILE_COUNT} collected</p>
		{#if complete}
			<div class="complete" role="status">
				<p><strong>All 42 collected.</strong> Every story is yours to read.</p>
			</div>
		{/if}
		{#if data.collected === 0}
			<div class="empty">
				<p>Nothing here yet. Your first tile comes with your first finished game.</p>
				{#if action}<a class="button-primary" href="/games/baoyu">{action}</a>{/if}
			</div>
		{/if}
	</div>

	{#each FAMILIES as family, index (family.name)}
		<section class="shelf" aria-labelledby="family-{family.name}">
			<div class="shelf-head">
				<h2 id="family-{family.name}">
					{family.name} <span lang="zh-Hant">{family.chinese}</span>
				</h2>
				<span class="shelf-count">{counted(family.name)} / {family.size}</span>
			</div>
			<!-- One tray a family, every tile the same size; a long family scrolls sideways. -->
			<ul
				class="slots"
				class:long={family.size > 4}
				style:--frame="url('/mahjong/frames/{index + 1}.webp')"
			>
				{#each TILES.filter((tile) => tile.family === family.name) as tile (tile.id)}
					{@const card = data.cards[tile.id]}
					<li>
						{#if card}
							<a
								class="slot found"
								class:arriving={arriving === tile.id}
								class:settled={arriving === tile.id && settled}
								href="/games/baoyu/cabinet/{tile.id}?from=cabinet"
								data-tile={tile.id}
								onclick={(event) => opening(tile.id, event)}
							>
								<span class="picture">
									<img
										src="/mahjong/tiles/{tile.id}.webp"
										alt=""
										loading="lazy"
										width="246"
										height="328"
										style:view-transition-name={returning === tile.id ? 'mahjong-tile' : undefined}
									/>
								</span>
								<span class="label">{shortName(tile)}</span>
							</a>
						{:else if waiting.has(tile.id)}
							<a class="slot waiting" href="/games/baoyu" data-tile={tile.id}>
								<span class="picture"
									><img src="/mahjong/tiles/back.webp" alt="" width="246" height="328" /></span
								>
								<span class="label">Waiting</span>
							</a>
						{:else}
							<button
								type="button"
								class="slot closed"
								aria-label="{family.name}, place {tile.rank}: not yet discovered"
								onclick={nextStep}
							>
								<span class="picture"></span>
								<span class="label" aria-hidden="true">&nbsp;</span>
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/each}

	{#if note}
		<p class="note glass" role="status">{note}</p>
	{/if}
</div>

<style>
	.cabinet {
		max-width: 640px;
		margin: 0 auto;
		padding-bottom: var(--space-xl, 48px);
	}

	.head {
		display: grid;
		gap: 8px;
	}

	.count {
		margin: 0;
		font-weight: var(--weight-medium);
		font-variant-numeric: tabular-nums;
	}

	.complete,
	.empty {
		display: grid;
		gap: 8px;
		justify-items: start;
		margin-top: var(--space-s, 8px);
		padding: var(--space-m);
		border-radius: var(--radius-tile);
		background: var(--glass-body);
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.complete p,
	.empty p {
		margin: 0;
		line-height: 1.55;
	}

	.complete {
		animation: rise 600ms ease both;
	}

	.shelf {
		margin-top: var(--space-l, 32px);
	}

	.shelf-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: var(--space-s, 8px);
	}

	h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	h2 span {
		margin-left: 4px;
		font-family: var(--font-sans);
		font-size: var(--text-body);
		font-weight: var(--weight-regular);
		color: var(--colour-text-muted);
	}

	.shelf-count {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	/*
	 * A felt-lined mahogany tray, scrolling sideways inside its frame when a family is long. The
	 * timber is a picture from tools/make-mahjong-frames.mjs, a different plank for each family:
	 * its corners stay as drawn (26px) and its sides stretch along the grain. The colours are the
	 * felt's own, like the game's tray (board/table.ts), so they don't follow the theme's tokens.
	 */
	.slots {
		--felt: rgb(28 84 58);
		display: flex;
		gap: 8px;
		margin: 0;
		padding: 10px 8px 8px;
		list-style: none;
		border: 15px solid transparent;
		border-image: var(--frame) 78 / 26px stretch;
		border-radius: var(--radius-field);
		background:
			linear-gradient(var(--felt), var(--felt)) padding-box,
			url('/mahjong/frames/felt.webp') 0 0 / 200px padding-box;
		background-blend-mode: multiply, normal;
		box-shadow:
			inset 0 7px 12px rgb(0 0 0 / 0.45),
			inset 5px 0 8px rgb(0 0 0 / 0.22),
			0 10px 22px rgb(0 0 0 / 0.3),
			0 2px 4px rgb(0 0 0 / 0.25);
		color: rgb(250 242 226);
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scroll-padding-inline: 8px;
		scrollbar-width: none;
		overscroll-behavior-x: contain;
	}

	/* Spaced so the next tile peeks out from under the frame: there's more along here. */
	.slots.long {
		gap: 18px;
	}

	:global(:root[data-mode='light']) .slots {
		--felt: rgb(66 122 91);
	}

	.slots::-webkit-scrollbar {
		display: none;
	}

	.slots li {
		flex: none;
		scroll-snap-align: start;
	}

	.slot {
		display: grid;
		grid-template-columns: 100%;
		justify-items: center;
		align-content: start;
		gap: 6px;
		width: 68px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: center;
		text-decoration: none;
		cursor: pointer;
		transition: transform 100ms ease;
	}

	.slot:active {
		transform: scale(0.97);
	}

	/* Every tile the same size, standing on the felt. */
	.picture {
		position: relative;
		display: grid;
		place-items: center;
		width: 68px;
		height: 91px;
		border-radius: 14px;
	}

	.found img,
	.waiting img {
		filter: drop-shadow(0 6px 5px rgb(0 0 0 / 0.45));
	}

	.picture img {
		display: block;
		width: 62px;
		height: auto;
	}

	.label {
		min-height: 1.3em;
		font-size: var(--text-caption);
		line-height: 1.3;
		white-space: nowrap;
		/* A long name (Chrysanthemum) hangs over evenly rather than pushing its tile along. */
		margin-inline: -16px;
	}

	/* Not found yet: a hollow pressed into the felt. */
	.closed .picture::before {
		content: '';
		width: 52px;
		height: 70px;
		border-radius: 8px;
		background: rgb(0 0 0 / 0.2);
		box-shadow:
			inset 0 3px 6px rgb(0 0 0 / 0.5),
			0 1px 0 rgb(255 255 255 / 0.1);
	}

	.waiting .label {
		font-weight: var(--weight-medium);
	}

	/* Just collected: it settles into its place, then a warm glint runs across it, once. */
	.arriving .picture {
		animation: settle 900ms 250ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}

	.arriving .picture::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: linear-gradient(
			115deg,
			transparent 30%,
			rgb(255 228 180 / 0.55) 48%,
			transparent 62%
		);
		background-size: 260% 100%;
		background-position: 120% 0;
		opacity: 0;
		pointer-events: none;
	}

	.arriving.settled .picture::after {
		animation: glint 1100ms ease both;
	}

	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(-28px) scale(1.18);
		}
	}

	@keyframes glint {
		0% {
			opacity: 1;
			background-position: 120% 0;
		}
		100% {
			opacity: 1;
			background-position: -40% 0;
		}
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.arriving .picture,
		.complete {
			animation: fade 300ms ease both;
		}

		.arriving.settled .picture::after {
			animation: none;
		}

		@keyframes fade {
			from {
				opacity: 0;
			}
		}
	}

	.note {
		position: fixed;
		left: 50%;
		bottom: calc(env(safe-area-inset-bottom) + 96px);
		translate: -50% 0;
		z-index: 4;
		margin: 0;
		padding: 12px 18px;
		border-radius: var(--radius-pill);
		max-width: calc(100vw - 40px);
		text-align: center;
		animation: rise 220ms ease both;
	}

	.glass {
		background: color-mix(in srgb, var(--colour-ground) 70%, transparent);
		-webkit-backdrop-filter: blur(20px) saturate(150%);
		backdrop-filter: blur(20px) saturate(150%);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--colour-text) 12%, transparent);
	}
</style>
