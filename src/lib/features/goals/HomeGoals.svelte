<script lang="ts">
	/**
	 * Goals people at home have chosen to share: the goal, the step and how it's going, and
	 * nothing else (no why, notes or days). Yours opens; theirs is just to cheer on.
	 */
	import Avatar from '#lib/ui/Avatar.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { Profile } from '#lib/types.js';
	import Daruma from './Daruma.svelte';
	import type { SharedGoal } from './goal.js';
	import { countLine } from './words.js';

	interface Props {
		goals: SharedGoal[];
		people: Profile[];
		me: string;
		/** The year now: a goal for the next one hasn't started. */
		year: number;
	}

	let { goals, people, me, year }: Props = $props();
	const rows = $derived(
		goals.flatMap((goal) => {
			const person = people.find((entry) => entry.id === goal.profileId);
			return person ? [{ goal, person }] : [];
		})
	);
</script>

{#snippet inside({ goal, person }: (typeof rows)[number])}
	<Avatar {person} size={30} />
	<span class="grouped-label"
		>{goal.title}<span class="grouped-sub"
			>{person.id === me ? 'You' : person.displayName} · {goal.step} · {goal.reached
				? 'got there'
				: goal.year > year
					? `starts in ${goal.year}`
					: countLine(goal.done, goal.times, goal.per)}</span
		></span
	>
	<Daruma eyes={goal.reached ? 2 : 1} size={38} />
{/snippet}

{#if rows.length}
	<section aria-labelledby="goals-heading">
		<h2 id="goals-heading" class="section-label section-heading">Goals</h2>
		<ul class="grouped">
			{#each rows as row (row.person.id)}
				<li>
					{#if row.person.id === me}
						<a class="grouped-row" href="/goal"
							>{@render inside(row)}<span class="grouped-chevron"
								><Icon name="chevron" size={16} /></span
							></a
						>
					{:else}
						<div class="grouped-row">{@render inside(row)}</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section {
		margin-top: var(--space-xl);
	}

	.section-label {
		margin-bottom: var(--space-s);
	}
</style>
