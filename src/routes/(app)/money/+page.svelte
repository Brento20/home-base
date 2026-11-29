<script lang="ts">
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import GroupCard from '#lib/features/expenses/GroupCard.svelte';
	import PersonalCard from '#lib/features/expenses/PersonalCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import RoundButton from '#lib/ui/RoundButton.svelte';
	import { kept } from '#lib/ui/kept.svelte.js';
	import { arrive, changed, glide, leave } from '#lib/ui/motion.js';
	import Reveal from '#lib/ui/Reveal.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The copy this phone kept until fresh data lands (src/lib/ui/kept.svelte.ts).
	const screen = kept(
		() => 'money',
		() => data.screen
	);
</script>

<svelte:head>
	<title>Money · home base</title>
</svelte:head>

<PageHeader title="Money">
	{#snippet action()}
		<RoundButton icon="plus" label="New group" href="/money/new" />
	{/snippet}
</PageHeader>

<Reveal
	of={screen}
	placeholder={[84, 84, { height: 124, heading: true }]}
	gap={14}
	label="Loading money"
>
	{#snippet children({ groups, personal })}
		{#if groups.length === 0}
			<span class="empty-motif"><IconEtching icon="split-expense" /></span>
			<p class="empty">
				Make a group for costs you share, like rent and groceries. Everyone in it can add expenses
				and see who owes whom.
			</p>
			<a class="button-primary" href="/money/new">Make a group</a>
		{:else}
			<div class="groups">
				{#each groups as group (group.id)}
					<div
						in:arrive
						out:leave
						animate:glide
						use:changed={`${group.name}|${group.myNetCents}|${group.memberIds.length}`}
					>
						<GroupCard {group} people={data.household.members} me={data.me.id} />
					</div>
				{/each}
			</div>
		{/if}

		<section class="yours" aria-labelledby="yours-heading">
			<h2 id="yours-heading" class="section-heading">Just you</h2>
			<PersonalCard personal={personal ?? null} />
			<a class="work-row" href="/money/work">
				<Icon name="suitcase" size={20} />
				<span class="work-text">
					<span>Work expenses</span>
					<span class="work-detail">Receipts and totals for tax time</span>
				</span>
				<Icon name="chevron" size={16} />
			</a>
		</section>
	{/snippet}
</Reveal>

<style>
	/* Empty screens get the cards' etched drawing, bolder, as their picture. */
	.empty-motif {
		display: block;
		width: 64px;
		margin-bottom: var(--space-m);
		--motif-colour: var(--colour-text);
		--motif-opacity: 0.22;
	}

	.empty {
		max-width: 32ch;
		margin-bottom: var(--space-l);
		color: var(--colour-text-muted);
	}

	.groups {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.yours {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: var(--space-xl);
	}

	.yours .section-heading {
		margin-bottom: 4px;
	}

	.work-row {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 10px 6px 10px 18px;
		color: var(--colour-text);
		text-decoration: none;
	}

	.work-row > :global(.icon) {
		color: var(--colour-text-muted);
	}

	.work-row > :global(.icon:last-child) {
		color: var(--colour-text-faint);
	}

	.work-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 2px;
	}

	.work-detail {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
</style>
