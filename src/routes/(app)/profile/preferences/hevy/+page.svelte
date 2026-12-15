<script lang="ts">
	/**
	 * Preferences › Hevy. Laid out like iOS Settings: when connected, the account and its exercise
	 * list (with Refresh) and Disconnect; otherwise three short steps and the key field.
	 */
	import { enhance } from '$app/forms';
	import { formatPostTime } from '#lib/time.js';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import PasswordField from '#lib/ui/PasswordField.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const connecting = save();
	const refreshing = save();
	const leaving = save();

	// Disconnect takes two taps.
	let armed = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	function arm(event: MouseEvent) {
		if (armed) return;
		event.preventDefault();
		armed = true;
		clearTimeout(timer);
		timer = setTimeout(() => (armed = false), 4000);
	}

	const HEVY_SETTINGS = 'https://hevy.com/settings';
</script>

<svelte:head>
	<title>Hevy · home base</title>
</svelte:head>

<PageHeader title="Hevy">
	{#snippet lead()}
		<a class="button-quiet" href="/profile/preferences"
			><Icon name="back" size={18} /> Preferences</a
		>
	{/snippet}
</PageHeader>

{#if !data.ready}
	<p class="footer-note">Hevy isn’t set up on this server yet.</p>
{:else if data.link}
	<section aria-labelledby="account-heading">
		<h2 id="account-heading" class="group-title">Connected</h2>
		<ul class="grouped">
			<li class="grouped-row">
				<span class="grouped-label">Account</span>
				<span class="grouped-value">{data.link.name || 'Hevy'}</span>
			</li>
			<li class="grouped-row">
				<span class="grouped-label"
					>Exercises{#if data.link.at}<span class="grouped-sub"
							>Updated {formatPostTime(new Date(data.link.at)).toLowerCase()}</span
						>{/if}</span
				>
				<span class="grouped-value">{form?.refreshed ?? data.link.exercises}</span>
			</li>
		</ul>
		<p class="footer-note">
			Workouts you build are made from these and sent to your Hevy as routines. Added a custom
			exercise in Hevy? Refresh to use it here.
		</p>
		{#if form?.refresh?.message}<p class="field-error" role="alert">{form.refresh.message}</p>{/if}
		<div class="actions">
			<form method="POST" action="?/refresh" use:enhance={refreshing.enhance}>
				<button class="button-secondary" disabled={refreshing.busy}
					>{refreshing.busy ? 'Refreshing…' : 'Refresh exercises'}</button
				>
			</form>
			<form method="POST" action="?/disconnect" use:enhance={leaving.enhance}>
				<button class="button-quiet disconnect" class:armed onclick={arm} disabled={leaving.busy}
					>{armed ? 'Disconnect Hevy?' : 'Disconnect'}</button
				>
			</form>
		</div>
	</section>
{:else}
	<section aria-labelledby="connect-heading">
		<h2 id="connect-heading" class="group-title">Connect Hevy</h2>
		<GlassCard>
			<ol class="steps">
				<li>
					In Hevy on the web, open <a href={HEVY_SETTINGS} target="_blank" rel="noreferrer"
						>Settings › Developer</a
					>. It needs Hevy Pro.
				</li>
				<li>Copy your API key.</li>
				<li>Paste it below.</li>
			</ol>
			<form method="POST" action="?/connect" class="form-stack" use:enhance={connecting.enhance}>
				<PasswordField
					label="API key"
					name="key"
					autocomplete="off"
					error={form?.connect?.message}
				/>
				<button class="button-primary" disabled={connecting.busy}
					>{connecting.busy ? 'Connecting…' : 'Connect'}</button
				>
			</form>
		</GlassCard>
		<p class="footer-note">
			Your key is encrypted and only you can use it. home base uses it to read your exercises and
			recent workouts and to add routines, never to change or delete your workouts.
		</p>
	</section>
{/if}

<style>
	section {
		margin-bottom: var(--space-2xl);
	}

	.footer-note {
		margin: var(--space-s) var(--space-m) 0;
		color: var(--colour-text-muted);
		font-size: var(--text-caption);
		line-height: 1.4;
	}

	.steps {
		margin: 0 0 var(--space-m);
		padding-left: 1.2em;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.grouped-sub {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.actions {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: var(--space-l);
	}

	.disconnect.armed {
		color: var(--colour-danger, var(--colour-accent));
		font-weight: var(--weight-medium);
	}
</style>
