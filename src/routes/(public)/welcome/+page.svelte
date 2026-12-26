<script lang="ts">
	import { page } from '$app/state';
	import GlassCard from '#lib/ui/GlassCard.svelte';
</script>

<svelte:head>
	<title>home base</title>
</svelte:head>

<main class="landing" data-page>
	<div class="hero">
		<p class="wordmark">home base</p>
		{#if page.url.searchParams.has('deleted')}
			<p class="gone" role="status">Your account is deleted. Look after yourself.</p>
		{/if}
		<h1>The plans, chores and lists for the people you live with.</h1>
		<p class="lead">
			One calm place for what’s on this week, whose turn it is, and the wifi password.
		</p>
	</div>

	<GlassCard padding="var(--space-m)">
		<div class="actions">
			<a class="button-primary button-block" href="/signup">Sign up</a>
			<a class="button-secondary button-block" href="/login">Sign in</a>
		</div>
	</GlassCard>
	<p class="fine"><a href="/privacy">Privacy</a></p>
</main>

<style>
	.landing {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: var(--space-2xl);
		max-width: 440px;
		min-height: 100dvh;
		margin: 0 auto;
		padding: calc(env(safe-area-inset-top) + 18vh) var(--page-gutter)
			calc(env(safe-area-inset-bottom) + 28px);
	}

	.fine {
		margin-top: calc(var(--space-2xl) * -1 + var(--space-m));
		text-align: center;
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
	}

	.wordmark {
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
	}

	.gone {
		margin-top: var(--space-m);
	}

	h1 {
		margin-top: var(--space-m);
		font-size: clamp(2rem, 9vw, 2.5882rem);
		line-height: 1.06;
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		text-wrap: balance;
		font-family: var(--font-display);
	}

	.lead {
		margin-top: var(--space-m);
		max-width: 32ch;
		color: var(--colour-text-muted);
		text-wrap: pretty;
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
</style>
