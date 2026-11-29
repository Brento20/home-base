<script lang="ts">
	/**
	 * Slow requests on this phone (connection-log.ts), for working out why something took a while.
	 * Deliberately linked from nowhere: open it by its address when asked for the readout.
	 */
	import ConnectionLog from '#lib/features/account/ConnectionLog.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
</script>

<svelte:head>
	<title>Connection · home base</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader title="Connection">
	{#snippet lead()}
		<a class="button-quiet" href="/profile/preferences"
			><Icon name="back" size={18} /> Preferences</a
		>
	{/snippet}
</PageHeader>

<ConnectionLog />
