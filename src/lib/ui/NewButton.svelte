<script lang="ts" module>
	import type { IconName } from './Icon.svelte';
	import type { GlyphId } from '#lib/icons/glyphs.js';

	export interface NewChoice {
		label: string;
		sub?: string;
		icon: IconName | GlyphId;
		href?: string;
		onselect?: () => void;
	}
</script>

<script lang="ts">
	/**
	 * The + at the top right of a tab, where every tab keeps it. When there's one thing to add it's
	 * RoundButton straight to it; when there are a few, this: the same round accent +, opening a
	 * short "New" sheet of what you can add from here. Each choice is a link (always in the page,
	 * so nothing is only reachable through the sheet), or an action on this page (focusing a
	 * field, say).
	 */
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	interface Props {
		/** For screen readers: "New task, plan or note". */
		label: string;
		choices: NewChoice[];
	}

	let { label, choices }: Props = $props();
	let open = $state(false);
</script>

<button
	type="button"
	class="round-accent"
	aria-label={label}
	aria-haspopup="dialog"
	data-still="plus"
	onclick={() => (open = true)}
>
	<Icon name="plus" size={20} />
</button>

<Sheet {open} title="New" onclose={() => (open = false)}>
	<ul class="grouped choices">
		{#each choices as choice (choice.label)}
			<li>
				{#if choice.href}
					<a class="grouped-row" href={choice.href} onclick={() => (open = false)}>
						<span class="grouped-icon choice-icon"><Icon name={choice.icon} size={18} /></span>
						<span class="grouped-label"
							>{choice.label}{#if choice.sub}<span class="grouped-sub">{choice.sub}</span
								>{/if}</span
						>
						<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
					</a>
				{:else}
					<button
						type="button"
						class="grouped-row"
						onclick={() => {
							open = false;
							choice.onselect?.();
						}}
					>
						<span class="grouped-icon choice-icon"><Icon name={choice.icon} size={18} /></span>
						<span class="grouped-label"
							>{choice.label}{#if choice.sub}<span class="grouped-sub">{choice.sub}</span
								>{/if}</span
						>
					</button>
				{/if}
			</li>
		{/each}
	</ul>
</Sheet>

<style>
	.choices {
		margin: 0 0 var(--space-l);
	}

	.choice-icon {
		--icon-colour: var(--colour-fill-strong);
		color: var(--colour-text);
	}

	button.grouped-row {
		width: 100%;
		border: 0;
		background: none;
		text-align: left;
	}
</style>
