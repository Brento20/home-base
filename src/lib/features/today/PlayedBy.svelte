<script lang="ts">
	/** Who you know has had today's game: a few faces, never how they went, and how many. */
	interface Props {
		faces: { initials: string; colour: string }[];
		played: number;
		/** Said instead of how many. */
		line?: string;
	}

	let { faces, played, line }: Props = $props();
</script>

{#if faces.length}
	<span class="faces">
		{#each faces as face, index (index)}
			<span class="face" style:--face={face.colour}>{face.initials}</span>
		{/each}
	</span>
{/if}
{line ?? (played ? `${played} ${played === 1 ? 'person' : 'people'} played` : 'Be the first today')}

<style>
	.faces {
		display: flex;
		margin-right: 2px;
	}

	.face {
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: var(--face);
		box-shadow: 0 0 0 1.5px var(--colour-ground);
		color: #1d1606;
		font-size: 10px;
		font-weight: var(--weight-strong);
	}

	.face + .face {
		margin-left: -6px;
	}
</style>
