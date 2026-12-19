<script lang="ts">
	/**
	 * Who's bringing what, on a plan: each thing with whoever said they'd bring it, or "I'll bring
	 * it" while it's up for grabs, and a line to add something. Anyone on the plan can add and
	 * claim, invited homes included, each from their own phone. A claim shows at once; the
	 * person's face settles in where the button was.
	 */
	import { enhance } from '$app/forms';
	import Avatar from '#lib/ui/Avatar.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { save, SaveEach } from '#lib/ui/save.svelte.js';
	import { BRING_LABEL_MAX, type BringItem } from './bring.js';

	interface Person {
		id: string;
		displayName: string;
		initials: string;
		accentColour: string;
		avatarUrl: string | null;
	}

	interface Props {
		items: BringItem[];
		people: Person[];
		meId: string;
		/** A note from the last save that didn't go ("Someone's already bringing that"). */
		message?: string | null;
	}

	let { items, people, meId, message = null }: Props = $props();

	const claims = new SaveEach<boolean>({
		optimistic: ({ formData }) => formData.get('claim') === 'yes',
		serial: true
	});
	const adding = save({ reset: true });
	const removing = new SaveEach();

	const personFor = (id: string | null) => people.find((person) => person.id === id) ?? null;
	const claimedBy = (item: BringItem) => {
		const pending = claims.pending(item.id);
		return pending === undefined ? item.claimedBy : pending ? meId : null;
	};
	const sorted = $derived(items.filter((item) => claimedBy(item)).length);
</script>

<section class="bring" aria-labelledby="bring-heading">
	<div class="bring-head">
		<h2 id="bring-heading" class="caption-label">Who’s bringing what</h2>
		{#if items.length}<span class="count">{sorted} of {items.length} sorted</span>{/if}
	</div>

	{#if items.length}
		<ul class="rows">
			{#each items as item (item.id)}
				{@const who = personFor(claimedBy(item))}
				{@const mine = claimedBy(item) === meId}
				<li class="row" class:removing={removing.busy(item.id)}>
					<span class="label">{item.label}</span>
					{#if who}
						<form method="POST" action="?/bringClaim" use:enhance={claims.for(item.id)}>
							<input type="hidden" name="item" value={item.id} />
							<input type="hidden" name="claim" value="no" />
							<button
								class="who"
								disabled={!mine}
								aria-label={mine
									? `You’re bringing ${item.label}. Tap to take it back.`
									: undefined}
							>
								<Avatar person={who} size={26} />
								{who.id === meId ? 'You' : who.displayName}
							</button>
						</form>
					{:else}
						<form method="POST" action="?/bringClaim" use:enhance={claims.for(item.id)}>
							<input type="hidden" name="item" value={item.id} />
							<input type="hidden" name="claim" value="yes" />
							<button class="claim">I’ll bring it</button>
						</form>
					{/if}
					{#if item.addedBy === meId && !who}
						<form method="POST" action="?/bringRemove" use:enhance={removing.for(item.id)}>
							<input type="hidden" name="item" value={item.id} />
							<button class="remove" aria-label="Take {item.label} off the list">
								<Icon name="close" size={16} />
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">Make a list, and everyone going can say what they’ll bring.</p>
	{/if}

	<form class="add" method="POST" action="?/bringAdd" use:enhance={adding.enhance}>
		<Icon name="plus" size={18} />
		<input
			class="add-input"
			name="label"
			maxlength={BRING_LABEL_MAX}
			placeholder="Something to bring?"
			aria-label="Something to bring"
			autocomplete="off"
			enterkeyhint="done"
			required
		/>
		<button class="add-button" disabled={adding.busy}>Add</button>
	</form>
	{#if message}<p class="field-error" role="alert">{message}</p>{/if}
</section>

<style>
	.bring {
		padding: 0 4px;
	}

	.bring-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-m);
	}

	.count {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.rows {
		margin: var(--space-s) 0 0;
		padding: 0;
		list-style: none;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 54px;
		border-bottom: var(--hairline) solid var(--colour-separator);
		transition: opacity var(--duration-quick) var(--ease-out);
	}

	.row.removing {
		opacity: 0.4;
	}

	.label {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	/* Someone's face where the button was: it settles in rather than popping. */
	.who {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: var(--tap-target);
		padding: 0 4px;
		border: 0;
		background: none;
		color: var(--colour-text-muted);
		font: inherit;
		font-size: var(--text-small);
		transition:
			opacity 200ms var(--ease-out),
			transform 200ms var(--ease-out);

		@starting-style {
			opacity: 0;
			transform: scale(0.96);
		}
	}

	.who:disabled {
		cursor: default;
	}

	.claim {
		min-height: var(--tap-target);
		padding: 0 16px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-accent-soft);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		color: var(--colour-accent);
		font: inherit;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		transition: transform 120ms var(--ease-out);
	}

	.claim:active {
		transform: scale(0.97);
	}

	.remove {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		margin-right: -10px;
		border: 0;
		background: none;
		color: var(--colour-text-faint);
	}

	.empty {
		margin-top: var(--space-s);
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.add {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 54px;
		color: var(--colour-text-muted);
	}

	.add-input {
		flex: 1;
		min-width: 0;
		min-height: var(--tap-target);
		border: 0;
		background: none;
		color: var(--colour-text);
		font: inherit;
		font-size: max(16px, var(--text-body));
	}

	.add-input:focus {
		outline: none;
	}

	.add-button {
		min-height: var(--tap-target);
		padding: 0 12px;
		border: 0;
		background: none;
		color: var(--colour-accent);
		font: inherit;
		font-weight: var(--weight-medium);
	}

	.add:has(.add-input:placeholder-shown) .add-button {
		color: var(--colour-text-faint);
	}

	@media (prefers-reduced-motion: reduce) {
		.who {
			transform: none;

			@starting-style {
				transform: none;
			}
		}

		.claim:active {
			transform: none;
		}
	}
</style>
