<script lang="ts">
	/**
	 * What a goal needs, with rough prices: filled in by the AI helper or by hand, ticked off as
	 * it's got, and turned into the goal's savings pot or put on a list if they'd like. Yours alone
	 * until it's on a list.
	 */
	import { onDestroy, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import {
		centsToInput,
		currencySymbol,
		formatMoneyShort,
		parseMoney
	} from '#lib/features/expenses/money.js';
	import { addSuggested, canSetPot, costOf, GEAR_MAX, NEED_MAX } from '#lib/features/goals/gear.js';
	import type { Need } from '#lib/features/goals/goal.js';
	import AssistBox from '#lib/ui/AssistBox.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import SaveDock from '#lib/ui/SaveDock.svelte';
	import { keepUnfinished, takeUnfinished } from '#lib/ui/unfinished.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	interface Row {
		id: number;
		name: string;
		price: string;
		got: boolean;
	}
	let made = 0;
	const toRow = ({ name, cents, got }: Need): Row => ({
		id: made++,
		name,
		price: cents ? centsToInput(cents).replace(/\.00$/, '') : '',
		got
	});
	const toNeed = ({ name, price, got }: Row): Need => ({ name, cents: parseMoney(price), got });
	const blank = () => toRow({ name: '', cents: null, got: false });

	// Leaving without saving keeps the list for when they're back: the AI's took a while to find.
	const KEPT = untrack(() => `gear:${data.goal.id}`);
	const saved = untrack(() => data.goal.gear ?? []);
	const start = takeUnfinished<Need[]>(KEPT) ?? saved;
	let done = false;
	onDestroy(() => {
		const now = rows.filter((row) => row.name.trim()).map(toNeed);
		if (!done && JSON.stringify(now) !== JSON.stringify(saved)) keepUnfinished(KEPT, now);
	});
	let rows = $state<Row[]>(start.length ? start.map(toRow) : [blank()]);

	const found = $derived(form && 'found' in form ? form.found : null);
	/** The list before the AI added to it, for its Undo (which clears the page's `form`). */
	let before: Need[] | null = null;
	$effect(() => {
		const filled = found;
		const undone = !form;
		untrack(() => {
			if (filled) {
				before = rows.map(toNeed);
				rows = addSuggested(before, filled.gear).map(toRow);
			} else if (undone && before) {
				rows = before.length ? before.map(toRow) : [blank()];
				before = null;
			}
		});
	});

	const cost = $derived(costOf(rows.filter((row) => row.name.trim()).map(toNeed)));
	const potable = $derived(canSetPot(data.goal, cost));
	/** On for a first pot. Changing one they've already set is for them to turn on. */
	let pot = $state(untrack(() => !data.goal.potCents));
	/** Always off to begin with: Lists are for everyone at home, and this isn't. */
	let toList = $state(false);
	let listName = $state('Things to get');
	const toGet = $derived(rows.filter((row) => row.name.trim() && !row.got).length);
	const saving = save({
		answered: (result) => {
			if (result.type === 'redirect' || result.type === 'success') done = true;
		}
	});
	const from = $derived(
		found?.sources.length
			? `Added, with prices from ${new Intl.ListFormat('en-AU').format(found.sources)}.`
			: 'Added, with rough prices.'
	);
</script>

<svelte:head>
	<title>What you’ll need · home base</title>
</svelte:head>

<PageHeader
	title="What you’ll need"
	back={{ href: `/goal?year=${data.goal.year}`, name: 'Your goal' }}
/>

