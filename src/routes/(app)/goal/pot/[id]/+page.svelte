<script lang="ts">
	/**
	 * A savings pot kept after its goal was let go: just the money, with nothing left of the goal
	 * but its name. Yours alone, as it always was.
	 */
	import GoalMoney from '#lib/features/goals/GoalMoney.svelte';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.pot.title} · home base</title>
</svelte:head>

<PageHeader title={data.pot.title} back={{ href: '/money', name: 'Money' }} />
<GoalMoney goal={data.pot} today={data.today} problem={form?.savings} />
<ConfirmDelete action="?/delete" label="Delete this pot" confirmLabel="Tap again to delete it" />
