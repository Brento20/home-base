<script lang="ts">
	/**
	 * Bin Chicken: thirty seconds as an ibis at somebody else's picnic. Three goes a day, the best
	 * one counts, and whoever's in front at home picks where tomorrow's picnic is. After that, as
	 * many goes as you like for fun. The game is its own file (game/engine.ts, canvas and sound),
	 * loaded only here; this page has the words, the clock and the scores.
	 *
	 * A go is used up on the server as it starts (play/+server.ts), so walking out halfway keeps
	 * whatever was in the bin. Until its score is through, this phone keeps it (phone.ts) and
	 * sends it again next time. Putting the phone down only pauses it.
	 *
	 * The picnic fills the whole screen, behind the clock too. While he's playing there's only the
	 * time, the money and a pause button: leaving is on the pause card, so a stray thumb can't cost
	 * a go. The results are an ordinary page, with the ordinary header, already there behind the
	 * picnic: when time's up it's lifted away like scenery, and lowered again for the next go.
	 *
	 * With a `challenge` it's a friend's picnic instead, from their postcard: three goes of its own,
	 * nothing to do with the day's.
	 */
	import { onMount, tick } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { savedOnThisPhone, staleDomains } from '#lib/data/client.js';
	import ChallengeSheet from '#lib/features/friends/ChallengeSheet.svelte';
	import { bestOf, canChallenge, dayAfter, finished, withFinished } from './day.js';
	import type { Challenge, Day, Go } from './day.js';
	import DayBoard from './DayBoard.svelte';
	import type { PicnicGame } from './game/engine.js';
	import { keep, loadKept, readKept, type Unsent } from './phone.js';
	import { GO_SECONDS, GOES, picnicFor, type Tally } from './picnic.js';
	import { PLACES, type PlaceId } from './places.js';
	import PicnicPostcard from './PicnicPostcard.svelte';
	import Results from './Results.svelte';
	import StampAlbum from './StampAlbum.svelte';
	import StartCard from './StartCard.svelte';
	import { puzzleDay } from '#lib/features/letterbox/game.js';
	import Icon from '#lib/ui/Icon.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import type { Profile } from '#lib/types.js';

	interface Props {
		day: Day;
		me: string;
		people: Profile[];
		/** Who a challenge postcard can reach. */
		friends?: { id: string; name: string; initials: string; colour: string }[];
		challenge?: Challenge | null;
	}
	let { day: loaded, me, people, friends = [], challenge = null }: Props = $props();

	/** How long "Time's up!" stays up before the picnic goes, in ms. */
	const A_MOMENT = 1100;
	/** How long the picnic takes to go up, and to come down again (the same in the styles). */
	const LIFT = 680;
	const LOWER = 480;
	const calm = $derived(prefersReducedMotion.current);
	/** The results wait where they are until the picnic's come down over them. */
	const stay = (_results: Element) => ({ duration: calm ? 0 : LOWER });

	const nameOf = (id: string) =>
		people.find((person) => person.id === id)?.displayName ?? 'Someone';

	let canvas = $state<HTMLCanvasElement>();
	let card = $state<HTMLElement>();
	let game = $state.raw<PicnicGame | null>(null);
	let problem = $state(false);
	let closed = false;

	// The day ---------------------------------------------------------------------------------------
	/** As the page loaded it, or as the last move left it, whichever's newer. */
	let day = $derived(loaded);
	let visit = $derived(challenge);
	const picnic = $derived(picnicFor((visit ?? day).date, (visit ?? day).place));
	/** The goes had at this picnic. */
	const goes = $derived((visit ?? day).goes);

	/** `ending` is time up, with the picnic still there. */
	let screen = $state<'start' | 'playing' | 'paused' | 'ending' | 'results'>('start');
	const playing = $derived(['playing', 'paused', 'ending'].includes(screen));
	/** The picnic's all the way up, out of sight of the results. */
	let lifted = $state(false);
	$effect(() => {
		if (screen !== 'results') return;
		const timer = setTimeout(() => (lifted = true), calm ? 0 : LIFT);
		return () => {
			clearTimeout(timer);
			lifted = false;
		};
	});
	let sheet = $state<'scores' | 'stamps' | 'challenge' | null>(null);
	let trouble = $state<string | null>(null);

	/** One move, as you (play/+server.ts). A refusal carries its status and its words. */
	async function move<T>(body: Record<string, unknown>, keepalive = false): Promise<T> {
		const response = await fetch('/games/bin-chicken/play', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
			keepalive
		});
		if (response.ok) return response.json() as Promise<T>;
		const { message } = (await response.json().catch(() => ({}))) as { message?: string };
		throw Object.assign(new Error(message ?? 'That didn’t go through.'), {
			status: response.status
		});
	}
	const statusOf = (failure: unknown) => (failure as { status?: number }).status ?? 0;

	/** The day as a move left it: here, and wherever else it's shown. */
	function settle(next: Day) {
		day = next;
		savedOnThisPhone(['binchicken']);
		void staleDomains(visit ? ['binchicken', 'feed'] : ['binchicken']);
	}
	async function freshen() {
		try {
			settle((await move<{ day: Day }>({ op: 'day' })).day);
		} catch {
			// Still what it was.
		}
	}

	// Sets the picnic out: the first one, and again if the day or the place changes.
	let laid = '';
	$effect(() => {
		const { date, place } = picnic;
		if (!game || screen !== 'start' || laid === `${date} ${place}`) return;
		laid = `${date} ${place}`;
		game.show(picnic);
	});

	/** After 2am there's a new picnic. */
	async function newDay() {
		if (visit || puzzleDay() === day.date || playing) return false;
		await freshen();
		screen = 'start';
		return true;
	}

	// A go ------------------------------------------------------------------------------------------
	let kept = $state.raw(readKept(null));
	let left = $state(GO_SECONDS);
	let dollars = $state(0);
	let starting = $state(false);
	let saved = $state<'yes' | 'saving' | 'no'>('yes');
	/** The go being had, or null for one that's just for fun. */
	let current: Go | null = null;
	/** The same, for the pause card. */
	let counts = $state(false);
	/** The go just had, for the results. */
	let last = $state.raw<{
		picnic: typeof picnic;
		go: Tally;
		forFun: boolean;
		newStamp: boolean;
	} | null>(null);

	function remember(change: Partial<typeof kept>) {
		kept = { ...kept, ...change };
		keep(me, kept);
	}

	function begin(go: Go | null) {
		if (closed) return;
		current = go;
		counts = go !== null;
		laid = '';
		// After the results the picnic has to come back down, and the clock waits for it.
		const lowering = screen === 'results' && !calm;
		game?.start(lowering);
		screen = 'playing';
		if (!lowering) return;
		scenery = setTimeout(() => {
			if (document.visibilityState === 'visible') game?.carryOn();
			else screen = 'paused';
		}, LOWER);
	}

	async function play() {
		if (!game || starting) return;
		game.wake();
		if (goes.length >= GOES) return begin(null);
		starting = true;
		trouble = null;
		try {
			// The last go's score first, or this one would take its place on the phone.
			if (kept.unsent) await send(kept.unsent);
			if (kept.unsent) throw new Error('Not heard');
			if (await newDay()) return;
			const { place, date } = day;
			const { go } = await move<{ go: Go }>(
				visit ? { op: 'answer', card: visit.id } : { op: 'start', date, place }
			);
			remember({ unsent: { id: go.id, tally: { dollars: 0, best: null, left: 0 }, seconds: 0 } });
			if (visit) visit = { ...visit, goes: [...visit.goes, go] };
			else day = { ...day, goes: [...day.goes, go] };
			begin(go);
		} catch (failure) {
			screen = 'start';
			if (statusOf(failure) === 409) await freshen();
			trouble = statusOf(failure)
				? `${(failure as Error).message}.`
				: 'Couldn’t reach home base, so this one can’t count.';
		} finally {
			starting = false;
		}
	}
	function playForFun() {
		game?.wake();
		trouble = null;
		begin(null);
	}

	/** Tells home base how a go went. It's kept on this phone until that's done. */
	async function send(unsent: Unsent, keepalive = false) {
		saved = 'saving';
		try {
			const { id: go, tally, seconds } = unsent;
			settle((await move<{ day: Day }>({ op: 'finish', go, tally, seconds }, keepalive)).day);
			remember({ unsent: null });
			// One this phone still had when the page opened.
			if (visit) visit = { ...visit, goes: finished(visit.goes, go, tally) };
			saved = 'yes';
		} catch (failure) {
			// Refused for good (it's days old, say) rather than not heard.
			const refused = [400, 409].includes(statusOf(failure));
			if (refused) remember({ unsent: null });
			saved = refused ? 'yes' : 'no';
		}
	}

	function finish(tally: Tally, seconds: number, keepalive = false) {
		const go = current;
		last = {
			picnic,
			go: tally,
			forFun: !go,
			newStamp: go !== null && !(picnic.place in day.stamps)
		};
		if (!go) return;
		current = null;
		const unsent = { id: go.id, tally, seconds };
		remember({ unsent });
		if (visit) visit = { ...visit, goes: finished(visit.goes, go.id, tally) };
		else day = withFinished(day, me, go.id, tally);
		void send(unsent, keepalive);
	}

	const played = () => Math.floor(GO_SECONDS - Math.max(0, game?.go.left ?? GO_SECONDS));
	/** Waiting to take the picnic away, or for it to be back. */
	let scenery: ReturnType<typeof setTimeout> | undefined;
	const events = {
		score(seconds: number, inTheBin: number) {
			left = seconds;
			// Each trip's kept as it's made, in case the phone dies.
			if (current && game && inTheBin > dollars)
				remember({ unsent: { id: current.id, tally: game.soFar(), seconds: played() } });
			dollars = inTheBin;
		},
		finished(tally: Tally) {
			finish(tally, GO_SECONDS);
			screen = 'ending';
			scenery = setTimeout(() => (screen = 'results'), A_MOMENT);
		}
	};

	function pause() {
		if (game?.pause()) screen = 'paused';
	}
	function carryOn() {
		screen = 'playing';
		game?.carryOn();
	}

	function toggleSound() {
		remember({ sound: !kept.sound });
		game?.sound(kept.sound);
	}

	// Tomorrow's place ------------------------------------------------------------------------------
	let picking = $state<PlaceId | null>(null);
	let pickTrouble = $state<string | null>(null);

	async function pick(place: PlaceId) {
		picking = place;
		pickTrouble = null;
		try {
			settle((await move<{ day: Day }>({ op: 'pick', date: dayAfter(day.date), place })).day);
		} catch (failure) {
			if (statusOf(failure) === 409) await freshen();
			pickTrouble = statusOf(failure)
				? `${(failure as Error).message}.`
				: 'Couldn’t reach home base. Try that again in a moment.';
		} finally {
			picking = null;
		}
	}
	const board = $derived({ day, me, people, picking, trouble: pickTrouble, onpick: pick });

	// A challenge postcard ----------------------------------------------------------------------------
	const showChallenge = $derived(!visit && friends.length > 0 && canChallenge(day));
	/** What's on it: the best go today. */
	const topGo = $derived(day.goes.find((go) => go.dollars === bestOf(day.goes)));
	let sentTo = $state<string | null>(null);

	async function sendChallenge(friend: { id: string; name: string }, line: string) {
		await move({ op: 'challenge', friend: friend.id, line });
		void staleDomains(['feed']);
		sentTo = friend.name;
	}

	// Full screen ----------------------------------------------------------------------------------
	const full = $derived(!lifted);
	/** Where leaving goes. */
	const out = $derived(
		visit ? { href: `/postcards/${visit.id}`, name: 'Postcard' } : { href: '/', name: 'Today' }
	);
	// The app's fade behind the clock goes, and where the phone draws its own strip up there
	// (iPhones in light mode), it's the colour of the sky.
	$effect(() => {
		const root = document.documentElement;
		root.toggleAttribute('data-game-full', full);
		const strip = document.querySelector('meta[name="theme-color"]');
		if (!strip || !full || !game) return;
		void picnic; // Another place, another sky.
		const usual = strip.getAttribute('content') ?? '';
		strip.setAttribute('content', game.sky());
		return () => strip.setAttribute('content', usual);
	});
	onMount(() => () => document.documentElement.removeAttribute('data-game-full'));

	// The page --------------------------------------------------------------------------------------
	// He stands on top of the start card, however tall today's is.
	const standOnCard = () => {
		if (!game || !card || !canvas) return;
		game.standOn(card.getBoundingClientRect().top - canvas.getBoundingClientRect().top);
	};

	onMount(() => {
		document.documentElement.dataset.game = 'bin-chicken';
		kept = loadKept(me);
		// A go that ended without home base hearing.
		if (kept.unsent) void send(kept.unsent);
		const again = () => kept.unsent && !current && void send(kept.unsent);
		const sizes = new ResizeObserver(standOnCard);
		(async () => {
			const { load } = await import('virtual:bin-chicken');
			const { createPicnic } = await load();
			if (closed || !canvas) return;
			const made = createPicnic(canvas, events);
			made.sound(kept.sound);
			game = made;
			if (import.meta.env.DEV) Object.assign(window, { picnicGame: made });
			await tick();
			if (card) sizes.observe(card);
			sizes.observe(canvas);
			standOnCard();
		})().catch((failure) => {
			if (closed) return;
			console.error('[bin chicken]', failure);
			problem = true;
		});
		const visibility = () => {
			if (document.visibilityState === 'visible') void newDay();
			else pause();
		};
		document.addEventListener('visibilitychange', visibility);
		addEventListener('online', again);
		return () => {
			closed = true;
			clearTimeout(scenery);
			if (game && current) finish(game.soFar(), played(), true);
			sizes.disconnect();
			document.removeEventListener('visibilitychange', visibility);
			removeEventListener('online', again);
			game?.destroy();
			delete document.documentElement.dataset.game;
		};
	});
