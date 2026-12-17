<script lang="ts">
	/**
	 * Keen to try: mark a recipe you'd like to make some other night, and see who else is keen.
	 * It lands on Plan dinner's Keen to try shelf with your face on it; rating the recipe (you've
	 * made it) takes your mark off. Saves straight away, the change showing at once.
	 */
	import { enhance } from '$app/forms';
	import Avatar from '#lib/ui/Avatar.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { Profile } from '#lib/types.js';

	interface Props {
		/** Who's keen, the earliest first (profile ids). */
		keen: string[];
		people: Profile[];
		meId: string;
	}

	let { keen, people, meId }: Props = $props();

	const toggling = save<boolean>({
		optimistic: ({ formData }) => formData.get('keen') === 'yes',
		serial: true
	});

	const mine = $derived(toggling.pending ?? keen.includes(meId));
	const others = $derived(
		people.filter((person) => person.id !== meId && keen.includes(person.id))
	);
	const names = $derived(others.map((person) => person.displayName));
	const whoElse = $derived(
		names.length === 0
			? ''
			: `${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`} ${
					names.length === 1 ? 'is' : 'are'
				} keen${mine ? ' too' : ''}`
	);
</script>

<form method="POST" action="?/keen" class="keen" use:enhance={toggling.enhance}>
	<input type="hidden" name="keen" value={mine ? 'no' : 'yes'} />
	<button class="toggle" class:on={mine} aria-pressed={mine}>
		<Icon name="bookmark" size={18} filled={mine} />
		Keen to try
	</button>
	{#if others.length}
		<span class="others">
			<span class="faces" aria-hidden="true">
				{#each others as person (person.id)}<Avatar {person} size={22} ring />{/each}
			</span>
			{whoElse}
		</span>
	{/if}
</form>

<style>
	.keen {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 14px;
	}

	.toggle {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: var(--tap-target);
		padding: 0 16px;
		border: var(--hairline) solid var(--colour-separator-strong);
		border-radius: var(--radius-pill);
		background: none;
		color: var(--colour-text);
		font: inherit;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
	}

	.toggle.on {
		border-color: var(--colour-accent-edge);
		background: var(--colour-accent-soft);
	}

	.toggle :global(svg) {
		color: var(--colour-accent);
	}

	.others {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.faces {
		display: flex;
		gap: 6px;
	}
</style>
