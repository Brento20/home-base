<script lang="ts">
	/**
	 * A quiet line beside a goal about drinking or mental health. Fixed words, never written or
	 * changed by the AI. The numbers are Australian (checked on lifeline.org.au and health.gov.au,
	 * December 2026), so they show only to homes there.
	 */
	import { homeSettings } from '#lib/home.js';
	import type { Theme } from './helpers.js';

	interface Props {
		theme: Theme;
		/** Someone may need this now: bigger, and it says so. */
		heavy?: boolean;
		/** While setting a goal: just what matters before starting. The rest is on its page. */
		brief?: boolean;
	}
	let { theme, heavy = false, brief = false }: Props = $props();
	const here = $derived(homeSettings().timeZone.startsWith('Australia/'));
</script>

<p class="support" class:heavy>
	{#if theme === 'drinking'}
		If you drink heavily most days, see a GP before you stop or cut right back, because stopping
		suddenly can make you unwell.
		{#if here && !brief}
			For a chat any time, the National Alcohol and Other Drug Hotline is
			<a href="tel:1800250015">1800 250 015</a>.
		{/if}
	{:else}
		{#if heavy}That sounds like a lot to carry, and a goal can wait.{/if}
		If things get heavy, talk to someone you trust or your GP.
		{#if here}
			Lifeline is there day and night on <a href="tel:131114">13 11 14</a>. In an emergency, call
			<a href="tel:000">000</a>.
		{:else}
			In an emergency, call your local emergency number.
		{/if}
	{/if}
</p>

<style>
	.support {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.heavy {
		margin-bottom: var(--space-l);
		font-size: var(--text-body);
		color: var(--colour-text);
	}

	a {
		white-space: nowrap;
		color: var(--colour-accent);
		text-decoration: none;
	}
</style>
