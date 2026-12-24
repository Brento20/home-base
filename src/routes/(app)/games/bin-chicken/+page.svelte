<script lang="ts">
	/** Bin Chicken: your home's picnic today. */
	import Picnic from '#lib/features/binchicken/Picnic.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Picnic day={data.day} me={data.me.id} people={data.household.members} friends={data.friends} />
