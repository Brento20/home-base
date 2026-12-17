<script lang="ts">
	/**
	 * Search expand, the iPhone's way: put this after a search field, in a `.search-row` with it.
	 * While you're searching, Cancel slides in beside the field and the field makes room; Cancel
	 * clears the search and puts the keyboard away, and the field takes the full width again.
	 *
	 *     <div class="search-row">
	 *       <label class="…">… <input onfocus={() => (searching = true)} …></label>
	 *       <SearchCancel shown={searching} oncancel={() => { query = ''; searching = false; }} />
	 *     </div>
	 */
	interface Props {
		shown: boolean;
		oncancel: () => void;
	}

	let { shown, oncancel }: Props = $props();
</script>

<!-- Pressing it doesn't take the keyboard's focus first, so the field can't close under the
     finger before the tap lands. -->
<button
	type="button"
	class="search-cancel"
	class:shown
	inert={!shown}
	onpointerdown={(event) => event.preventDefault()}
	onclick={() => {
		oncancel();
		(document.activeElement as HTMLElement | null)?.blur();
	}}>Cancel</button
>

<style>
	:global(.search-row) {
		display: flex;
		align-items: center;
	}

	:global(.search-row) > :global(:first-child) {
		flex: 1;
		min-width: 0;
	}

	/* Cheap on purpose: the field makes room in one step (no width animating, so the row isn't
	   re-measured every frame while the keyboard opens), and Cancel slides and fades in on the
	   compositor. Leaving, it fades first and only then gives the room back. */
	.search-cancel {
		flex: none;
		max-width: 0;
		min-height: var(--tap-target);
		margin-left: 0;
		padding: 0;
		overflow: hidden;
		border: 0;
		background: none;
		color: var(--colour-text);
		font: inherit;
		font-size: var(--text-body);
		font-weight: var(--weight-medium);
		white-space: nowrap;
		opacity: 0;
		transform: translateX(12px);
		transition:
			opacity 200ms var(--ease-out),
			transform 250ms var(--ease-out),
			max-width 0s 250ms,
			margin-left 0s 250ms;
	}

	.search-cancel.shown {
		max-width: 6em;
		margin-left: 14px;
		opacity: 1;
		transform: none;
		transition:
			opacity 200ms var(--ease-out),
			transform 250ms var(--ease-out),
			max-width 0s,
			margin-left 0s;
	}

	.search-cancel:global([data-pressed]) {
		opacity: 0.6;
	}

	@media (prefers-reduced-motion: reduce) {
		.search-cancel,
		.search-cancel.shown {
			transform: none;
			transition: opacity 200ms var(--ease-out);
		}
	}
</style>
