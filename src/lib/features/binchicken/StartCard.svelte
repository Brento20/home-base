<script lang="ts">
	/** Where today's picnic is, what goes wrong there and what's been packed. He stands on top of it. */
	import { FOOD } from './food.js';
	import { bestOf, type Tally } from './phone.js';
	import { GOES, onTheRugs, type Picnic } from './picnic.js';
	import { NUISANCES, PLACES } from './places.js';

	interface Props {
		picnic: Picnic;
		goes: Tally[];
		ready: boolean;
		onplay: () => void;
		onstamps: () => void;
	}
	let { picnic, goes, ready, onplay, onstamps }: Props = $props();

	const place = $derived(PLACES[picnic.place]);
	const done = $derived(goes.length >= GOES);
	const button = $derived(
		done ? 'Play again, just for fun' : goes.length ? `Go ${goes.length + 1} of ${GOES}` : 'Play'
	);
</script>

<div class="top">
	<div>
		<p class="when">Today’s picnic</p>
		<h2>{place.name}</h2>
	</div>
	<button type="button" class="stamps" onclick={onstamps}>Stamps</button>
</div>
<ul class="rules">
	<li class="trouble">{place.trouble}</li>
	{#if picnic.nuisance}<li>{NUISANCES[picnic.nuisance]}</li>{/if}
	{#if goes.length}
		<li>
			{bestOf(goes) ? `Your best today is $${bestOf(goes)}.` : 'Nothing in the bin yet today.'}{done
				? ' Next picnic tomorrow.'
				: ''}
		</li>
	{:else}
		<li>Turn too fast and the pile on your back topples.</li>
		<li>Only the bin counts. Bigger trips pay extra.</li>
	{/if}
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
<button type="button" class="button-primary" disabled={!ready} onclick={onplay}>
	{ready ? button : 'Laying out the rugs…'}
</button>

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
		font-size: 29px;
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
		font-size: 13px;
		line-height: 1.2;
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
	}

	.shelf img {
		display: block;
	}
</style>
