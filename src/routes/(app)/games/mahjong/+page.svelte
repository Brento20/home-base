<script lang="ts">
	/**
	 * Mahjong: one game a day, three rounds of six pairs, and a jade treasure for finishing.
	 * The table (board/table.ts, three.js and Rapier) loads only here. This page keeps the score:
	 * it starts the game on the server at your first touch (never just for opening the page),
	 * saves the table as you go (and on this phone, in case the network drops), finishes it,
	 * and turns the treasure over. Coming back picks up the exact table you left.
	 *
	 * The last pair becomes the reward: as it lifts, the game is finished on the server (which
	 * draws the treasure, once) while the table dims and a single face-down tile settles in the
	 * middle. "Turn the tile" (or a tap on it) turns it over. The treasure is yours from the
	 * moment it's drawn; turning it only marks it seen.
	 *
	 * The tab bar steps aside here (TabBar.svelte). The bar and footer keep their room, and the
	 * table is framed between them (setInsets).
	 */
	import { onMount, untrack } from 'svelte';
	import { staleDomains } from '#lib/data/client.js';
	import { readBoard, type SavedBoard } from '#lib/features/mahjong/board/saved.js';
	import type { Table, TableState } from '#lib/features/mahjong/board/table.js';
	import type { TreasureCard } from '#lib/features/mahjong/cabinet.server.js';
	import { nextGameLine } from '#lib/features/mahjong/day.js';
	import type {
		MahjongAward,
		MahjongCompleted,
		MahjongSession
	} from '#lib/features/mahjong/mahjong.server.js';
	import { FAMILIES, TILES, TILE_COUNT } from '#lib/features/mahjong/tiles.js';
	import { haptic } from '#lib/ui/haptics.js';
	import Icon from '#lib/ui/Icon.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// What the page opened with. The game then runs on this phone; a later copy of the data
	// (the data layer refreshing behind) doesn't move the tiles under your finger.
	const status = untrack(() => data.status);
	let cards = $state<Record<string, TreasureCard>>(untrack(() => ({ ...data.cards })));
	let owned = $state(new Set(untrack(() => data.owned)));
	let unseen = $state(new Set(untrack(() => data.status.unseen.map((award) => award.tileId))));

	let host = $state<HTMLDivElement>();
	let bar = $state<HTMLElement>();
	let footer = $state<HTMLElement>();
	let table: Table | null = null;
	let view = $state<TableState>({
		phase: 'loading',
		round: 1,
		flips: 0,
		washed: 0,
		hint: '',
		slots: []
	});
	let problem = $state<string | null>(null);
	let live = $state('');
	let cabinetOpen = $state(false);

	/** The game on the table: today's, or yesterday's still unfinished after 2am. */
	let game = $state<{ id: string | null; date: string; older: boolean }>({
		id: null,
		date: untrack(() => data.status.gameDate),
		older: false
	});

	/**
	 * The reward, once a game's done: being saved (the treasure drawn), not saved yet (Retry),
	 * drawn but still face down, or turned over.
	 */
	type Reward =
		| { stage: 'saving' | 'failed'; flips: number; older: boolean; message?: string }
		| {
				stage: 'waiting' | 'shown';
				award: MahjongAward;
				card: TreasureCard;
				collected: number;
				flips: number | null;
				older: boolean;
		  };
	let reward = $state<Reward | null>(null);
	/**
	 * Another game after today's treasure, just for fun: nothing is saved or drawn, and today's
	 * treasure waits to be shown again (`kept`).
	 */
	let practice = $state<{
		kept: Extract<Reward, { card: TreasureCard }>;
		done: number | null;
	} | null>(null);

	// Saving -----------------------------------------------------------------------------------------
	interface Pending {
		board: SavedBoard;
		flips: number;
	}
	let pending: Pending | null = null;
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let starting: Promise<string | null> | null = null;
	const backupKey = (id: string) => `hb-mahjong:${id}`;

	async function move<T>(body: Record<string, unknown>, keepalive = false): Promise<T> {
		const response = await fetch('/games/mahjong/play', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
			keepalive
		});
		if (!response.ok) {
			const message = await response
				.json()
				.then((answer: { message?: string }) => answer.message)
				.catch(() => null);
			throw Object.assign(new Error(message ?? 'That didn’t go through'), {
				status: response.status
			});
		}
		return response.json() as Promise<T>;
	}

	/** Starts today's game on the server, once, at the first touch. */
	function ensureStarted(): Promise<string | null> {
		if (game.id) return Promise.resolve(game.id);
		starting ??= move<{ session: MahjongSession }>({ op: 'start' })
			.then(({ session }) => {
				game = { id: session.id, date: session.gameDate, older: false };
				staleDomains(['mahjong']);
				// Another phone got there first and has played some: carry on from its table.
				if (session.flips > (pending?.flips ?? view.flips) && session.board) {
					pending = null;
					void loadSession(session);
				}
				return session.id;
			})
			.catch(() => {
				starting = null;
				return null;
			});
		return starting;
	}

	function backup(id: string, value: Pending) {
		try {
			localStorage.setItem(backupKey(id), JSON.stringify(value));
		} catch {
			// Private browsing or full: the server's copy is enough.
		}
	}

	function queueSave(board: SavedBoard, flips: number) {
		pending = { board, flips };
		if (game.id) backup(game.id, pending);
		clearTimeout(saveTimer);
		saveTimer = setTimeout(() => void flush(), 500);
	}

	async function flush(keepalive = false) {
		clearTimeout(saveTimer);
		const next = pending;
		if (!next) return true;
		const id = game.id ?? (keepalive ? null : await ensureStarted());
		if (!id) return false;
		backup(id, next);
		try {
			await move(
				{ op: 'save', game: id, round: next.board.round, flips: next.flips, board: next.board },
				keepalive
			);
			if (pending === next) pending = null;
			staleDomains(['mahjong']);
			return true;
		} catch {
			// Kept on this phone (backup); the next save carries it.
			return false;
		}
	}

	// The table's events -----------------------------------------------------------------------------
	const events = {
		change: (state: TableState) => (view = state),
		touched: () => !practice && void ensureStarted(),
		save: (board: SavedBoard, flips: number) => !practice && queueSave(board, flips),
		finished: (flips: number) => {
			if (practice) practice = { ...practice, done: flips };
			else void finish(flips);
		},
		announce: (text: string) => (live = text),
		treasureTap: () => void turn()
	};

	/**
	 * Finishes the game on the server, which draws its treasure (or returns the one already drawn:
	 * asking again never draws twice). Kept on the phone until it's through, so a lost answer is
	 * simply asked again.
	 */
	async function finish(flips: number) {
		const older = game.older;
		reward = { stage: 'saving', flips, older };
		await flush();
		const id = game.id ?? (await ensureStarted());
		if (!id) {
			reward = { stage: 'failed', flips, older };
			return;
		}
		try {
			const { award, card } = await move<{ award: MahjongCompleted; card: TreasureCard }>({
				op: 'complete',
				game: id,
				flips
			});
			staleDomains(['mahjong']);
			try {
				localStorage.removeItem(backupKey(id));
			} catch {
				// Nothing to tidy.
			}
			cards = { ...cards, [card.id]: card };
			if (award.kind === 'new') owned = new Set([...owned, award.tileId]);
			unseen = new Set([...unseen, award.tileId]);
			await table?.setTreasureFace(card.face);
			reward = {
				stage: 'waiting',
				award,
				card,
				collected: award.collected,
				flips: award.flips,
				older
			};
			live = `${award.kind === 'new' ? 'A new treasure' : 'A familiar treasure'} is waiting. Turn the tile to see it.`;
		} catch (failure) {
			const over = (failure as { status?: number }).status === 409;
			reward = {
				stage: 'failed',
				flips,
				older,
				message: over ? 'This game can’t be finished any more.' : undefined
			};
		}
	}

	/** Turns the treasure over, and marks it seen. */
	async function turn() {
		if (reward?.stage !== 'waiting' || !table) return;
		const shown = reward;
		await table.turnTreasure();
		if (reward !== shown) return;
		haptic();
		reward = { ...shown, stage: 'shown' };
		live = `${shown.card.english}, ${shown.card.chinese}, ${shown.card.pinyin}.`;
		unseen = new Set([...unseen].filter((id) => id !== shown.award.tileId));
		if (!shown.award.revealedAt) {
			move({ op: 'reveal', game: shown.award.sessionId }).then(
				() => staleDomains(['mahjong']),
				() => {}
			);
		}
	}

	/** A treasure already drawn: face down if it hasn't been turned over yet, otherwise face up. */
	async function present(
		award: MahjongAward,
		collected: number,
		flips: number | null,
		older: boolean
	) {
		const card = cards[award.tileId];
		if (!table || !card) return;
		game = { id: award.sessionId, date: award.gameDate, older };
		if (award.revealedAt) {
			reward = { stage: 'shown', award, card, collected, flips, older };
			await table.showTreasure(card.face);
		} else {
			reward = { stage: 'waiting', award, card, collected, flips, older };
			await table.setTreasureFace(card.face);
			await table.presentTreasure();
		}
	}

	/** A game from the server, with this phone's copy if it's further along. */
	async function loadSession(session: MahjongSession, older = false) {
		game = { id: session.id, date: session.gameDate, older };
		let board = readBoard(session.board);
		let flips = session.flips;
		try {
			const kept = JSON.parse(
				localStorage.getItem(backupKey(session.id)) ?? 'null'
			) as Pending | null;
			const keptBoard = kept && readBoard(kept.board);
			if (kept && keptBoard && kept.flips > flips) {
				board = keptBoard;
				flips = kept.flips;
				queueSave(keptBoard, flips);
			}
		} catch {
			// A broken copy on the phone: the server's will do.
		}
		reward = null;
		problem = null;
		await table?.load(board, flips);
	}

	/** Another game after today's treasure is collected, just for fun. */
	async function playAgain() {
		const kept = reward?.stage === 'shown' ? reward : practice?.kept;
		if (!kept) return;
		practice = { kept, done: null };
		reward = null;
		live = 'A game just for fun. No treasure this time.';
		await table?.load(null, 0, { reward: false });
	}

	/** Back from a game for fun to today's treasure. */
	async function backToTreasure() {
		if (!practice) return;
		const kept = practice.kept;
		practice = null;
		reward = kept;
		await table?.showTreasure(kept.card.face);
	}

	/** Sets out today's game (putting yesterday's unfinished board away, if that's on the table). */
	async function playToday() {
		const old = game.older && reward === null ? game.id : null;
		reward = null;
		game = { id: null, date: status.gameDate, older: false };
		starting = null;
		pending = null;
		if (old) await move({ op: 'retire', game: old }).catch(() => {});
		staleDomains(['mahjong']);
		const today = status.session;
		if (today?.status === 'playing') await loadSession(today);
		else await table?.load(null, 0);
	}

	/** What to show first: a treasure not yet turned over, yesterday's game, then today's. */
	async function begin() {
		const today = status.session;
		const waiting = status.unseen.find((award) => award.sessionId !== today?.id);
		if (waiting) return present(waiting, status.collected, null, today?.status !== 'complete');
		if (status.olderSession && (!today || today.status !== 'complete'))
			return loadSession(status.olderSession, true);
		if (today?.status === 'complete' && status.award)
			return present(status.award, status.collected, today.flips, false);
		if (today?.status === 'playing') return loadSession(today);
		await table?.load(null, 0);
	}

	// The page ---------------------------------------------------------------------------------------
	const inTreasure = $derived(
		reward !== null || (!practice && (view.phase === 'finished' || view.phase === 'treasure'))
	);

	function measure() {
		if (!table || !bar || !footer) return;
		// Room for the round line under the bar, or "A new treasure" over the treasure.
		const top = bar.getBoundingClientRect().bottom + (inTreasure ? 52 : 30);
		const bottom = window.innerHeight - footer.getBoundingClientRect().top;
		table.setInsets(Math.round(top), Math.round(bottom));
	}
	$effect(() => {
		void inTreasure;
		measure();
	});

	onMount(() => {
		document.documentElement.dataset.game = 'mahjong';
		// Back from a story's "View in Cabinet": open on the cabinet.
		if (location.hash === '#cabinet') {
			history.replaceState(history.state, '', location.pathname);
			cabinetOpen = true;
		}
		let closed = false;
		let stopEditor: (() => void) | undefined;
		const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const sizes = new ResizeObserver(measure);
		(async () => {
			const { loadTable } = await import('virtual:mahjong-table');
			const { createTable } = await loadTable();
			if (closed || !host) return;
			table = await createTable(host, events, { reduceMotion });
			if (closed) return table.destroy();
			if (cabinetOpen) table.pause();
			if (bar) sizes.observe(bar);
			if (footer) sizes.observe(footer);
			measure();
			await begin();
		})().catch((failure) => {
			if (closed) return;
			console.error('[mahjong]', failure);
			problem = 'This phone couldn’t set the table. Try closing other apps, then open it again.';
		});
		const leaving = () => void flush(true);
		const hidden = () => document.visibilityState === 'hidden' && leaving();
		addEventListener('pagehide', leaving);
		document.addEventListener('visibilitychange', hidden);
		// The material editor, in development only: long-press the title. Production builds drop
		// this whole branch, so neither the editor nor lil-gui ships.
		let unpressAll = () => {};
		if (import.meta.env.DEV) {
			let pressTimer: ReturnType<typeof setTimeout> | undefined;
			const title = document.querySelector('.mahjong .name');
			const press = () => {
				pressTimer = setTimeout(async () => {
					if (!table || stopEditor) return;
					const { openEditor } = await import('#lib/features/mahjong/board/editor.js');
					stopEditor = openEditor(table);
				}, 650);
			};
			const unpress = () => clearTimeout(pressTimer);
			title?.addEventListener('pointerdown', press);
			title?.addEventListener('pointerup', unpress);
			title?.addEventListener('pointerleave', unpress);
			unpressAll = () => {
				title?.removeEventListener('pointerdown', press);
				title?.removeEventListener('pointerup', unpress);
				title?.removeEventListener('pointerleave', unpress);
			};
		}
		return () => {
			closed = true;
			void flush(true);
			sizes.disconnect();
			removeEventListener('pagehide', leaving);
			document.removeEventListener('visibilitychange', hidden);
			unpressAll();
			stopEditor?.();
			table?.destroy();
			table = null;
			delete document.documentElement.dataset.game;
		};
	});

	function openCabinet() {
		cabinetOpen = true;
		table?.pause();
	}
	function closeCabinet() {
		cabinetOpen = false;
		table?.resume();
	}

	const flipsWord = (n: number) => `${n} ${n === 1 ? 'flip' : 'flips'}`;
	const two = (n: number) => String(n).padStart(2, '0');
	const statusLine = $derived(
		view.phase === 'loading'
			? ''
			: `${practice ? 'Just for fun · ' : game.older ? 'Yesterday’s game · ' : ''}Round ${view.round} of 3 · ${flipsWord(view.flips)}`
	);
	const washing = $derived(!inTreasure && (view.phase === 'wash' || view.phase === 'drop'));
	const hintLine = $derived(washing && view.washed >= 1 ? 'Ready when you are.' : view.hint);
	const familiar = $derived(
		(reward?.stage === 'waiting' || reward?.stage === 'shown') && reward.award.kind === 'familiar'
	);
	const nextLine = $derived(nextGameLine(status.nextOpening, new Date(), status.zone));
	// After an older game's treasure, today's game is still to play.
	const todayWaiting = $derived(Boolean(reward?.older) && status.session?.status !== 'complete');
	const slotLabel = (slot: number, state: TableState['slots'][number]) => {
		const where = `Row ${Math.floor(slot / 3) + 1}, tile ${(slot % 3) + 1}`;
		if (state.gone) return `${where}, found`;
		return state.up && state.face ? `${where}, ${state.face}` : `${where}, face down`;
	};
