<script lang="ts">
	/** Three goes at a friend's picnic, from their challenge postcard. */
	import Picnic from '#lib/features/binchicken/Picnic.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Picnic day={data.day} challenge={data.challenge} me={data.me.id} people={data.household.members} />
