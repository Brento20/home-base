<script lang="ts">
	/**
	 * Before there's a goal: what a Daruma is and how it goes, told by the doll itself with no
	 * eyes, one and two, so painting the first eye makes sense when they get to it. After letting a
	 * goal go they land here too, with a kind word instead of the introduction.
	 */
	import { GOALS } from '#lib/copy/voice.js';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import Daruma from './Daruma.svelte';

	interface Props {
		year: number;
		/** They've just let one go. */
		again?: boolean;
		/** Its savings pot, if that stayed in Money. */
		pot?: string | null;
	}

	let { year, again = false, pot = null }: Props = $props();
</script>

<div class="opening">
	<Daruma eyes={0} size={196} tippable arrives />
	<h2>{again ? GOALS.start.again.title : GOALS.start.title(year)}</h2>
	<p>{again ? GOALS.start.again.intro : GOALS.start.intro}</p>
	{#if again && pot}
		<a class="button-quiet" href="/goal/pot/{encodeURIComponent(pot)}"
			>Your savings are still in Money</a
		>
	{/if}
</div>

<ol>
	{#each GOALS.start.steps as step, index (step.title)}
		<li>
			<Daruma eyes={index as 0 | 1 | 2} size={64} />
			<div>
				<h3>{step.title}</h3>
				<p>{step.line}</p>
			</div>
		</li>
	{/each}
</ol>
<p class="private">{GOALS.start.private}</p>

<ActionDock>
	<a class="button-primary act" href="/goal/new">{again ? 'Start a new goal' : 'Start your goal'}</a
	>
</ActionDock>

<style>
	.opening {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
	}

	h2 {
		margin: var(--space-l) 0 0;
		font-family: var(--font-display);
		font-size: var(--text-event-title);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		line-height: 1.05;
		text-wrap: balance;
	}

	p {
		margin: 0;
		color: var(--colour-text-muted);
		text-wrap: pretty;
	}

	.opening p {
		margin-top: var(--space-m);
		text-wrap: balance;
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
		margin: var(--space-xl) 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-m);
	}

	li div {
		min-width: 0;
	}

	h3 {
		margin: 0 0 2px;
		font-size: var(--text-body);
		font-weight: var(--weight-strong);
	}

	.private {
		margin-top: var(--space-xl);
		font-size: var(--text-small);
		text-align: center;
	}

	.act {
		flex: 1;
	}
</style>
