<script lang="ts">
	/** How a go went, the day's three so far, and how everyone at home is going. */
	import type { ComponentProps } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion, Tween } from 'svelte/motion';
	import Icon from '#lib/ui/Icon.svelte';
	import { bestOf, verdict, type Challenge, type Go } from './day.js';
	import DayBoard from './DayBoard.svelte';
	import { haulWords } from './food.js';
	import { GOES, type Picnic, type Tally } from './picnic.js';
	import { PLACES } from './places.js';
	import Stamp from './Stamp.svelte';

	interface Props extends ComponentProps<typeof DayBoard> {
		picnic: Picnic;
		/** The goes had at it. */
		goes: Go[];
		/** It's a friend's picnic: their score to beat, not the day at home. */
		visit: Challenge | null;
		go: Tally;
		/** One after the day's three: it counts for nothing. */
		forFun: boolean;
		/** The first time here: its stamp's been earned. */
		newStamp: boolean;
		/** Home base has this go's score, is being told, or couldn't be. */
		saved: 'yes' | 'saving' | 'no';
		starting: boolean;
		onretry: () => void;
		onplay: () => void;
		onstamps: () => void;
		/** Null when there's nothing to send, or nobody to send it to. */
		onchallenge: (() => void) | null;
		/** Who the last challenge went to. */
		sentTo: string | null;
	}
	let {
		picnic,
		goes,
		visit,
		go,
		forFun,
		newStamp,
		saved,
		starting,
		onretry,
		onplay,
		onstamps,
		onchallenge,
		sentTo,
		...board
	}: Props = $props();

	const place = $derived(PLACES[picnic.place]);
	const best = $derived(bestOf(goes));
	const done = $derived(goes.length >= GOES);
	const bestAt = $derived(best ? goes.findIndex((one) => one.dollars === best) : -1);
	const haul = $derived(
		go.left
			? `${go.left === 1 ? 'One thing was' : `${go.left} things were`} still on your back when time ran out.`
			: go.best
				? `Best trip: ${haulWords(go.best.kinds)}, $${go.best.dollars}.`
				: 'The bin is empty. So are you.'
	);
	/** Counts up as the picnic's lifted off it. */
	const counted = new Tween(0, { delay: 260, duration: 900, easing: cubicOut });
	$effect(() => {
		void counted.set(go.dollars, prefersReducedMotion.current ? { delay: 0, duration: 0 } : {});
	});
	let next = $state<HTMLButtonElement>();
	$effect(() => next?.focus({ preventScroll: true }));
</script>

