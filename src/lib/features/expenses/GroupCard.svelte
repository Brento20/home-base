<script lang="ts">
	/** One expense group on the Money tab: its name, who's in it, and where you stand. */
	import Avatar from '#lib/ui/Avatar.svelte';
	import CardRow from '#lib/ui/CardRow.svelte';
	import type { ExpenseGroupSummary, Profile } from '#lib/types.js';
	import { describeBetween, describeMyBalance } from './describe.js';

	interface Props {
		group: ExpenseGroupSummary;
		people: Profile[];
		me: string;
	}

	let { group, people, me }: Props = $props();

	const members = $derived(
		group.memberIds
			.map((id) => people.find((person) => person.id === id))
			.filter((person): person is Profile => Boolean(person))
	);
	// Two people: "Chris owes you $10.00". More: your overall position.
	const balanceText = $derived.by(() => {
		const others = members.filter((person) => person.id !== me);
		return members.length === 2 && others.length === 1
			? describeBetween(group.myNetCents, others[0].displayName)
			: describeMyBalance(group.myNetCents);
	});
	const tone = $derived(group.myNetCents > 0 ? 'owed' : group.myNetCents < 0 ? 'owe' : 'settled');
</script>

<CardRow kind="group-card" href="/money/{group.id}" title={group.name}>
	<span class="detail balance {tone}">{balanceText}</span>
	{#snippet end()}
		<span class="people" aria-label="{members.length} people">
			{#each members.slice(0, 4) as person, index (person.id)}
				<span class="stacked" style:z-index={4 - index}><Avatar {person} size={30} ring /></span>
			{/each}
		</span>
	{/snippet}
</CardRow>

<style>
	.balance.owed {
		color: var(--colour-text);
	}

	.people {
		display: flex;
	}

	/* Overlapping, first person on top. */
	.stacked {
		position: relative;
		display: flex;
		border-radius: 50%;
		/* Cuts each ring clear of the face it overlaps. */
		box-shadow: 0 0 0 4.5px var(--colour-ground);
	}

	.stacked:not(:first-child) {
		margin-left: -4px;
	}
</style>
