<script lang="ts">
	/**
	 * A reading page open to every stage (stage.ts), signed in or not: Privacy and Release notes.
	 * The back link goes Home for someone with a home; otherwise back where they came from (sign-up,
	 * the welcome screen). Put the page's sections inside; plain h2, h3, p, ul, ol and tables are
	 * styled here.
	 */
	import type { Snippet } from 'svelte';
	import PageHeader from './PageHeader.svelte';

	let {
		title,
		lead,
		stage,
		children
	}: { title: string; lead: string; stage: string; children: Snippet } = $props();

	const home = $derived(stage === 'ready');

	function back(event: MouseEvent) {
		if (home || history.length < 2) return;
		event.preventDefault();
		history.back();
	}
</script>

<main class="info" data-page>
	<PageHeader
		{title}
		back={{ href: home ? '/home' : '/welcome', name: home ? 'Home' : 'Back', onclick: back }}
		intro={lead}
	/>
	{@render children()}
</main>

<style>
	.info {
		max-width: 40rem;
		margin: 0 auto;
		padding: calc(env(safe-area-inset-top) + 28px) var(--page-gutter)
			calc(env(safe-area-inset-bottom) + 48px);
	}

	.info :global(section) {
		margin-top: var(--space-xl);
	}

	.info :global(h2) {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.info :global(h3) {
		margin-top: var(--space-l);
		font-size: var(--text-body);
		font-weight: var(--weight-medium);
		color: var(--colour-text-muted);
	}

	.info :global(section :is(p, ul, ol)) {
		margin-top: var(--space-s);
		line-height: 1.55;
		text-wrap: pretty;
	}

	.info :global(:is(ul, ol)) {
		display: flex;
		flex-direction: column;
		gap: var(--space-s);
		padding-left: 1.2em;
	}

	.info :global(ol) {
		list-style: decimal;
	}

	.info :global(ul) {
		list-style: disc;
	}

	.info :global(strong) {
		font-weight: var(--weight-medium);
	}

	.info :global(a:not(.button-quiet)) {
		color: var(--colour-accent);
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	/* A wide table scrolls on its own rather than widening the page. */
	.info :global(.table) {
		margin-top: var(--space-s);
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
	}

	.info :global(table) {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-caption);
		line-height: 1.45;
	}

	.info :global(:is(th, td)) {
		padding: 8px 10px 8px 0;
		text-align: left;
		vertical-align: top;
		border-bottom: var(--hairline) solid var(--colour-separator);
	}

	.info :global(th) {
		font-weight: var(--weight-medium);
		color: var(--colour-text-muted);
	}

	.info :global(code) {
		font-size: 0.92em;
		overflow-wrap: anywhere;
	}
</style>
