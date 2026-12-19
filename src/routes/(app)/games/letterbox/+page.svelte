<script lang="ts">
	/**
	 * Letterbox: guess today's five-letter word in six. Everyone gets the same word, new at 2am
	 * Sydney time. Each guess goes to the server (which alone knows the word) and comes back as
	 * marks; the row then turns over tile by tile. From the third go a hint is on offer (a clue,
	 * or a letter in its place). Solving it bursts into colour. When it's over: your result, a
	 * switch to share it, a challenge postcard for a friend, and who you know has played.
	 *
	 * The tab bar steps aside here (TabBar.svelte), so the keyboard has the bottom of the screen.
	 */
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import Board from '#lib/features/letterbox/Board.svelte';
	import Celebrate from '#lib/features/letterbox/Celebrate.svelte';
	import GamePostcard from '#lib/features/letterbox/GamePostcard.svelte';
	import Keyboard from '#lib/features/letterbox/Keyboard.svelte';
	import {
		HINT_AFTER,
		TRIES,
		finishLine,
		keyStates,
		triesWord,
		untilNext,
		type Play
	} from '#lib/features/letterbox/game.js';
	import type { PlayerToday } from '#lib/features/letterbox/types.js';
	import { haptic } from '#lib/ui/haptics.js';
	import Icon from '#lib/ui/Icon.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import '#lib/features/letterbox/letterbox.css';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// How long a row takes to turn over: five tiles, 90ms apart, 480ms each.
	const FLIP_MS = 4 * 90 + 480;
	let still = $state(false);

	// The game as this phone has it: starts from the page's data, then each answer adds to it.
	let play = $state<Play | null>(untrack(() => (data.ready ? data.play : null)));
	let answer = $state<string | null>(untrack(() => (data.ready ? data.answer : null)));
	let clue = $state<string | null>(untrack(() => (data.ready ? data.clue : null)));
	let streak = $state(untrack(() => (data.ready ? data.streak : 0)));
	// Fresher data from the server (a new day, another phone) wins when it knows more.
	$effect(() => {
		if (!data.ready) return;
		const fresh = data.play;
		untrack(() => {
			if (
				!play ||
				fresh.number !== play.number ||
				fresh.guesses.length > play.guesses.length ||
				fresh.hint !== play.hint ||
				fresh.shared !== play.shared
			) {
				play = fresh;
				answer = data.answer;
				clue = data.clue;
				streak = data.streak;
				shownRows = fresh.guesses.length;
			}
		});
	});

	const rows = $derived(
		(play?.guesses ?? []).map((word, index) => ({ word, marks: play!.marks[index] }))
	);
	// The keyboard catches up once a row has finished turning over.
	let shownRows = $state(untrack(() => (data.ready ? data.play.guesses.length : 0)));
	const keys = $derived(
		keyStates(
			rows.slice(0, shownRows).map((row) => row.word),
			rows.slice(0, shownRows).map((row) => row.marks)
		)
	);

	let typed = $state('');
	let flipping = $state<number | null>(null);
	let bouncing = $state<number | null>(null);
	let shake = $state(0);
	let toast = $state<string | null>(null);
	let celebrating = $state(false);
	// The result shows once the last row has turned (straight away for a finished game).
	let showResult = $state(untrack(() => (data.ready ? data.play.finished : false)));
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	function say(message: string, ms = 1800) {
		toast = message;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), ms);
	}

	const busyGuess = $derived(flipping !== null);
	const canHint = $derived(
		Boolean(play && !play.finished && !play.hint && play.guesses.length >= HINT_AFTER)
	);

	// Guessing ---------------------------------------------------------------------------------
	let guessForm = $state<HTMLFormElement>();
	let pendingWord = '';
	let enterWaiting = false;
	const guessing = save({
		quiet: true,
		refresh: 'none',
		// The row clears as the guess goes (the form has it already), so typing can carry on.
		start: () => {
			pendingWord = typed;
			typed = '';
		},
		answered: async (result) => {
			if (result.type === 'failure') {
				// Not counted: the word comes back to fix, unless you've started another.
				if (!typed) typed = pendingWord;
				shake += 1;
				say(String(result.data?.message ?? 'That didn’t go through.'));
				return;
			}
			if (result.type !== 'success') return;
			const guessed = result.data?.guessed as {
				play: Play;
				marks: string;
				answer: string | null;
			};
			play = guessed.play;
			const row = guessed.play.guesses.length - 1;
			flipping = row;
			await wait(still ? 0 : FLIP_MS);
			flipping = null;
			shownRows = guessed.play.guesses.length;
			if (!guessed.play.finished) return;
			answer = guessed.answer;
			if (guessed.play.solved) {
				streak += 1;
				bouncing = row;
				celebrating = true;
				haptic();
				await wait(still ? 300 : 1500);
			} else {
				say(`The word was ${guessed.answer?.toUpperCase()}`, 2400);
				await wait(still ? 300 : 1600);
			}
			showResult = true;
		},
		// Once this guess is fully done: an Enter pressed while it turned over goes now.
		after: () => {
			if (!enterWaiting) return;
			enterWaiting = false;
			setTimeout(() => press('enter'));
		}
	});

	const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	function press(key: string) {
		if (!play || play.finished) return;
		if (key === 'enter') {
			// Typing carries on while a row turns over; Enter then goes as soon as it lands.
			if (busyGuess || guessing.busy) {
				enterWaiting = true;
				return;
			}
			if (typed.length < 5) {
				shake += 1;
				say('Five letters, please.');
				return;
			}
			guessForm?.requestSubmit();
			return;
		}
		if (key === 'back') {
			typed = typed.slice(0, -1);
			return;
		}
		if (/^[a-z]$/.test(key) && typed.length < 5) typed += key;
	}

	// A real keyboard works too, unless a sheet or a field has it.
	function keydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('input, textarea, select, dialog')) return;
		if (event.key === 'Enter') press('enter');
		else if (event.key === 'Backspace') press('back');
		else if (/^[a-zA-Z]$/.test(event.key)) press(event.key.toLowerCase());
		else return;
		event.preventDefault();
	}

	// Hints ------------------------------------------------------------------------------------
	let hintOpen = $state(false);
	let hintProblem = $state<string | null>(null);
	const hinting = save({
		quiet: true,
		refresh: 'none',
		answered: (result) => {
			if (result.type === 'failure') {
				hintProblem = String(result.data?.message ?? 'No hint just now.');
				return;
			}
			if (result.type !== 'success') return;
			const hinted = result.data?.hinted as { play: Play; clue: string | null };
			play = hinted.play;
			clue = hinted.clue;
			hintOpen = false;
		}
	});

	// Sharing and challenges -------------------------------------------------------------------
	const sharing = save({ quiet: true, refresh: 'none' });
	let challengeOpen = $state(false);
	let challengeTo = $state<string | null>(null);
	let challengeLine = $state('Your turn.');
	let challengeProblem = $state<string | null>(null);
	const challenging = save({
		quiet: true,
		refresh: 'none',
		answered: (result) => {
			if (result.type === 'failure') {
				challengeProblem = String(result.data?.challengeMessage ?? 'That didn’t send.');
				return;
			}
			if (result.type !== 'success') return;
			const name = reachable.find((person) => person.id === challengeTo)?.name ?? 'them';
			if (play) play = { ...play, shared: true };
			challengeOpen = false;
			say(`Sent to ${name}.`, 2400);
		}
	});

	const players = $derived<PlayerToday[]>(data.ready ? data.players : []);
	// Friends a postcard can reach, those who haven't played first.
	const reachable = $derived(
		players.filter((person) => person.reachable).sort((a, b) => Number(a.played) - Number(b.played))
	);

	function openChallenge(personId: string | null = null) {
		challengeTo = personId ?? reachable[0]?.id ?? null;
		challengeProblem = null;
		challengeOpen = true;
	}

	const finish = $derived(play ? finishLine(play) : null);
	let next = $state('');
	let tile = $state(56);
	onMount(() => {
		// The page is the whole screen while you play: no room kept for the tab bar, no fade over
		// the keyboard (the layout's own rules, switched by this).
		document.documentElement.dataset.game = 'letterbox';
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		next = untilNext();
		// Smaller tiles on shorter screens, so the board and keyboard both fit.
		tile = Math.max(40, Math.min(60, Math.floor((window.innerHeight - 400) / 6.6)));
		const timer = setInterval(() => (next = untilNext()), 60_000);
		return () => {
			clearInterval(timer);
			delete document.documentElement.dataset.game;
		};
	});

	let helpOpen = $state(false);
	const statusFor = (person: PlayerToday) =>
		person.result
			? person.result.solved
				? `In ${triesWord(person.result.marks.length)}${person.result.hint ? ', with a hint' : ''}`
				: 'Not today'
			: person.finished
				? 'Played · keeping it quiet'
				: person.played
					? 'Playing now'
					: 'Not yet';