</script>

<svelte:head>
	<title>Bin Chicken · home base</title>
</svelte:head>

<div class="page">
	<nav
		class="bar"
		class:over-sky={screen === 'start'}
		class:away={playing}
		aria-label="Bin Chicken"
	>
		<a class="button-quiet back" href={out.href}><Icon name="back" size={18} /> {out.name}</a>
		<h1 class="name"><Icon name="ibis" size={22} />Bin Chicken</h1>
		<button
			type="button"
			class="round"
			aria-label="Sound"
			aria-pressed={kept.sound}
			onclick={toggleSound}><Icon name={kept.sound ? 'sound' : 'muted'} size={21} /></button
		>
	</nav>

	<!-- The picnic, edge to edge. It keeps its place behind the results. -->
	<div class="box" class:away={screen === 'results'} inert={screen === 'results'}>
		<canvas
			bind:this={canvas}
			class:ready={game}
			aria-label="A picnic {PLACES[picnic.place]
				.at}. Drag anywhere, or use the arrow keys, to walk your ibis."
		></canvas>
		<div class="grain" aria-hidden="true"></div>

		{#if playing}
			<div class="chips">
				<p class="chip" class:low={left <= 5} role="timer" aria-label="{left} seconds left">
					<Icon name="stopwatch" size={18} />{left}
				</p>
				<p class="chip" aria-label="${dollars} in the bin">
					<Icon name="bin" size={18} />${dollars}
				</p>
				<button
					type="button"
					class="pause"
					aria-label="Pause"
					disabled={screen !== 'playing'}
					onclick={pause}><Icon name="pause" size={20} /></button
				>
			</div>
		{/if}

		{#if screen === 'ending'}<p class="times-up" aria-hidden="true">Time’s up!</p>{/if}

		{#if screen === 'start'}
			<section
				class="card"
				bind:this={card}
				out:fly={{ y: 60, duration: calm ? 0 : 220 }}
				aria-label={visit ? `${visit.from}’s picnic` : 'Today’s picnic'}
			>
				{#if problem}
					<p class="problem" role="alert">The picnic didn’t load. Check you’re online.</p>
					<button type="button" class="button-secondary" onclick={() => location.reload()}
						>Try again</button
					>
				{:else}
					<StartCard
						{picnic}
						{day}
						{visit}
						{me}
						{nameOf}
						ready={game !== null}
						{starting}
						{trouble}
						onplay={play}
						onfun={playForFun}
						onscores={() => (sheet = 'scores')}
						onstamps={() => (sheet = 'stamps')}
						onchallenge={showChallenge ? () => (sheet = 'challenge') : null}
					/>
				{/if}
			</section>
		{:else if screen === 'paused'}
			<section
				class="card"
				aria-label="Paused"
				transition:fly={{ y: 60, duration: calm ? 0 : 220 }}
			>
				<h2 class="paused">He’ll wait</h2>
				<p class="quiet">
					{left}
					{left === 1 ? 'second' : 'seconds'} left, and ${dollars} in the bin.{counts
						? ' Leave now and that’s your score for this go.'
						: ''}
				</p>
				<!-- svelte-ignore a11y_autofocus (it's the one thing to do) -->
				<button type="button" class="button-primary" autofocus onclick={carryOn}>Carry on</button>
				<div class="more">
					<a class="button-quiet" href={out.href}>Leave</a>
					<button type="button" class="button-quiet" onclick={toggleSound}
						>Turn sound {kept.sound ? 'off' : 'on'}</button
					>
				</div>
			</section>
		{/if}
	</div>

	{#if screen === 'results' && last}
		<div class="over" class:lifted out:stay>
			<Results
				{...board}
				{...last}
				{visit}
				{goes}
				{sentTo}
				onchallenge={showChallenge ? () => (sheet = 'challenge') : null}
				{saved}
				{starting}
				onretry={() => kept.unsent && send(kept.unsent)}
				onplay={play}
				onstamps={() => (sheet = 'stamps')}
			/>
		</div>
	{/if}
	<p class="visually-hidden" role="status">
		{screen === 'results' && last ? `Time’s up. $${last.go.dollars} in the bin.` : ''}
	</p>
</div>

<Sheet open={sheet === 'scores'} title="Today’s scores" onclose={() => (sheet = null)}>
	<DayBoard {...board} />
</Sheet>
<Sheet open={sheet === 'stamps'} title="Stamps" onclose={() => (sheet = null)}>
	<StampAlbum stamps={day.stamps} />
</Sheet>

{#if showChallenge && topGo}
	<ChallengeSheet
		open={sheet === 'challenge'}
		{friends}
		opener="Beat that."
		onsend={sendChallenge}
		onclose={() => (sheet = null)}
	>
		{#snippet postcard(line)}
			<PicnicPostcard
				date={day.date}
				place={day.place}
				dollars={topGo.dollars}
				best={topGo.best}
				{line}
				from="You"
			/>
		{/snippet}
	</ChallengeSheet>
{/if}

<style>
	.page {
		position: fixed;
		inset: 0;
		z-index: 2;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		width: 100%;
		/* A tall phone's shape on anything wider, so the picnic's always the same picnic. */
		max-width: calc(100dvh * 0.6);
		margin: 0 auto;
		user-select: none;
		-webkit-user-select: none;
	}

	.bar {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 8px;
		padding: calc(env(safe-area-inset-top) + 8px) 14px 8px;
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
		background: none;
		color: var(--colour-text-muted);
	}

	/* Over the picnic, everything in it sits on a little tab of its own. */
	.over-sky {
		z-index: 3;
	}

	.over-sky > * {
		height: 40px;
		min-height: 0;
		box-sizing: border-box;
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--colour-ground) 90%, transparent);
		box-shadow:
			var(--glass-highlight),
			0 10px 22px -12px rgb(40 20 10 / 0.6);
	}

	.over-sky .back {
		padding: 0 14px 0 9px;
		color: var(--colour-text);
	}

	.over-sky .name {
		padding: 0 15px 0 11px;
		font-size: 19px;
	}

	.over-sky .round {
		width: 40px;
		color: var(--colour-text);
	}

	/* 40 to look at, 44 and more to touch. */
	.over-sky .back,
	.over-sky .round,
	.pause {
		position: relative;
	}

	.over-sky .back::after,
	.over-sky .round::after,
	.pause::after {
		content: '';
		position: absolute;
		inset: -5px;
	}

	@media (max-width: 374px) {
		.over-sky .name :global(svg) {
			display: none;
		}
	}

	/* The results are under it, so it keeps its room. */
	.bar.away {
		visibility: hidden;
	}

	.over {
		grid-area: 2 / 1;
		min-height: 0;
	}

	.box {
		grid-area: 1 / 1 / 3 / 2;
		position: relative;
		z-index: 2;
		min-height: 0;
		overflow: hidden;
		box-shadow: 0 14px 34px rgb(40 20 10 / 0.45);
		transition: transform 480ms cubic-bezier(0.2, 0.8, 0.3, 1);
	}

	.bar {
		grid-area: 1 / 1;
	}

	/* Lifted off like scenery: still there, so its size is kept, but not to look at. */
	.box.away {
		transform: translateY(-103%);
		visibility: hidden;
		transition:
			transform 680ms cubic-bezier(0.62, 0, 0.2, 1),
			visibility 0s 680ms;
	}

	.times-up {
		position: absolute;
		left: 50%;
		top: 36%;
		z-index: 2;
		margin: 0;
		padding: 12px 24px 14px;
		translate: -50% -50%;
		rotate: -4deg;
		background: #fff8e8;
		box-shadow:
			0 0 0 1px rgb(255 255 255 / 0.7),
			0 3px 4px rgb(40 20 10 / 0.3),
			0 18px 30px -8px rgb(40 20 10 / 0.55);
		color: #2a2118;
		font-family: var(--font-display);
		font-size: 44px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		white-space: nowrap;
		animation: slap 340ms cubic-bezier(0.2, 1.5, 0.4, 1) both;
	}

	/* Stuck on by hand. */
	@keyframes slap {
		from {
			opacity: 0;
			scale: 1.7;
			rotate: 7deg;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.box,
		.box.away {
			transform: none;
			transition: none;
		}

		.times-up {
			animation: none;
		}
	}

	/* The edges of the screen, throwing their shadow on the picnic: still a paper box. */
	.box::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 1;
		pointer-events: none;
		box-shadow:
			inset 0 9px 20px -4px rgb(40 20 12 / 0.5),
			inset 9px 0 18px -10px rgb(40 20 12 / 0.45),
			inset -9px 0 18px -10px rgb(40 20 12 / 0.45);
	}

	canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		opacity: 0;
		transition: opacity 420ms ease;
	}

	canvas.ready {
		opacity: 1;
	}

	.grain {
		position: absolute;
		inset: 0;
		background: var(--grain);
		opacity: 0.42;
		pointer-events: none;
	}

	.chips {
		position: absolute;
		inset: 0 0 auto;
		z-index: 2;
		display: flex;
		gap: 8px;
		padding: calc(env(safe-area-inset-top) + 8px) 14px 0;
		pointer-events: none;
	}

	/* The time on one side; the money and the pause button on the other. */
	.chips > :first-child {
		margin-right: auto;
	}

	.pause {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: color-mix(in srgb, var(--colour-ground) 88%, transparent);
		box-shadow:
			var(--glass-highlight),
			0 10px 22px -12px rgb(40 20 10 / 0.6);
		color: var(--colour-text);
		pointer-events: auto;
	}

	.chip {
		display: flex;
		align-items: center;
		gap: 6px;
		height: 40px;
		box-sizing: border-box;
		margin: 0;
		padding: 0 13px 0 10px;
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--colour-ground) 88%, transparent);
		box-shadow:
			var(--glass-highlight),
			0 10px 22px -12px rgb(40 20 10 / 0.6);
		font-family: var(--font-display);
		font-size: 22px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		font-variant-numeric: tabular-nums;
	}

	.chip :global(svg) {
		opacity: 0.72;
	}

	.chip.low {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
	}

	.card {
		position: absolute;
		left: 12px;
		right: 12px;
		bottom: max(12px, env(safe-area-inset-bottom));
		z-index: 2;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		padding: 20px 20px 18px;
		border-radius: 28px;
		background: color-mix(in srgb, var(--colour-ground) 96%, transparent);
		box-shadow:
			var(--glass-highlight),
			0 24px 50px -20px rgb(40 20 10 / 0.7);
	}

	.paused {
		margin: 0;
		font-family: var(--font-display);
		font-size: 29px;
		line-height: 1.05;
		font-weight: var(--weight-display-l);
	}

	.quiet,
	.problem {
		margin: 0;
		color: var(--colour-text-muted);
	}

	/* Nothing to press until it's all in view: a thumb's still busy from the game. */
	.over:not(.lifted) {
		pointer-events: none;
	}

	.over {
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.more {
		display: flex;
		justify-content: center;
		gap: 20px;
		margin-bottom: -6px;
	}

	:global(html[data-game] .edge-fade.bottom),
	:global(html[data-game-full] .edge-fade.top) {
		display: none;
	}
</style>
