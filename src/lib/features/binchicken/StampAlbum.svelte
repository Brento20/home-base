<script lang="ts">
	/**
	 * Your stamps, in a travel scrapbook: brown paper, coloured card, a bit of tape. Three pages,
	 * turned with the arrows or a swipe (page-turn.ts); where everything's stuck is scrapbook.ts.
	 * It brings its own heading and close button, in a bare Sheet.
	 *
	 * A stamp you've just earned (`fresh`) goes in as the book opens at its page: it lands, the tape
	 * goes on, the postmark thumps down. Once only, and nothing else moves in: you'd be waiting on it
	 * every time.
	 */
	import { untrack } from 'svelte';
	import type { Day } from './day.js';
	import { pageTurn } from './page-turn.js';
	import { PLACES, type PlaceId } from './places.js';
	import { found, PAGES, pageOf, postmark } from './scrapbook.js';
	import Stamp from './Stamp.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	interface Props {
		stamps: Day['stamps'];
		stamped?: Day['stamped'];
		open: boolean;
		/** Earned, and not seen going in yet. */
		fresh?: PlaceId | null;
		onstuck: () => void;
		onclose: () => void;
	}
	let { stamps, stamped = {}, open, fresh = null, onstuck, onclose }: Props = $props();

	let at = $state(0);
	const go = (page: number) => (at = Math.max(0, Math.min(PAGES.length - 1, page)));

	/** The one going in now. */
	let sticking = $state<PlaceId | null>(null);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			sticking = fresh && fresh in stamps ? fresh : null;
			if (!sticking) return;
			at = pageOf(sticking);
			onstuck();
		});
		return () => (sticking = null);
	});

	const none = $derived(!Object.keys(stamps).length);
</script>

