<script lang="ts">
	/**
	 * You: everything about your account in one sheet, opened from your face at the top of Home
	 * (the iOS account button). Who you are and your friends first, then how the app behaves for
	 * you, the home's settings, help and your data, and deleting your account on its own, in red.
	 * Home itself keeps to the house. The rows are links that are always in the page, so the sheet
	 * is a shortcut, never the only way in.
	 */
	import type { ComponentProps } from 'svelte';
	import { forgetData } from '#lib/data/client.js';
	import Avatar from '#lib/ui/Avatar.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';

	interface Props {
		open: boolean;
		onclose: () => void;
		me: ComponentProps<typeof Avatar>['person'];
		/** Friend requests waiting on you. */
		requests: number;
		sampleMode: boolean;
	}

	let { open, onclose, me, requests, sampleMode }: Props = $props();

	const FEEDBACK = 'brenton.weaver@gmail.com';
	const feedback = `mailto:${FEEDBACK}?subject=${encodeURIComponent('home base feedback')}`;
	const deleting = `mailto:${FEEDBACK}?subject=${encodeURIComponent(
		'Delete my home base account'
	)}&body=${encodeURIComponent(
		'Please delete my home base account. I’m writing from the email address I signed up with.'
	)}`;
</script>

{#snippet row(href: string, label: string, sub?: string, extra?: Record<string, string | boolean>)}
	<li>
		<a class="grouped-row" {href} {...extra}
			><span class="grouped-label"
				>{label}{#if sub}<span class="grouped-sub">{sub}</span>{/if}</span
			><span class="grouped-chevron"><Icon name="chevron" size={16} /></span></a
		>
	</li>
{/snippet}

<Sheet {open} title="You" {onclose}>
	<div class="you">
		<div class="me">
			<Avatar person={me} size={56} ring />
			<span class="who">
				<strong>{me.displayName}</strong>
				<a href="/profile/edit">Edit profile</a>
			</span>
		</div>

		<ul class="grouped" aria-label="You">
			{@render row(
				'/profile',
				'You & friends',
				requests
					? `${requests} friend ${requests === 1 ? 'request' : 'requests'} waiting`
					: 'Friends, postcards, friend codes'
			)}
			{@render row(
				'/profile/preferences',
				'Preferences',
				'How home base looks and behaves for you'
			)}
			{@render row('/profile/details', 'Details and account', 'Name, birthday, email, password')}
		</ul>

		<ul class="grouped" aria-label="This home">
			{@render row('/home/settings', 'Home settings', 'Who lives here, time zone, invites')}
			{@render row('/home/sitter', 'House-sitter link')}
		</ul>

		<ul class="grouped" aria-label="Help & privacy">
			{@render row(feedback, 'Send feedback or ask for help')}
			{@render row('/privacy', 'Privacy')}
			{@render row('/release-notes', 'Release notes')}
			{@render row('/account/export', 'Download my data', undefined, {
				download: true,
				'data-sveltekit-reload': true
			})}
		</ul>

		{#if !sampleMode}
			<form method="POST" action="/logout" onsubmit={() => forgetData({ onPhone: true })}>
				<button class="grouped-row sign-out">Sign out</button>
			</form>
		{/if}

		<ul class="grouped" aria-label="Your account">
			<li>
				<a class="grouped-row danger" href={deleting}
					><span class="grouped-label">Delete my account</span></a
				>
			</li>
		</ul>
		<p class="group-note">Deleting your account is done by email for now, within 30 days.</p>
	</div>
</Sheet>

<style>
	.you {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
		padding-bottom: var(--space-l);
	}

	.you .grouped {
		margin: 0;
	}

	.me {
		display: flex;
		align-items: center;
		gap: 14px;
		min-height: var(--tap-target);
	}

	.who {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.who strong {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.who a {
		align-self: flex-start;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.sign-out {
		width: 100%;
		border-radius: var(--radius-tile);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		justify-content: center;
	}

	form {
		margin: 0;
	}

	.group-note {
		margin: calc(-1 * var(--space-m)) 4px 0;
	}
</style>
