<script lang="ts">
	/**
	 * Preferences: how home base looks and behaves for you, and only you (your housemates keep
	 * their own). Notifications on this phone, appearance (light or dark, the background through
	 * the day), then calmer screens and Today (display preferences). Everything saves as you tap.
	 * Connected apps (Apple Calendar sync, Apple Health, Hevy) each have a page of their own. A quiet
	 * link at the foot opens the connection log.
	 */
	import AppearanceSettings from '#lib/features/account/AppearanceSettings.svelte';
	import DisplaySettings from '#lib/features/account/DisplaySettings.svelte';
	import { GOALS_READY } from '#lib/features/goals/goal.js';
	import NotificationSettings from '#lib/features/notifications/NotificationSettings.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Preferences · home base</title>
</svelte:head>

<PageHeader
	title="Preferences"
	back={{ href: '/profile', name: 'You & friends' }}
	intro="Just for you: your housemates keep their own. Changes save as you tap."
/>

<NotificationSettings pushKey={data.pushKey} sampleMode={data.sampleMode} />

<section class="calendars" aria-labelledby="calendars-heading">
	<h2 id="calendars-heading" class="group-title">Connected apps</h2>
	<ul class="grouped">
		<li>
			<a class="grouped-row" href="/profile/preferences/calendars"
				><span class="grouped-label">Apple Calendar</span><span class="grouped-chevron"
					><Icon name="chevron" size={16} /></span
				></a
			>
		</li>
		<li>
			<a class="grouped-row" href="/profile/preferences/health"
				><span class="grouped-label">Apple Health</span><span class="grouped-chevron"
					><Icon name="chevron" size={16} /></span
				></a
			>
		</li>
		<li>
			<a class="grouped-row" href="/profile/preferences/hevy"
				><span class="grouped-label">Hevy</span><span class="grouped-chevron"
					><Icon name="chevron" size={16} /></span
				></a
			>
		</li>
	</ul>
</section>

<AppearanceSettings />

<DisplaySettings saved={data.display} />

<!-- Tucked away at the foot: the record of slow requests, for when something feels sluggish. Goals too, while
     they're being tried out (GOALS_READY). -->
<p class="footnote">
	<a href="/profile/preferences/connection">Connection log</a>
	{#if !GOALS_READY}<a href="/goal">Goals, early</a>{/if}
</p>

<style>
	.calendars {
		margin-bottom: var(--space-xl);
	}

	.footnote {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 var(--space-l);
		margin: var(--space-xl) 0 0;
		text-align: center;
		font-size: var(--text-caption);
	}

	.footnote a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap-target);
		color: var(--colour-text-faint);
		text-decoration: none;
	}
</style>
