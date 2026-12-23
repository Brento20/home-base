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
	import { fade } from 'svelte/transition';
	import { staleDomains } from '#lib/data/client.js';
	import { readBoard, type SavedBoard } from '#lib/features/mahjong/board/saved.js';
	import type { Table, TableState } from '#lib/features/mahjong/board/table.js';
	import type { TreasureCard } from '#lib/features/mahjong/cabinet.server.js';
	import { writeUnsaved } from '#lib/features/mahjong/card.js';
	import { nextGameLine } from '#lib/features/mahjong/day.js';
	import type {
		MahjongAward,
		MahjongCompleted,
		MahjongSession
	} from '#lib/features/mahjong/mahjong.server.js';
	import { TILE_COUNT } from '#lib/features/mahjong/tiles.js';
	import { haptic } from '#lib/ui/haptics.js';
	import BaoyuPostcard from '#lib/features/mahjong/BaoyuPostcard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// What the page opened with. The game then runs on this phone; a later copy of the data
	// (the data layer refreshing behind) doesn't move the tiles under your finger.
	const status = untrack(() => data.status);
	let cards = $state<Record<string, TreasureCard>>(untrack(() => ({ ...data.cards })));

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
	/** The first open fetches the table (about 1 MB); later ones find it on the phone. */
	let loading = $state({ stage: 'fetching' as 'fetching' | 'setting', progress: 0 });
	let live = $state('');
	/** Turned over on this visit: the cabinet then shows it settling into its place. */
	let turnedHere = $state(false);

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
		const response = await fetch('/games/baoyu/play', {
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
		// Until it's through, Today's card knows there's a finish to send (and can send it).
		writeUnsaved({ game: id, flips });
		try {
			const { award, card } = await move<{ award: MahjongCompleted; card: TreasureCard }>({
				op: 'complete',
				game: id,
				flips
			});
			staleDomains(['mahjong']);
			writeUnsaved(null);
			try {
				localStorage.removeItem(backupKey(id));
			} catch {
				// Nothing to tidy.
			}
			cards = { ...cards, [card.id]: card };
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
			if (over) writeUnsaved(null);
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
		turnedHere = true;
		live = `${shown.card.english}, ${shown.card.chinese}, ${shown.card.pinyin}.`;
		if (!shown.award.revealedAt) void saveReveal(shown.award.sessionId).catch(() => {});
	}

	/**
	 * Marks a treasure seen. A challenge waits for this (the postcard can only carry a tile the
	 * server knows is turned over) and, if it didn't go through the first time, asks again.
	 */
	let revealing: { id: string; done: Promise<unknown> } | null = null;
	function saveReveal(id: string) {
		if (revealing?.id === id) return revealing.done;
		const done = move({ op: 'reveal', game: id }).then(() => staleDomains(['mahjong']));
		revealing = { id, done };
		done.catch(() => {
			if (revealing?.done === done) revealing = null;
		});
		return done;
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
		const top = bar.getBoundingClientRect().bottom + (inTreasure ? 16 : 30);
		const bottom = window.innerHeight - footer.getBoundingClientRect().top;
		table.setInsets(Math.round(top), Math.round(bottom));
		band = { top: Math.round(top), bottom: Math.round(bottom) };
		checkNames();
	}
	$effect(() => {
		void inTreasure;
		measure();
	});

	onMount(() => {
		document.documentElement.dataset.game = 'mahjong';
		let closed = false;
		let stopEditor: (() => void) | undefined;
		const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const sizes = new ResizeObserver(measure);
		(async () => {
			const { loadTable } = await import('virtual:mahjong-table');
			const { createTable } = await loadTable((fraction) => (loading.progress = fraction));
			loading = { stage: 'setting', progress: 1 };
			if (closed || !host) return;
			table = await createTable(host, events, { reduceMotion });
			if (closed) return table.destroy();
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
	/** "07 / 42 collected · Flowers, 1 of 4 · 44 flips" */
	const placeLine = $derived.by(() => {
		if (reward?.stage !== 'shown') return '';
		const { card, collected, flips } = reward;
		return [
			`${two(familiar ? TILE_COUNT : collected)} / ${TILE_COUNT} collected`,
			`${card.family}, ${card.rank} of ${card.familySize}`,
			...(flips ? [flipsWord(flips)] : [])
		].join(' · ');
	});
	const treasureTitle = $derived(
		reward?.stage === 'waiting' || reward?.stage === 'shown'
			? familiar
				? 'A familiar treasure'
				: 'A new treasure'
			: null
	);
	/** The band the table is framed in, between the bar and the footer (for the watermark). */
	let band = $state({ top: 0, bottom: 0 });
	let namesLine = $state<HTMLElement>();
	/** Whether "sounds like" has had to go to its own line (always measured with the dot in). */
	function checkNames() {
		const line = namesLine;
		if (!line) return;
		line.classList.remove('wrapped');
		const parts = line.querySelectorAll<HTMLElement>('.keep');
		const [first, last] = [parts[0], parts[parts.length - 1]];
		if (!first || !last) return;
		line.classList.toggle('wrapped', last.offsetTop > first.offsetTop + 2);
	}
	$effect(() => {
		void namesLine;
		checkNames();
	});
	const nextLine = $derived(nextGameLine(status.nextOpening, new Date(), status.zone));

	// A challenge postcard: today's tile and flips, to a friend in a home -------------------------
	const friends = $derived(data.friends);
	let challengeOpen = $state(false);
	let challengeTo = $state<string | null>(null);
	let challengeLine = $state('Your turn.');
	let challengeProblem = $state<string | null>(null);
	let challenging = $state(false);
	let sentTo = $state<string | null>(null);
	let sentTimer: ReturnType<typeof setTimeout> | undefined;

	function openChallenge() {
		challengeTo = friends.find((friend) => friend.id === challengeTo)?.id ?? friends[0]?.id ?? null;
		challengeProblem = null;
		challengeOpen = true;
	}

	async function sendChallenge(event: SubmitEvent) {
		event.preventDefault();
		if (!challengeTo || challenging) return;
		challenging = true;
		challengeProblem = null;
		try {
			if (reward?.stage === 'shown' && !reward.award.revealedAt)
				await saveReveal(reward.award.sessionId);
			await move({ op: 'challenge', friend: challengeTo, line: challengeLine });
			staleDomains(['feed']);
			const name = friends.find((friend) => friend.id === challengeTo)?.name ?? 'them';
			challengeOpen = false;
			sentTo = `Sent to ${name}.`;
			live = sentTo;
			clearTimeout(sentTimer);
			sentTimer = setTimeout(() => (sentTo = null), 2400);
		} catch (failure) {
			challengeProblem = (failure as Error).message || 'That didn’t send.';
		} finally {
			challenging = false;
		}
	}
	// After an older game's treasure, today's game is still to play.
	const todayWaiting = $derived(Boolean(reward?.older) && status.session?.status !== 'complete');
	const slotLabel = (slot: number, state: TableState['slots'][number]) => {
		const where = `Row ${Math.floor(slot / 3) + 1}, tile ${(slot % 3) + 1}`;
		if (state.gone) return `${where}, found`;
		return state.up && state.face ? `${where}, ${state.face}` : `${where}, face down`;
	};
</script>

<svelte:head>
	<title>Baoyu · home base</title>
</svelte:head>

<div class="mahjong">
	<div class="table" bind:this={host}></div>
	<div class="mesh" aria-hidden="true"></div>
	<div class="edge" aria-hidden="true"></div>

	<nav class="bar" aria-label="Baoyu" bind:this={bar}>
		<a class="button-quiet back" href="/"><Icon name="back" size={18} /> Today</a>
		<h1 class="name">
			{#if treasureTitle}{treasureTitle}{:else}<Icon name="tiles" size={20} />Baoyu{/if}
		</h1>
		<a class="round glass" href="/games/baoyu/cabinet" aria-label="The Jade Cabinet"
			><Icon name="cabinet" size={21} /></a
		>
	</nav>
	<p class="status" class:faded={inTreasure} aria-hidden={inTreasure}>{statusLine}</p>
	{#if reward?.stage === 'shown'}
		<!-- The tile's character, large and faint behind it, once it's been turned over. -->
		<div
			class="watermark"
			lang="zh-Hant"
			aria-hidden="true"
			style:--band-top="{band.top}px"
			style:--band-bottom="{band.bottom}px"
			style:--length={[...reward.card.chinese].length}
		>
			{reward.card.chinese}
		</div>
	{/if}

	{#if view.phase === 'loading' && !problem}
		<div class="loader" role="status" aria-live="polite" out:fade={{ duration: 320 }}>
			<span class="loader-tile" aria-hidden="true"></span>
			<p class="loader-name">Baoyu</p>
			<p class="loader-meaning"><span lang="zh-Hant">寶玉</span> · treasured jade</p>
			<span
				class="loader-line"
				class:waiting={loading.stage === 'setting'}
				style:--progress={loading.progress}
				aria-hidden="true"
			></span>
			<p class="loader-stage">
				{loading.stage === 'fetching' ? 'Fetching the tiles…' : 'Setting the table…'}
			</p>
		</div>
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
				<h2 class="english">{card.english}</h2>
				<!-- "sounds like" stays in one piece; if it can't fit beside the name, it moves to its
				     own line and the dot between them goes (checkNames). -->
				<p class="names" bind:this={namesLine}>
					<span class="keep"
						><span lang="zh-Hant">{card.chinese}</span> ·
						<span lang="zh-Latn-pinyin">{card.pinyin}</span></span
					><wbr /><span class="dot" aria-hidden="true">·</span><wbr /><span class="keep sounds"
						>sounds like “{card.soundsLike}”</span
					>
				</p>
				<p class="place">{placeLine}</p>
				<div class="treasure-actions">
					<a class="button-primary story" href="/games/baoyu/cabinet/{card.id}"
						>{familiar ? 'Read again' : 'Discover its story'}</a
					>
					{#if friends.length && !reward.older}
						<button
							type="button"
							class="round-link"
							aria-label="Challenge a friend"
							onclick={openChallenge}><Icon name="send" size={20} /></button
						>
					{/if}
					<a
						class="round-link"
						aria-label="View in Cabinet"
						href="/games/baoyu/cabinet{reward.award.kind === 'new' && turnedHere
							? `?new=${card.id}`
							: ''}"><Icon name="cabinet" size={20} /></a
					>
				</div>
				{#if sentTo}
					<p class="next sent" role="status">{sentTo}</p>
				{:else if todayWaiting}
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
				<h2 class="english">All clear</h2>
				<p class="place">{flipsWord(practice.done)} · just for fun</p>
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

{#if reward?.stage === 'shown'}
	{@const card = reward.card}
	<Sheet open={challengeOpen} title="Challenge a friend" onclose={() => (challengeOpen = false)}>
		<form class="challenge-form" onsubmit={sendChallenge}>
			<div class="preview">
				<BaoyuPostcard
					gameDate={reward.award.gameDate}
					tileId={card.id}
					english={card.english}
					chinese={card.chinese}
					flips={reward.flips ?? status.session?.flips ?? 0}
					line={challengeLine}
					from="You"
				/>
			</div>
			<fieldset class="to">
				<legend class="group-title">Send to</legend>
				<div class="people">
					{#each friends as friend (friend.id)}
						<label class="pick">
							<input
								class="hidden-input"
								type="radio"
								name="friend"
								value={friend.id}
								checked={challengeTo === friend.id}
								onchange={() => (challengeTo = friend.id)}
							/>
							<span class="pick-face" style:--face={friend.colour} aria-hidden="true"
								>{friend.initials}</span
							>
							<span class="pick-name">{friend.name}</span>
							<span class="pick-sub">{friend.played ? 'Played' : 'Not yet'}</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<label class="field">
				<span class="field-label">A line with it</span>
				<input class="field-input" name="line" maxlength="200" bind:value={challengeLine} />
			</label>
			{#if challengeProblem}<p class="field-error" role="alert">{challengeProblem}</p>{/if}
			<button class="button-primary send" disabled={!challengeTo || challenging}>
				<Icon name="send" size={18} />
				{challenging
					? 'Sending…'
					: `Send to ${friends.find((friend) => friend.id === challengeTo)?.name ?? 'a friend'}`}
			</button>
		</form>
	</Sheet>
{/if}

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

	.status {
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

	/* The tile's character, large and faint, behind the treasure once it's turned over. */
	.watermark {
		position: absolute;
		left: 0;
		right: 0;
		top: var(--band-top);
		bottom: var(--band-bottom);
		z-index: 1;
		display: grid;
		place-items: center;
		overflow: hidden;
		font-family: 'Noto Serif TC', 'Songti TC', 'STSong', serif;
		font-size: min(
			calc(86vw / var(--length)),
			calc((100dvh - var(--band-top) - var(--band-bottom)) * 0.9)
		);
		line-height: 1;
		color: var(--colour-accent);
		opacity: 0.08;
		mix-blend-mode: screen;
		pointer-events: none;
		animation: arrive-faint 900ms 150ms ease both;
	}

	:global(:root[data-mode='light']) .watermark {
		mix-blend-mode: multiply;
		opacity: 0.1;
	}

	@keyframes arrive-faint {
		from {
			opacity: 0;
		}
	}

	/* The first open: a quiet card over the table while it's fetched and set out. */
	.loader {
		position: absolute;
		inset: 0;
		z-index: 4;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 6px;
		background: var(--colour-ground);
		text-align: center;
	}

	.loader-tile {
		width: 58px;
		aspect-ratio: 28 / 38;
		margin-bottom: 18px;
		border-radius: 9px;
		background:
			radial-gradient(90% 70% at 30% 22%, rgb(255 255 255 / 0.16), transparent 62%),
			linear-gradient(150deg, #0f7c53, #075c3d 72%);
		box-shadow:
			0 7px 0 -1px #ede2c8,
			0 9px 0 -1px #0b5e3f,
			0 22px 34px -14px rgb(0 0 0 / 0.7);
		animation: breathe 2.4s ease-in-out infinite;
	}

	.loader-name {
		margin: 0;
		font-family: var(--font-display);
		font-size: 28px;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	.loader-meaning,
	.loader-stage {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.loader-line {
		position: relative;
		width: 140px;
		height: 3px;
		margin: 22px 0 6px;
		border-radius: 2px;
		overflow: hidden;
		background: color-mix(in srgb, var(--colour-text) 12%, transparent);
	}

	.loader-line::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: var(--colour-accent);
		transform-origin: left;
		transform: scaleX(var(--progress));
		transition: transform 200ms linear;
	}

	/* Setting the table has no measure: a soft light passes along the line instead. */
	.loader-line.waiting::after {
		opacity: 0.35;
	}

	.loader-line.waiting::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		background: linear-gradient(90deg, transparent, var(--colour-accent), transparent);
		animation: pass 1.4s ease-in-out infinite;
	}

	@keyframes breathe {
		50% {
			transform: translateY(-3px);
		}
	}

	@keyframes pass {
		from {
			translate: -100% 0;
		}
		to {
			translate: 100% 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.loader-tile,
		.loader-line.waiting::before {
			animation: none;
		}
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
		grid-template-columns: minmax(0, 1fr);
		justify-items: center;
		gap: 8px;
		width: 100%;
		text-align: center;
		animation: arrive 380ms ease both;
	}

	.english {
		margin: 0;
		font-family: var(--font-display);
		font-size: 44px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		letter-spacing: -0.03em;
	}

	.names {
		margin: 2px 0 0;
		font-size: 17px;
	}

	/* Each half stays in one piece; wrapped, "sounds like" takes its own line without the dot. */
	.keep {
		white-space: nowrap;
	}

	.sounds {
		color: var(--colour-text-muted);
	}

	.dot {
		margin: 0 0.3em;
	}

	.names:global(.wrapped) .dot {
		display: none;
	}

	.names:global(.wrapped) .sounds {
		display: block;
	}

	.place,
	.next {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.place {
		font-variant-numeric: tabular-nums;
	}

	.again {
		margin-top: -6px;
		font-size: var(--text-small);
	}

	.treasure-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		width: min(100%, 360px);
		margin-top: 6px;
	}

	.story {
		flex: 1;
	}

	.round-link {
		flex: none;
		display: grid;
		place-items: center;
		width: 50px;
		height: 50px;
		border-radius: 50%;
		color: var(--colour-text);
		background: color-mix(in srgb, var(--colour-text) 9%, transparent);
	}

	button.round-link {
		border: 0;
		cursor: pointer;
	}

	.sent {
		color: var(--colour-accent);
	}

	/* The challenge sheet, a match for Letterbox's. */
	.challenge-form {
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
		margin: 0;
	}

	.preview {
		display: flex;
		justify-content: center;
		padding: 6px 0 4px;
	}

	.to {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	.to .group-title {
		margin-left: 0;
		padding: 0;
	}

	.people {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.pick {
		display: flex;
		flex: none;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		width: 72px;
		cursor: pointer;
	}

	.pick-face {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: var(--face);
		color: #1d1606;
		font-weight: var(--weight-strong);
		transition: box-shadow var(--duration-quick) var(--ease-out);
	}

	.pick:has(input:checked) .pick-face {
		box-shadow:
			0 0 0 2.5px var(--colour-ground),
			0 0 0 4.5px var(--colour-accent);
	}

	.pick:has(input:focus-visible) .pick-face {
		outline: 2px solid var(--colour-accent);
		outline-offset: 4px;
	}

	.pick-name {
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
	}

	.pick-sub {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.send {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.treasure,
		.turn {
			animation-name: fade;
		}

		@keyframes fade {
			from {
				opacity: 0;
			}
		}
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
