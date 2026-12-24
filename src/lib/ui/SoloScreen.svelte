<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Back } from './back.js';
	import BackLink from './BackLink.svelte';

	interface Props {
		title: string;
		/** One or two sentences under the title. */
		lead?: string;
		/** Top left, where it is on every other screen; the rest of the page is centred below it. */
		back?: Back;
		/** Quiet links under the content, e.g. "Already have an account?" */
		footer?: Snippet;
		children?: Snippet;
	}

	let { title, lead, back, footer, children }: Props = $props();
</script>

<!-- One task per screen, centred, with no tab bar: sign up, sign in, profile, build or join. -->
<main class="solo" data-page>
	{#if back}<div class="top"><BackLink {...back} /></div>{/if}
	<div class="column">
		<header>
			<h1>{title}</h1>
			{#if lead}<p class="lead">{lead}</p>{/if}
		</header>
		{@render children?.()}
		{#if footer}<footer>{@render footer()}</footer>{/if}
	</div>
</main>

<style>
	.solo {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		padding: calc(env(safe-area-inset-top) + 28px) var(--page-gutter)
			calc(env(safe-area-inset-bottom) + 32px);
	}

	.column {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: var(--space-l);
		width: 100%;
		max-width: 420px;
		margin: auto;
	}

	.top {
		margin: -10px -4px var(--space-m);
	}

	h1 {
		font-size: var(--text-event-title);
		line-height: 1.05;
		font-family: var(--font-display);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		text-wrap: balance;
	}

	.lead {
		margin-top: var(--space-s);
		max-width: 34ch;
		color: var(--colour-text-muted);
		text-wrap: pretty;
	}

	footer {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		text-align: center;
	}

	/* No underlines: an accent link with a full-height tap area, like the rest of the app. */
	footer :global(a) {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		padding: 0 4px;
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
		text-decoration: none;
	}
</style>
