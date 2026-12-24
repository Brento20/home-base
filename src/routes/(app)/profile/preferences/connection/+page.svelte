<script lang="ts">
	/**
	 * Slow requests on this phone (connection-log.ts), for working out why something took a while.
	 * Reached by a quiet grey link at the foot of Preferences, nowhere else.
	 */
	import ConnectionLog from '#lib/features/account/ConnectionLog.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
</script>

<svelte:head>
	<title>Connection · home base</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader title="Connection" back={{ href: '/profile/preferences', name: 'Preferences' }} />

<ConnectionLog />