{#if data.ai}
	<AssistBox
		action="?/suggest"
		target=".gear-form"
		label="Find what I’ll need"
		words={data.goal.title}
		submitLabel="Find what I’ll need"
		busyLabel="Checking the shops…"
		filledNote={from}
		outcome={form && 'assist' in form ? form.assist : null}
		focusOnFail=".gear-form .name"
	/>
{/if}

<form
	method="POST"
	action="?/save"
	id="gear-form"
	class="gear-form"
	novalidate
	use:enhance={saving.enhance}
>
	<input type="hidden" name="goalId" value={data.goal.id} />
	<ul class="grouped">
		{#each rows as row, index (row.id)}
			<li class="need" data-ai-ring>
				<div class="line">
					<input
						class="name"
						name="need-{index}-name"
						aria-label="Thing {index + 1}"
						placeholder="Something you’ll need"
						bind:value={row.name}
						maxlength={NEED_MAX}
						autocomplete="off"
					/>
					<button
						type="button"
						class="remove"
						aria-label="Remove {row.name || `thing ${index + 1}`}"
						onclick={() => rows.splice(index, 1)}><Icon name="close" size={16} /></button
					>
				</div>
				<div class="line">
					<label class="price">
						<span class="visually-hidden">Rough price of {row.name || `thing ${index + 1}`}</span>
						<span aria-hidden="true">About {currencySymbol()}</span>
						<input
							name="need-{index}-price"
							inputmode="decimal"
							placeholder="0"
							bind:value={row.price}
							autocomplete="off"
						/>
					</label>
					<label class="choice-pill"
						><input
							class="hidden-input"
							type="checkbox"
							name="need-{index}-got"
							bind:checked={row.got}
						/>Got it</label
					>
				</div>
			</li>
		{/each}
	</ul>
	{#if rows.length < GEAR_MAX}
		<button type="button" class="button-quiet" onclick={() => rows.push(blank())}
			>Add a thing</button
		>
	{/if}

	<p class="total" aria-live="polite">
		{cost ? `About ${formatMoneyShort(cost)} still to get` : ''}
	</p>
	<!-- Always here, if not always seen, so the AI's ring doesn't take it for something it filled. -->
	<label class="toggle-row switch-row" class:off={!potable}>
		<span>
			{data.goal.potCents ? 'Change my savings pot to this' : 'Save up for it'}
			<span class="sub"
				>{data.goal.potCents
					? `It’s ${formatMoneyShort(data.goal.potCents)} now. What’s in it stays put.`
					: 'A pot in Money that only you see'}</span
			>
		</span>
		<input
			class="hidden-input"
			type="checkbox"
			role="switch"
			name="pot"
			value="on"
			bind:checked={pot}
		/><span class="switch" aria-hidden="true"></span>
	</label>
	<label class="toggle-row switch-row" class:off={!toGet}>
		<span>
			Add to Lists
			<span class="sub">What’s still to get, without prices. Everyone at home sees Lists.</span>
		</span>
		<input
			class="hidden-input"
			type="checkbox"
			role="switch"
			name="toList"
			value="on"
			bind:checked={toList}
		/><span class="switch" aria-hidden="true"></span>
	</label>
	{#if toList && toGet}
		<label class="field">
			<span class="field-label">Which list?</span>
			<input
				class="field-input"
				name="name"
				bind:value={listName}
				maxlength={60}
				autocomplete="off"
			/>
			<span class="field-hint">A new one, or type the name of one you’ve got, like Shopping.</span>
		</label>
	{/if}
</form>
<SaveDock
	label={toList && toGet ? 'Save and add to Lists' : 'Save'}
	saving={saving.busy}
	form="gear-form"
/>

<style>
	.gear-form {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--space-m);
	}

	.button-quiet {
		align-self: flex-start;
	}

	/* The AI's ring goes round the whole row (ai.css), over the list's own tint. */
	.need {
		--ai-fill: color-mix(in srgb, var(--colour-ground) 93%, var(--colour-text));
		padding: 5px 3px 9px 15px;
		border: 1px solid transparent;
		border-radius: var(--radius-field);
	}

	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-s);
	}

	.line + .line {
		padding-right: 12px;
	}

	.need input:not([type='checkbox']) {
		min-width: 0;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--colour-text);
		font: inherit;
	}

	.need .name {
		flex: 1;
		font-weight: var(--weight-medium);
	}

	.price {
		display: flex;
		flex: 1;
		align-items: center;
		min-width: 0;
		color: var(--colour-text-muted);
		white-space: nowrap;
	}

	.price input {
		flex: 1;
		width: 0;
		max-width: 5em;
	}

	.remove {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border: 0;
		background: none;
		color: var(--colour-text-muted);
	}

	.total {
		margin: 0;
		font-weight: var(--weight-strong);
	}

	.toggle-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		font-weight: var(--weight-medium);
	}

	.toggle-row.off {
		display: none;
	}

	.sub {
		display: block;
		font-size: var(--text-caption);
		font-weight: normal;
		color: var(--colour-text-muted);
	}
</style>