<div class="results">
	<div>
		<p class="verdict">
			{forFun ? 'Just for fun, you' : 'You'} got away with{go.dollars ? '' : ' nothing'}
		</p>
		<p class="total">
			<span aria-hidden="true">${Math.round(counted.current)}</span>
			<span class="visually-hidden">${go.dollars}</span>
		</p>
		<p class="haul">{haul}</p>
	</div>

	{#if saved === 'no'}
		<div class="unsaved" role="alert">
			<p>Home base hasn’t got this score yet. It’s safe on your phone.</p>
			<button type="button" class="button-secondary" onclick={onretry}>Try again</button>
		</div>
	{/if}

	{#if newStamp}
		<button type="button" class="new-stamp" onclick={onstamps}>
			<span class="stuck"><Stamp place={picnic.place} best={go.dollars} /></span>
			<span><b>New stamp</b>{place.name}</span>
		</button>
	{/if}

	<section aria-labelledby="goes-heading">
		<h2 id="goes-heading">
			{done ? `Your best${visit ? '' : ' today'}, $${best}` : 'Your three goes'}
		</h2>
		<ol class="goes">
			{#each { length: GOES }, i (i)}
				<li class:best={i === bestAt}>
					<span>Go {i + 1}</span>
					<span class="dollars"
						>{goes[i] ? `$${goes[i].dollars}` : '–'}{#if goes.length > 1 && i === bestAt}<span
								class="visually-hidden">, your best</span
							>{/if}</span
					>
				</li>
			{/each}
		</ol>
	</section>

	{#if !done}
		<button
			type="button"
			class="button-primary"
			disabled={starting || saved === 'saving'}
			bind:this={next}
			onclick={onplay}>Go {goes.length + 1} of {GOES}</button
		>
	{/if}

	{#if visit}
		<section aria-labelledby="versus-heading">
			<h2 id="versus-heading">
				{done || best > visit.dollars
					? verdict(best, visit.dollars, visit.from)
					: 'The one to beat'}
			</h2>
			<ul class="versus">
				<li class:best={visit.dollars > best}>
					<span>{visit.from}</span><span class="dollars">${visit.dollars}</span>
				</li>
				<li class:best={best > visit.dollars}>
					<span>You</span><span class="dollars">${best}</span>
				</li>
			</ul>
		</section>
	{:else}
		<div><DayBoard {...board} /></div>
	{/if}

	{#if done}
		<div class="actions">
			{#if visit}
				<a class="button-primary" href="/games/bin-chicken">Play today’s picnic</a>
			{:else if onchallenge}
				<button type="button" class="button-primary send" onclick={onchallenge}>
					<Icon name="send" size={18} /> Challenge a friend
				</button>
				<p class="sent" role="status">
					{sentTo ? `Sent to ${sentTo}.` : 'They get three goes at the very same picnic.'}
				</p>
			{/if}
			<div class="more">
				<button type="button" class="button-quiet" onclick={onplay}>Play just for fun</button>
				<button type="button" class="button-quiet" onclick={onstamps}>Your stamps</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.results {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 24px;
		padding: 18px 22px calc(env(safe-area-inset-bottom) + 26px);
	}

	p {
		margin: 0;
	}

	.verdict {
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		color: var(--colour-text-muted);
	}

	.total {
		margin: 4px 0 6px;
		font-family: var(--font-display);
		font-size: min(4.4706rem, 96px);
		line-height: 1;
		font-weight: var(--weight-display-l);
		letter-spacing: -0.04em;
		font-variant-numeric: tabular-nums;
	}

	.haul {
		text-wrap: pretty;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.new-stamp {
		display: flex;
		align-items: center;
		gap: 14px;
		width: 100%;
		padding: 12px 16px 12px 14px;
		border: 0;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-text);
		text-align: left;
	}

	.new-stamp b {
		display: block;
		font-size: var(--text-caption);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
	}

	.stuck {
		flex: none;
		width: 62px;
		rotate: -5deg;
		filter: drop-shadow(0 2px 3px rgb(42 24 14 / 0.35));
		animation: stick 0.5s 1.1s cubic-bezier(0.2, 1.4, 0.4, 1) both;
	}

	@keyframes stick {
		from {
			opacity: 0;
			scale: 1.9;
			rotate: 14deg;
		}
	}

	h2 {
		margin: 0 0 10px;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		line-height: 1.15;
		font-weight: var(--weight-display-m);
	}

	.goes,
	.versus {
		display: grid;
		grid-auto-columns: 1fr;
		grid-auto-flow: column;
		margin: 0;
		padding: 0;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		list-style: none;
	}

	li {
		display: grid;
		justify-items: center;
		gap: 3px;
		padding: 12px 0;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	li + li {
		border-left: var(--hairline) solid var(--colour-separator);
	}

	.best {
		color: var(--colour-text);
	}

	.dollars {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		line-height: 1.1;
		font-weight: var(--weight-display-m);
		font-variant-numeric: tabular-nums;
	}

	.unsaved {
		display: grid;
		gap: 12px;
		padding: 14px 16px;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		font-size: var(--text-small);
	}

	.best .dollars {
		color: var(--colour-accent);
	}

	.actions {
		display: grid;
		justify-items: center;
		gap: 6px;
	}

	.send {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}

	.sent {
		padding-top: 4px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.more {
		display: flex;
		justify-content: center;
		gap: 20px;
	}

	.actions .button-primary {
		box-sizing: border-box;
		width: 100%;
	}

	@media (prefers-reduced-motion: reduce) {
		.stuck {
			animation: none;
		}
	}
</style>