</script>

<svelte:head>
	<title>Mahjong · home base</title>
</svelte:head>

<div class="mahjong">
	<div class="table" bind:this={host}></div>
	<div class="mesh" aria-hidden="true"></div>
	<div class="edge" aria-hidden="true"></div>

	<nav class="bar" aria-label="Mahjong" bind:this={bar}>
		<a class="button-quiet back" href="/"><Icon name="back" size={18} /> Today</a>
		<h1 class="name"><Icon name="tiles" size={20} />Mahjong</h1>
		<button type="button" class="round glass" aria-label="Your cabinet" onclick={openCabinet}
			><Icon name="cabinet" size={21} /></button
		>
	</nav>
	<p class="status" class:faded={inTreasure} aria-hidden={inTreasure}>{statusLine}</p>
	{#if reward?.stage === 'waiting' || reward?.stage === 'shown'}
		<h2 class="treasure-title">{familiar ? 'A familiar treasure' : 'A new treasure'}</h2>
	{/if}

	{#if view.phase === 'loading' && !problem}
		<p class="loading">Setting the table…</p>
	{/if}

	{#if view.phase === 'play' && view.slots.length}
		<!-- The tiles as buttons, for keyboards and screen readers: the same moves as a tap. -->
		<div class="visually-hidden" role="group" aria-label="Tiles">
			{#each view.slots as slot, index (index)}
				<button type="button" disabled={slot.gone || slot.up} onclick={() => table?.pickSlot(index)}
					>{slotLabel(index, slot)}</button
				>
			{/each}
		</div>
	{/if}
	<p class="visually-hidden" role="status">{live}</p>

	<footer class="footer" bind:this={footer}>
		{#if problem}
			<p class="problem" role="alert">{problem}</p>
			<button type="button" class="button-secondary" onclick={() => location.reload()}
				>Try again</button
			>
		{:else if reward?.stage === 'saving'}
			<p class="quiet" role="status">Saving your game…</p>
		{:else if reward?.stage === 'failed'}
			<p class="problem" role="alert">{reward.message ?? 'Couldn’t save your game'}</p>
			{#if !reward.message}
				<button
					type="button"
					class="button-primary"
					onclick={() => reward?.stage === 'failed' && finish(reward.flips)}>Retry</button
				>
			{/if}
		{:else if reward?.stage === 'waiting'}
			<button type="button" class="button-primary turn" onclick={turn}>Turn the tile</button>
		{:else if reward?.stage === 'shown'}
			{@const card = reward.card}
			<div class="treasure">
				<p class="treasure-name">
					<strong class="english">{card.english}</strong>
					<span class="chinese"
						><span lang="zh-Hant">{card.chinese}</span> ·
						<span lang="zh-Latn-pinyin">{card.pinyin}</span></span
					>
					<span class="sounds">Sounds like “{card.soundsLike}”</span>
				</p>
				<p class="treasure-place">
					<span>{card.family} · {card.rank} of {card.familySize}</span>
					<span class="count"
						>{two(familiar ? TILE_COUNT : reward.collected)} / {TILE_COUNT} treasures collected</span
					>
					{#if reward.flips}<span class="flips">{flipsWord(reward.flips)}</span>{/if}
				</p>
				<div class="treasure-actions">
					<a class="button-primary" href="/games/mahjong/cabinet/{card.id}"
						>{familiar ? 'Read again' : 'Discover its story'}</a
					>
					<button type="button" class="button-quiet" onclick={openCabinet}>View in Cabinet</button>
				</div>
				{#if todayWaiting}
					<button type="button" class="button-secondary" onclick={playToday}
						>Play today’s game</button
					>
				{:else}
					<p class="next">{nextLine}</p>
					{#if !reward.older}
						<button type="button" class="button-quiet again" onclick={playAgain}
							>Play again, just for fun</button
						>
					{/if}
				{/if}
			</div>
		{:else if practice?.done}
			<div class="treasure">
				<p class="treasure-name"><strong class="english">All clear</strong></p>
				<p class="treasure-place">{flipsWord(practice.done)} · just for fun</p>
				<div class="treasure-actions">
					<button type="button" class="button-primary" onclick={playAgain}>Play again</button>
					<button type="button" class="button-quiet" onclick={backToTreasure}
						>Today’s treasure</button
					>
				</div>
			</div>
		{:else if !inTreasure}
			<p class="hint">{hintLine}</p>
			{#if washing}
				<div class="meter" aria-hidden="true"><i style:width="{view.washed * 100}%"></i></div>
				<div class="actions">
					{#if view.washed >= 1}
						<button type="button" class="button-primary" onclick={() => table?.deal()}>Deal</button>
					{:else}
						<button
							type="button"
							class="button-secondary"
							disabled={view.phase !== 'wash'}
							onclick={() => table?.shuffle()}>Shuffle</button
						>
					{/if}
				</div>
			{/if}
			{#if practice && !practice.done}
				<button type="button" class="button-quiet later" onclick={backToTreasure}
					>Back to today’s treasure</button
				>
			{:else if game.older && view.phase !== 'loading'}
				<button type="button" class="button-quiet later" onclick={playToday}
					>Put it away and play today’s</button
				>
			{/if}
		{/if}
	</footer>
</div>

<Sheet open={cabinetOpen} title="Your cabinet" onclose={closeCabinet}>
	<p class="cabinet-count">{two(owned.size)} / {TILE_COUNT} treasures collected</p>
	{#each FAMILIES as family (family.name)}
		<section class="shelf" aria-labelledby="shelf-{family.name}">
			<h3 id="shelf-{family.name}" class="group-title">
				{family.name} <span lang="zh-Hant">{family.chinese}</span>
			</h3>
			<ul class="shelf-tiles" style:--columns={family.size === 4 ? 4 : 3}>
				{#each TILES.filter((tile) => tile.family === family.name) as tile (tile.id)}
					{@const card = cards[tile.id]}
					<li class:found={owned.has(tile.id) && !unseen.has(tile.id)}>
						{#if owned.has(tile.id) && unseen.has(tile.id)}
							<span class="shelf-chinese" aria-hidden="true">·</span>
							<span class="shelf-english">A treasure is waiting</span>
						{:else if owned.has(tile.id) && card}
							<a class="shelf-link" href="/games/mahjong/cabinet/{tile.id}">
								<span class="shelf-chinese" lang="zh-Hant">{card.chinese}</span>
								<span class="shelf-english">{card.english}</span>
							</a>
						{:else}
							<span class="shelf-chinese" aria-hidden="true">·</span>
							<span class="shelf-english">Not yet found</span>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	{#if owned.size === 0}
		<p class="cabinet-soon">Complete a game to uncover your first treasure.</p>
	{/if}
</Sheet>

<style>
	.mahjong {
		position: fixed;
		inset: 0;
		z-index: 2;
		overflow: hidden;
		background: var(--colour-ground);
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}

	.table {
		position: absolute;
		inset: 0;
	}

	.table :global(.mahjong-canvas) {
		display: block;
		width: 100%;
		height: 100%;
		outline: none;
	}

	/* The app's own glows drift over the table, and its ground swallows the table's edge. */
	.mesh {
		position: absolute;
		inset: -20%;
		pointer-events: none;
		background: var(--mesh-one), var(--mesh-two), var(--mesh-three);
		mix-blend-mode: screen;
		opacity: 0.42;
	}

	:global(:root[data-mode='light']) .mesh {
		mix-blend-mode: multiply;
		opacity: 0.3;
	}

	.edge {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background:
			radial-gradient(
				78% 56% at 50% 50%,
				transparent 52%,
				color-mix(in srgb, var(--colour-ground) 70%, transparent) 82%,
				var(--colour-ground) 100%
			),
			linear-gradient(var(--colour-ground), transparent 16%, transparent 80%, var(--colour-ground));
	}

	.bar {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		padding: calc(env(safe-area-inset-top) + 10px) 14px 0;
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 8px;
		z-index: 3;
	}

	.back {
		justify-self: start;
	}

	.name {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-family: var(--font-display);
		font-size: 21px;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		-webkit-touch-callout: none;
	}

	.name :global(svg) {
		color: var(--colour-accent);
	}

	.round {
		justify-self: end;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border: 0;
		border-radius: 50%;
		color: var(--colour-text);
		cursor: pointer;
	}

	.glass {
		background: color-mix(in srgb, var(--colour-ground) 56%, transparent);
		-webkit-backdrop-filter: blur(24px) saturate(150%);
		backdrop-filter: blur(24px) saturate(150%);
		box-shadow: 0 0 0 1.25px color-mix(in srgb, var(--colour-text) 14%, transparent);
	}

	.status,
	.treasure-title {
		position: absolute;
		left: 0;
		right: 0;
		top: calc(env(safe-area-inset-top) + 64px);
		margin: 0;
		text-align: center;
		z-index: 3;
		pointer-events: none;
	}

	.status {
		font-size: var(--text-small);
		font-weight: var(--weight-medium, 500);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
		transition: opacity 600ms ease;
	}

	/* The counters fade as the last pair lifts. */
	.status.faded {
		opacity: 0;
	}

	.treasure-title {
		font-family: var(--font-display);
		font-size: 22px;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		animation: arrive 500ms ease both;
	}

	.loading {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
		color: var(--colour-text-muted);
		pointer-events: none;
	}

	/* The footer keeps its room (the table is framed above it), whatever it holds. */
	.footer {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		min-height: 150px;
		box-sizing: border-box;
		padding: 0 22px calc(env(safe-area-inset-bottom) + 22px);
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		align-items: center;
		gap: 12px;
		z-index: 3;
		pointer-events: none;
	}

	.footer > :global(*) {
		pointer-events: auto;
	}

	.hint {
		margin: 0;
		min-height: 1.4em;
		font-weight: var(--weight-medium, 500);
		text-align: center;
		pointer-events: none;
	}

	.quiet {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.meter {
		width: 150px;
		height: 5px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--colour-text) 14%, transparent);
		overflow: hidden;
		pointer-events: none;
	}

	.meter i {
		display: block;
		height: 100%;
		border-radius: 3px;
		background: var(--colour-accent);
		transition: width 120ms linear;
	}

	.actions {
		display: flex;
		gap: 10px;
		min-height: 50px;
	}

	.actions button,
	.turn {
		min-width: 150px;
	}

	.turn {
		animation: arrive 400ms 300ms ease both;
	}

	.later {
		font-size: var(--text-small);
	}

	.problem {
		margin: 0;
		text-align: center;
	}

	/* The words come in once the face has turned. */
	.treasure {
		display: grid;
		justify-items: center;
		gap: 10px;
		text-align: center;
		animation: arrive 380ms ease both;
	}

	.treasure-name,
	.treasure-place {
		display: grid;
		justify-items: center;
		gap: 2px;
		margin: 0;
	}

	.english {
		font-family: var(--font-display);
		font-size: 26px;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	.chinese {
		font-size: 17px;
	}

	.sounds,
	.treasure-place,
	.next {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.treasure-place {
		font-variant-numeric: tabular-nums;
	}

	.count {
		color: var(--colour-text);
		font-weight: var(--weight-medium, 500);
	}

	.flips {
		opacity: 0.8;
	}

	.again {
		margin-top: -6px;
		font-size: var(--text-small);
	}

	.treasure-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 6px 10px;
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.treasure,
		.turn,
		.treasure-title {
			animation-name: fade;
		}

		@keyframes fade {
			from {
				opacity: 0;
			}
		}
	}

	.cabinet-count,
	.cabinet-soon {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.cabinet-soon {
		margin: var(--space-m) 0 0;
		font-size: var(--text-small);
	}

	.shelf + .shelf {
		margin-top: var(--space-m);
	}

	.shelf-tiles {
		display: grid;
		grid-template-columns: repeat(var(--columns), 1fr);
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.shelf-tiles li,
	.shelf-link {
		display: grid;
		justify-items: center;
		gap: 2px;
		text-align: center;
	}

	.shelf-tiles li {
		padding: 10px 6px;
		border-radius: 14px;
		background: color-mix(in srgb, var(--colour-text) 6%, transparent);
		color: var(--colour-text-muted);
	}

	.shelf-tiles li.found {
		background: color-mix(in srgb, var(--colour-accent) 14%, transparent);
		color: var(--colour-text);
	}

	.shelf-link {
		color: inherit;
		text-decoration: none;
	}

	.shelf-chinese {
		font-size: 22px;
		line-height: 1.2;
	}

	.shelf-english {
		font-size: 12px;
	}

	:global(html[data-game] .edge-fade.bottom) {
		display: none;
	}

	:global(.mahjong-editor.root) {
		position: fixed !important;
		top: calc(env(safe-area-inset-top) + 64px);
		right: 8px;
		z-index: 20;
		max-height: calc(100vh - 150px);
		overflow: auto;
		touch-action: pan-y;
	}
</style>
