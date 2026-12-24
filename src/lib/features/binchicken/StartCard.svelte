<script lang="ts">
	/** Where today's picnic is, what goes wrong there and what's been packed. He stands on top of it. */
	import { challengeLine, standingLine, yourPick, type Challenge, type Day } from './day.js';
	import { FOOD } from './food.js';
	import { GOES, onTheRugs, type Picnic } from './picnic.js';
	import { NUISANCES, PLACES } from './places.js';

	interface Props {
		picnic: Picnic;
		day: Day;
		/** A friend's picnic instead of today's. */
		visit: Challenge | null;
		me: string;
		nameOf: (id: string) => string;
		/** The game's here to be played. */
		ready: boolean;
		/** A go's being started. */
		starting: boolean;
		/** Why it couldn't be. */
		trouble: string | null;
		onplay: () => void;
		onfun: () => void;
		onscores: () => void;
		onstamps: () => void;
		/** Null when there's nothing to send, or nobody to send it to. */
		onchallenge: (() => void) | null;
	}
	let {
		picnic,
		day,
		visit,
		me,
		nameOf,
		ready,
		starting,
		trouble,
		onplay,
		onfun,
		onscores,
		onstamps,
		onchallenge
	}: Props = $props();

	const place = $derived(PLACES[picnic.place]);
	const had = $derived((visit ?? day).goes.length);
	const done = $derived(had >= GOES);
	const standing = $derived(visit ? challengeLine(visit) : standingLine(day, me, nameOf));
	const toPick = $derived(!visit && yourPick(day, me) && !day.tomorrow);
	/** How it works, until you've been once. */
	const first = $derived(!Object.keys(day.stamps).length && !had);
</script>

<div class="top">
	<div>
		<p class="when">
			{#if visit}
				{visit.from}’s picnic
			{:else}
				Today’s picnic{day.pickedBy
					? `, picked by ${day.pickedBy === me ? 'you' : nameOf(day.pickedBy)}`
					: ''}
			{/if}
		</p>
		<h2>{place.name}</h2>
	</div>
	<button type="button" class="stamps" onclick={onstamps}>Stamps</button>
</div>
<ul class="rules">
	<li class="trouble">{place.trouble}</li>
	{#if picnic.nuisance}<li>{NUISANCES[picnic.nuisance]}</li>{/if}
	{#if first}
		<li>Turn too fast and the pile on your back topples.</li>
		<li>Only the bin counts. Bigger trips pay extra.</li>
	{/if}
	{#if standing}<li>{standing}{done && !toPick && !visit ? ' Next picnic tomorrow.' : ''}</li>{/if}
</ul>
<!-- svelte-ignore a11y_no_noninteractive_tabindex (it scrolls sideways, so the keyboard needs to reach it) -->
<ul class="shelf" aria-label="What’s been packed" tabindex="0">
	{#each onTheRugs(picnic) as kind (kind)}
		<li>
			<img src="/binchicken/food/{kind}.webp" alt={FOOD[kind].name} width="48" height="38" />
			<span>${FOOD[kind].dollars}</span>
		</li>
	{/each}
</ul>
{#if trouble}<p class="problem" role="alert">{trouble}</p>{/if}
<div class="buttons">
	{#if !ready}
		<button type="button" class="button-primary" disabled>Laying out the rugs…</button>
	{:else if visit && done}
		<a class="button-primary" href="/games/bin-chicken">Play today’s picnic</a>
		<button type="button" class="button-quiet" onclick={onfun}>Play again, just for fun</button>
	{:else if done}
		{#if toPick}
			<button type="button" class="button-primary" onclick={onscores}>Pick tomorrow’s place</button>
		{:else if onchallenge}
			<button type="button" class="button-primary" onclick={onchallenge}>Challenge a friend</button>
		{:else}
			<button type="button" class="button-primary" onclick={onfun}>Play again, just for fun</button>
		{/if}
		<div class="more">
			{#if !toPick}
				<button type="button" class="button-quiet" onclick={onscores}>Today’s scores</button>
			{/if}
			{#if toPick || onchallenge}
				<button type="button" class="button-quiet" onclick={onfun}>Play just for fun</button>
			{/if}
		</div>
	{:else}
		<button type="button" class="button-primary" disabled={starting} onclick={onplay}
			>{had ? `Go ${had + 1} of ${GOES}` : 'Play'}</button
		>
		{#if trouble}
			<button type="button" class="button-quiet" onclick={onfun}>Play just for fun</button>
		{:else if had && !visit}
			<button type="button" class="button-quiet" onclick={onscores}>Today’s scores</button>
		{/if}
	{/if}
</div>

<style>
	.top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.when {
		margin: 0;
		font-size: var(--text-caption, 13px);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
	}

	h2 {
		margin: 2px 0 0;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.05;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	.stamps {
		flex: none;
		min-height: var(--tap-target);
		margin: -6px -6px 0 0;
		padding: 0 14px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		color: var(--colour-text);
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
	}

	.rules {
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.trouble {
		color: var(--colour-text);
		font-weight: var(--weight-medium);
	}

	.problem {
		margin: 0;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
	}

	.buttons {
		display: grid;
		justify-items: center;
		gap: 2px;
		margin-bottom: -4px;
	}

	.more {
		display: flex;
		justify-content: center;
		gap: 20px;
	}

	.buttons .button-primary {
		box-sizing: border-box;
		width: 100%;
	}

	.shelf {
		display: flex;
		gap: 4px;
		margin: 0 -20px;
		padding: 0 20px;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
		touch-action: pan-x;
		list-style: none;
		mask: linear-gradient(90deg, transparent, #000 20px, #000 calc(100% - 34px), transparent);
	}

	.shelf::-webkit-scrollbar {
		display: none;
	}

	.shelf li {
		flex: none;
		display: grid;
		justify-items: center;
		font-size: var(--text-caption);
		line-height: 1.2;
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
	}

	.shelf img {
		display: block;
	}
</style>