<div class="book" use:pageTurn={{ at: () => at, go }}>
	{#each PAGES as page, i (page.title)}
		<section
			class="leaf"
			class:turned={i < at}
			class:under={i > at}
			style:z-index={PAGES.length - i}
			inert={i !== at}
			aria-label={page.title}
		>
			<header>
				<h2>{page.title}</h2>
				<p>{none ? 'Play somewhere once to get its stamp.' : found(page, stamps)}</p>
			</header>
			<div class="board">
				{#each page.backing as { x, y, width, height, tilt, colour } (colour)}
					<i
						class="backing"
						style="--x: {x}; --y: {y}; --w: {width}; --h: {height}; rotate: {tilt}deg; background-color: {colour}"
					></i>
				{/each}
				<ul>
					{#each page.spots as { place, x, y, tilt, tape } (place)}
						{@const best = stamps[place]}
						{@const date = stamped[place]}
						<li style="--x: {x}; --y: {y}; rotate: {tilt}deg" class:sticking={place === sticking}>
							{#if best === undefined || place === sticking}
								<span class="gap" aria-hidden={best !== undefined}>
									<span
										><b>{PLACES[place].name}</b>{PLACES[place].once
											? 'One night only'
											: 'Not yet'}</span
									>
								</span>
							{/if}
							{#if best !== undefined}
								<span class="stuck">
									<Stamp {place} {best} />
									{#if date}
										{@const [day, year] = postmark(date)}
										<svg
											class="postmark"
											class:pale={place === 'eve'}
											viewBox="0 0 104 52"
											aria-hidden="true"
										>
											<circle cx="27" cy="26" r="24" />
											<circle cx="27" cy="26" r="20.5" stroke-width="0.8" />
											<path
												d="M53 14q6-5 12 0t12 0 12 0M54 22q6-5 12 0t12 0 12 0M54 30q6-5 12 0t12 0 12 0M53 38q6-5 12 0t12 0 12 0"
											/>
											<text x="27" y="25" font-size="10.5">{day}</text>
											<text x="27" y="36" font-size="9.5">{year}</text>
										</svg>
									{/if}
									<i class="tape" style="--tilt: {tape.tilt}deg; background: {tape.colour}"></i>
								</span>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		</section>
	{/each}

	<button type="button" class="round close" aria-label="Close" onclick={onclose}>
		<Icon name="close" size={20} />
	</button>
	<nav aria-label="Pages">
		<button
			type="button"
			class="round"
			aria-label="Page before"
			disabled={at === 0}
			onclick={() => go(at - 1)}><Icon name="chevron-left" size={20} /></button
		>
		<span role="status">Page {at + 1} of {PAGES.length}</span>
		<button
			type="button"
			class="round"
			aria-label="Next page"
			disabled={at === PAGES.length - 1}
			onclick={() => go(at + 1)}><Icon name="chevron-right" size={20} /></button
		>
	</nav>
</div>

<style>
	/* Paper in light and dark, like the postcards (paper.css), so its colours are its own. --u is one
	   point of a page 390 wide: smaller on a small phone, so a whole page always shows. */
	.book {
		--u: min(100vw / 390, 520px / 390, (90dvh - 68px - 4.7rem - env(safe-area-inset-bottom)) / 634);
		--ink: #2f2013;
		--turn: 460ms;
		position: relative;
		display: grid;
		overflow: clip;
		border-radius: inherit;
		background: #a9835a;
		color: var(--ink);
		touch-action: pan-y;
		user-select: none;
		-webkit-user-select: none;
	}

	.leaf,
	.backing,
	.gap {
		background-image: url('../../styles/paper.webp');
		background-size: 256px;
		background-blend-mode: multiply;
	}

	/* A page is one thing: everything stuck to it goes with it. The next is already lying under it. */
	.leaf {
		grid-area: 1 / 1;
		position: relative;
		padding: 20px 0 calc(env(safe-area-inset-bottom) + 60px);
		background-color: #c9a372;
		transform-origin: 0 100%;
		transition:
			transform var(--turn) var(--ease-drawer),
			visibility 0s;
	}

	.leaf::after {
		content: '';
		position: absolute;
		inset: 0 auto 0 100%;
		width: 18px;
		background: linear-gradient(90deg, rgb(50 28 10 / 0.3), transparent);
	}

	/* The same as page-turn.ts, which holds it part of the way. */
	.turned {
		transform: translateX(-108%) rotate(-5deg);
		visibility: hidden;
		transition:
			transform var(--turn) var(--ease-drawer),
			visibility 0s var(--turn);
	}

	.under {
		visibility: hidden;
		transition: visibility 0s var(--turn);
	}

	.book:global(.dragging) .leaf {
		transition: none;
	}

	header {
		min-height: 60px;
		padding: 0 76px 0 22px;
	}

	h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
		line-height: 1.15;
	}

	header p {
		margin: 2px 0 0;
		font-size: var(--text-small);
		color: #46301d;
	}

	.board {
		position: relative;
		width: calc(390 * var(--u));
		height: calc(634 * var(--u));
		margin: 0 auto;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li,
	.backing {
		position: absolute;
		left: calc(var(--x) * var(--u));
		top: calc(var(--y) * var(--u));
	}

	.backing {
		width: calc(var(--w) * var(--u));
		height: calc(var(--h) * var(--u));
		box-shadow: 0 1.5px 3px rgb(50 30 12 / 0.3);
	}

	li {
		width: calc(148 * var(--u));
		aspect-ratio: 92 / 112;
	}

	.gap,
	.stuck {
		position: absolute;
		inset: 0;
	}

	.gap {
		display: grid;
		place-items: center;
		border: 1.5px dashed #6b4c30;
		border-radius: 3px;
		background-color: #dcc19a;
		color: #40291a;
		font-size: var(--text-caption);
		line-height: 1.35;
		text-align: center;
	}

	.gap b {
		display: block;
		font-family: var(--font-display);
		font-size: var(--text-small);
		font-weight: var(--weight-display-m);
	}

	.tape {
		position: absolute;
		left: calc(18 * var(--u));
		top: calc(-11 * var(--u));
		width: calc(60 * var(--u));
		height: calc(20 * var(--u));
		rotate: var(--tilt);
		opacity: 0.86;
		box-shadow: 0 1px 1.5px rgb(40 24 10 / 0.22);
	}

	.postmark {
		position: absolute;
		left: calc(-18 * var(--u));
		bottom: calc(3 * var(--u));
		width: calc(104 * var(--u));
		rotate: -8deg;
		opacity: 0.74;
		mix-blend-mode: multiply;
		fill: none;
		stroke: var(--mark);
		stroke-width: 1.5;
		--mark: #2b2747;
	}

	/* Dark ink wouldn't show on the night. */
	.pale {
		--mark: #fffcf4;
		mix-blend-mode: normal;
	}

	.postmark text {
		fill: var(--mark);
		stroke: none;
		font-weight: 600;
		text-anchor: middle;
	}

	/* A new one, once the sheet's nearly up. Each part starts as the last is settling. */
	.sticking .stuck {
		animation:
			land 420ms 380ms var(--ease-out) backwards,
			give 220ms 1030ms ease-out;
	}

	.sticking .tape {
		animation: tape-on 240ms 660ms var(--ease-out) backwards;
	}

	.sticking .postmark {
		animation: thump 160ms 980ms var(--ease-out) backwards;
	}

	@keyframes land {
		from {
			opacity: 0;
			transform: translateY(-26px) scale(1.16) rotate(5deg);
		}
		35% {
			opacity: 1;
		}
	}

	@keyframes give {
		35% {
			scale: 0.972;
		}
	}

	@keyframes tape-on {
		from {
			opacity: 0;
			transform: translateY(-12px) rotate(-9deg);
		}
	}

	@keyframes thump {
		from {
			opacity: 0;
			transform: scale(1.4);
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}

	.round {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: rgb(47 32 19 / 0.1);
		color: inherit;
		transition: scale 160ms var(--ease-out);
	}

	.round:active:enabled {
		scale: 0.92;
	}

	.round:disabled {
		opacity: 0.4;
	}

	.close {
		position: absolute;
		z-index: 4;
		top: 18px;
		right: 16px;
	}

	nav {
		position: absolute;
		z-index: 4;
		inset: auto 14px calc(env(safe-area-inset-bottom) + 8px);
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: var(--text-small);
		font-variant-numeric: tabular-nums;
	}

	/* Pages and stamps fade where they are. */
	@media (prefers-reduced-motion: reduce) {
		.leaf {
			transition: opacity 200ms;
		}

		.turned {
			transform: none;
			opacity: 0;
			transition:
				opacity 200ms,
				visibility 0s 200ms;
		}

		.sticking .stuck {
			animation: fade 250ms backwards;
		}

		.sticking .tape,
		.sticking .postmark {
			animation: none;
		}

		.round:active:enabled {
			scale: 1;
		}
	}
</style>