</script>

<svelte:head>
	<title>Letterbox · home base</title>
</svelte:head>

<svelte:window onkeydown={keydown} />

{#if !data.ready || !play}
	<nav class="bar" aria-label="Letterbox">
		<a class="button-quiet" href="/"><Icon name="back" size={18} /> Today</a>
	</nav>
	<p class="off">Letterbox isn’t set up here yet.</p>
{:else}
	<div class="game">
		<nav class="bar" aria-label="Letterbox">
			<a class="button-quiet back" href="/"><Icon name="back" size={18} /> Today</a>
			<h1 class="name">
				<Icon name="mailbox" size={20} />Letterbox <span class="number">#{play.number}</span>
			</h1>
			{#if showResult}
				<a class="round" href="/games/letterbox/stats" aria-label="Your stats"
					><Icon name="chart" size={22} /></a
				>
			{:else}
				<button
					type="button"
					class="round"
					aria-label="How to play"
					onclick={() => (helpOpen = true)}><Icon name="info" size={22} /></button
				>
			{/if}
		</nav>

		{#if !showResult}
			<div class="play">
				{#if clue || play.revealed}
					<p class="hint-line" role="status">
						<Icon name="lightbulb" size={16} />
						{#if clue}{clue}{:else if play.revealed}Letter {play.revealed.position + 1} is {play.revealed.letter.toUpperCase()}{/if}
					</p>
				{/if}
				<Board
					{rows}
					{typed}
					revealed={play.revealed}
					{flipping}
					{shake}
					{bouncing}
					finished={play.finished}
					size={tile}
				/>
				<div class="under">
					{#if toast}
						<p class="toast" role="status">{toast}</p>
					{:else if canHint}
						<button
							type="button"
							class="hint-button"
							onclick={() => ((hintProblem = null), (hintOpen = true))}
						>
							<Icon name="lightbulb" size={16} /> Need a hint?
						</button>
					{/if}
				</div>
				<div class="keyboard-dock">
					<Keyboard states={keys} onkey={press} disabled={play.finished} />
				</div>
			</div>
		{:else if finish}
			<section class="result" aria-labelledby="result-title">
				<header class="result-top">
					<Board {rows} typed="" finished compact size={30} />
					<div class="result-words">
						<h2 id="result-title">{finish.title}</h2>
						<p class="note">{finish.note}</p>
						{#if answer}<p class="answer">
								The word was <strong>{answer.toUpperCase()}</strong>
							</p>{/if}
						{#if streak > 0}<p class="streak">
								<Icon name="flame" size={15} />
								{streak}
								{streak === 1 ? 'day' : 'days in a row'}
							</p>{/if}
					</div>
				</header>

				<div class="actions">
					{#if reachable.length}
						<button type="button" class="button-primary challenge" onclick={() => openChallenge()}>
							<Icon name="send" size={18} /> Challenge a friend
						</button>
					{/if}
					<form method="POST" action="?/share" use:enhance={sharing.enhance} class="share">
						<label class="share-row switch-row">
							<span class="share-text">
								Show my score
								<span class="share-sub">Friends and your home see your colours, never letters</span>
							</span>
							<input
								class="hidden-input"
								type="checkbox"
								role="switch"
								name="shared"
								value="yes"
								checked={play.shared}
								onchange={(event) => {
									if (play) play = { ...play, shared: event.currentTarget.checked };
									event.currentTarget.form?.requestSubmit();
								}}
							/>
							<span class="switch" aria-hidden="true"></span>
						</label>
					</form>
					<p class="next">
						{#if next}Next word in {next}{/if}
					</p>
				</div>

				<section aria-labelledby="friends-title">
					<h2 id="friends-title" class="group-title">Today</h2>
					{#if players.length}
						<ul class="grouped">
							{#each players as person (person.id)}
								<li class="grouped-row person">
									<span class="face" style:--face={person.colour} aria-hidden="true"
										>{person.initials}</span
									>
									<span class="grouped-label">
										{person.name}
										<span class="grouped-sub">{statusFor(person)}</span>
									</span>
									{#if person.result}
										<span class="mini" aria-hidden="true">
											{#each person.result.marks as row, index (index)}
												{#each row.split('') as mark, at (at)}<span class="dot {mark}"
													></span>{/each}
											{/each}
										</span>
									{:else if person.reachable && !person.played}
										<button
											type="button"
											class="button-quiet nudge"
											onclick={() => openChallenge(person.id)}>Challenge</button
										>
									{/if}
								</li>
							{/each}
						</ul>
						<p class="group-note">Scores show once someone shares theirs.</p>
					{:else}
						<p class="empty">Add friends to see who’s played.</p>
					{/if}
				</section>
			</section>
		{/if}

		{#if celebrating}<Celebrate />{/if}
		{#if showResult && toast}<p class="toast floating" role="status">{toast}</p>{/if}
	</div>

	<form method="POST" action="?/guess" use:enhance={guessing.enhance} bind:this={guessForm} hidden>
		<input type="hidden" name="word" value={typed} />
	</form>

	<Sheet open={hintOpen} title="Need a hint?" onclose={() => (hintOpen = false)}>
		<p class="sheet-lead">One a day. It’s marked on your result, just so everyone knows.</p>
		<form method="POST" action="?/hint" use:enhance={hinting.enhance} class="hint-choices">
			<button class="hint-choice" name="kind" value="clue" disabled={hinting.busy}>
				<Icon name="lightbulb" size={22} />
				<span><strong>A clue</strong><span>A few words about it</span></span>
			</button>
			<button class="hint-choice" name="kind" value="letter" disabled={hinting.busy}>
				<Icon name="mailbox" size={22} />
				<span><strong>Show me a letter</strong><span>One letter, in its place</span></span>
			</button>
		</form>
		{#if hintProblem}<p class="field-error" role="alert">{hintProblem}</p>{/if}
	</Sheet>

	<Sheet open={challengeOpen} title="Challenge a friend" onclose={() => (challengeOpen = false)}>
		<form
			method="POST"
			action="?/challenge"
			use:enhance={challenging.enhance}
			class="challenge-form"
		>
			<div class="preview">
				<GamePostcard
					number={play.number}
					marks={play.marks}
					solved={play.solved}
					hint={Boolean(play.hint)}
					line={challengeLine}
					from="You"
				/>
			</div>
			<fieldset class="to">
				<legend class="group-title">Send to</legend>
				<div class="people">
					{#each reachable as person (person.id)}
						<label class="pick">
							<input
								class="hidden-input"
								type="radio"
								name="friend"
								value={person.id}
								checked={challengeTo === person.id}
								onchange={() => (challengeTo = person.id)}
							/>
							<span class="face big" style:--face={person.colour} aria-hidden="true"
								>{person.initials}</span
							>
							<span class="pick-name">{person.name}</span>
							<span class="pick-sub">{person.played ? 'Played' : 'Not yet'}</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<label class="field">
				<span class="field-label">A line with it</span>
				<input class="field-input" name="line" maxlength="200" bind:value={challengeLine} />
			</label>
			{#if challengeProblem}<p class="field-error" role="alert">{challengeProblem}</p>{/if}
			<button class="button-primary send" disabled={!challengeTo || challenging.busy}>
				<Icon name="send" size={18} />
				{challenging.busy
					? 'Sending…'
					: `Send to ${reachable.find((person) => person.id === challengeTo)?.name ?? 'a friend'}`}
			</button>
		</form>
	</Sheet>

	<Sheet open={helpOpen} title="How to play" onclose={() => (helpOpen = false)}>
		<div class="help">
			<p>Guess the five-letter word in {TRIES} goes. Everyone gets the same one, new at 2am.</p>
			<p class="legend">
				<span class="key-tile c">S</span> Right letter, right spot
			</p>
			<p class="legend">
				<span class="key-tile p">R</span> In the word, somewhere else
			</p>
			<p class="legend">
				<span class="key-tile a">T</span> Not in the word
			</p>
			<p>
				Stuck after two goes? Take a hint: a clue, or a letter in its place. Any real word counts as
				a guess, rude ones included, and so might the answer.
			</p>
			<p>
				People you know see that you’ve played. Your score stays yours until you share it or
				challenge someone.
			</p>
		</div>
	</Sheet>
{/if}

<style>
	.game {
		position: relative;
		display: flex;
		flex-direction: column;
		min-height: calc(100dvh - env(safe-area-inset-top) - 28px - env(safe-area-inset-bottom) - 8px);
	}

	:global(html[data-game] .screen) {
		padding-bottom: calc(env(safe-area-inset-bottom) + 8px);
	}

	:global(html[data-game] .edge-fade.bottom) {
		display: none;
	}

	.bar {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 8px;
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

	.number {
		font-family: var(--font-sans);
		font-size: var(--text-small);
		font-weight: var(--weight-regular);
		color: var(--colour-text-muted);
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
		cursor: pointer;
	}

	.off {
		margin-top: var(--space-l);
		color: var(--colour-text-muted);
	}

	.play {
		display: flex;
		flex: 1;
		flex-direction: column;
		padding-top: var(--space-m);
	}

	.hint-line {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		margin: 0 auto var(--space-s);
		padding: 8px 14px;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		font-size: var(--text-small);
		text-align: center;
		animation: rise var(--duration-settle) var(--ease-out);
	}

	.hint-line :global(svg) {
		flex: none;
		color: var(--colour-accent);
	}

	.under {
		display: grid;
		place-items: center;
		min-height: 56px;
	}

	.toast {
		margin: 0;
		padding: 9px 16px;
		border-radius: var(--radius-pill);
		background: var(--colour-fill-strong);
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		animation: rise 200ms var(--ease-out);
	}

	.floating {
		position: fixed;
		left: 50%;
		bottom: calc(env(safe-area-inset-bottom) + 24px);
		z-index: 20;
		translate: -50% 0;
		box-shadow: 0 10px 30px -12px rgb(0 0 0 / 0.5);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}

	.hint-button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--tap-target);
		padding: 0 16px;
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--colour-accent);
		font: inherit;
		font-weight: var(--weight-medium);
		cursor: pointer;
		animation: rise var(--duration-settle) var(--ease-out);
	}

	.keyboard-dock {
		margin-top: auto;
	}

	/* The finish ----------------------------------------------------------------------------- */

	.result {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
		padding-top: var(--space-m);
		animation: rise 360ms var(--ease-out);
	}

	.result-top {
		display: flex;
		align-items: center;
		gap: 18px;
	}

	.result-words {
		flex: 1;
		min-width: 0;
	}

	.result-words h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 34px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	.note {
		margin: 6px 0 0;
		color: var(--colour-text-muted);
	}

	.answer {
		margin: 8px 0 0;
		font-size: var(--text-small);
	}

	.answer strong {
		letter-spacing: 0.06em;
		color: var(--colour-accent);
	}

	.streak {
		display: flex;
		align-items: center;
		gap: 4px;
		margin: 8px 0 0;
		font-size: var(--text-small);
		color: var(--colour-accent);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.challenge {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}

	.share {
		margin: 0;
	}

	.share-row {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 60px;
		padding: 8px 14px 8px 16px;
		border-radius: 16px;
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.share-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		font-weight: var(--weight-medium);
	}

	.share-sub {
		font-size: var(--text-caption);
		font-weight: var(--weight-regular);
		color: var(--colour-text-muted);
	}

	.next {
		margin: 0;
		min-height: 1.4em;
		font-size: var(--text-caption);
		text-align: center;
		color: var(--colour-text-muted);
	}

	.person {
		min-height: 58px;
	}

	.face {
		display: grid;
		place-items: center;
		flex: none;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: var(--face);
		color: #1d1606;
		font-size: 13px;
		font-weight: var(--weight-strong);
	}

	.face.big {
		width: 52px;
		height: 52px;
		font-size: 20px;
	}

	.mini {
		display: grid;
		grid-template-columns: repeat(5, 9px);
		gap: 2px;
		flex: none;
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

	.nudge {
		color: var(--colour-accent);
	}

	.empty {
		color: var(--colour-text-muted);
	}

	/* Sheets ---------------------------------------------------------------------------------- */

	.sheet-lead {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
	}

	.hint-choices {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin: 0;
	}

	.hint-choice {
		display: flex;
		align-items: center;
		gap: 14px;
		min-height: 64px;
		padding: 10px 16px;
		border: 0;
		border-radius: 16px;
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: transform var(--duration-press) var(--ease-out);
	}

	.hint-choice:active {
		transform: scale(0.98);
	}

	.hint-choice :global(svg) {
		flex: none;
		color: var(--colour-accent);
	}

	.hint-choice span {
		display: flex;
		flex-direction: column;
	}

	.hint-choice span span {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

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

	.pick .face {
		transition: box-shadow var(--duration-quick) var(--ease-out);
	}

	.pick:has(input:checked) .face {
		box-shadow:
			0 0 0 2.5px var(--colour-ground),
			0 0 0 4.5px var(--colour-accent);
	}

	.pick:has(input:focus-visible) .face {
		outline: 2px solid var(--colour-accent);
		outline-offset: 4px;
	}

	.pick-name {
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
	}

	.pick-sub {
		margin-top: -4px;
		font-size: var(--text-micro);
		color: var(--colour-text-muted);
	}

	.send {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}

	.help p {
		margin: 0 0 var(--space-m);
	}

	.legend {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.key-tile {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 7px;
		font-weight: var(--weight-strong);
	}

	.key-tile.c {
		background: var(--lb-right);
		color: var(--lb-right-ink);
	}

	.key-tile.p {
		background: var(--lb-near);
		color: var(--lb-near-ink);
	}

	.key-tile.a {
		background: var(--lb-miss);
		color: var(--lb-miss-ink);
	}

	@media (prefers-reduced-motion: reduce) {
		.hint-line,
		.toast,
		.hint-button,
		.result {
			animation: none;
		}

		.hint-choice:active {
			transform: none;
		}
	}
</style>
