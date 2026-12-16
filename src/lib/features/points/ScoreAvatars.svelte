<script lang="ts">
	import { reform } from '#lib/ui/motion.js';
	import Avatar from '#lib/ui/Avatar.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { Profile, Score } from '#lib/types.js';
	import { scoreParts } from './score-line.js';

	interface Props {
		people: Profile[];
		/** Null while the screen's data is on its way: just the faces, no words yet. */
		scores: Score[] | null;
		/** The person reading, who is "you" in the line. */
		me: string;
	}

	let { people, scores, me }: Props = $props();

	const parts = $derived(scores ? scoreParts(people, scores, me) : null);
	const words = $derived(parts?.map((part) => `${part.name} ${part.points}`).join(', ') ?? '');
</script>

<!-- This week's scores in words, highest first, beside the faces: a tap opens the scoreboard. -->
<a class="score-line" href="/points">
	<span class="faces" aria-hidden="true">
		{#each people as person (person.id)}<Avatar {person} size={26} ring />{/each}
	</span>
	<span class="visually-hidden">Scores this week: </span>
	{#if parts}
		{#key words}
			<span class="words" in:reform>
				{#each parts as part, index (part.id)}{index > 0 ? ', ' : ''}<b>{part.name} {part.points}</b
					>{/each}
			</span>
		{/key}
	{:else}
		<span class="words waiting" aria-hidden="true">&nbsp;</span>
	{/if}
	<Icon name="chevron-right" size={14} />
</a>

<style>
	.score-line {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-height: var(--tap-target);
		padding-left: 4px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		text-decoration: none;
	}

	/* Side by side, each ring clear of the next. */
	.faces {
		display: flex;
		gap: 10px;
	}

	.words b {
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
		color: var(--colour-text);
	}

	.waiting {
		min-width: 6em;
	}
</style>
