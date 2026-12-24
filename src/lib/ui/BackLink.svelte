<script lang="ts">
	/**
	 * The way back, the same everywhere: a chevron and the name of where it goes, top left. Pages
	 * get it from PageHeader (`back`), games from GameBar and one-task screens from SoloScreen, so
	 * nothing draws its own. A link when it knows where it's going; a button when it's "back to
	 * wherever you were".
	 */
	import Icon from './Icon.svelte';
	import type { Back } from './back.js';

	let { href, name, onclick }: Back = $props();
</script>

{#if href}
	<a class="button-quiet back-link" {href} {onclick}><Icon name="back" size={18} /> {name}</a>
{:else}
	<button type="button" class="button-quiet back-link" {onclick}
		><Icon name="back" size={18} /> {name}</button
	>
{/if}
