<script lang="ts">
	/**
	 * Delete my account: what goes, what stays with the home, then your password. It opens for
	 * anyone signed in, with a home or not (stage.ts). The form is a plain one, like Sign out, so
	 * the page after it starts afresh with nothing of theirs in memory.
	 */
	import { page } from '$app/state';
	import { forgetData } from '#lib/data/client.js';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import PasswordField from '#lib/ui/PasswordField.svelte';
	import SoloScreen from '#lib/ui/SoloScreen.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let sending = $state(false);

	const CONTACT = 'brenton.weaver@gmail.com';
	const back = $derived(
		!data.hasHome
			? { href: '/setup', name: 'Welcome home' }
			: page.url.searchParams.get('from') === 'profile'
				? { href: '/profile/details', name: 'Details and account' }
				: { href: '/home', name: 'Home' }
	);

	function send() {
		sending = true;
		// The copies kept on this phone go too. If the password's wrong they're just fetched again.
		void forgetData({ onPhone: true });
	}
</script>

<svelte:head>
	<title>Delete my account · home base</title>
</svelte:head>

<SoloScreen title="Delete my account" lead="This happens straight away and can’t be undone." {back}>
	<div class="stack">
		<section aria-labelledby="goes-heading">
			<h2 id="goes-heading" class="section-label caption-label">What’s deleted</h2>
			<ul>
				{#each data.words.goes as line (line)}<li>{line}</li>{/each}
			</ul>
		</section>

		{#if data.words.stays.length}
			<section aria-labelledby="stays-heading">
				<h2 id="stays-heading" class="section-label caption-label">What stays with your home</h2>
				<ul>
					{#each data.words.stays as line (line)}<li>{line}</li>{/each}
				</ul>
			</section>
		{/if}

		{#if data.words.warning}<p class="warning">{data.words.warning}</p>{/if}

		<p>
			Want a copy first? <a href="/account/export" download data-sveltekit-reload
				>Download my data</a
			>
		</p>

		{#if data.ready}
			<GlassCard>
				<form method="POST" class="form-stack" onsubmit={send}>
					<PasswordField
						label="Your password"
						autocomplete="current-password"
						error={form?.message}
						hint={data.sampleMode
							? 'This is sample data, so nothing is really deleted.'
							: 'So we know it’s you.'}
					/>
					<button class="button-secondary delete" disabled={sending}>
						{sending ? 'Deleting…' : 'Delete my account for good'}
					</button>
				</form>
			</GlassCard>
			{#if !data.sampleMode}
				<p class="forgot">
					Don’t remember it? <a href="/account/password">Set a new password</a> first.
				</p>
			{/if}
		{:else}
			<p>
				Accounts can’t be deleted from here just now. Email <a href="mailto:{CONTACT}">{CONTACT}</a>
				from the address you signed up with and it’ll be done within 30 days.
			</p>
		{/if}
	</div>
</SoloScreen>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 0;
		padding-left: 1.2em;
	}

	.warning {
		font-weight: var(--weight-medium);
	}

	.delete {
		color: var(--colour-danger);
	}

	.forgot {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
</style>
