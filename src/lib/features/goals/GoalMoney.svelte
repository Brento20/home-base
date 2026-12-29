<script lang="ts">
	/**
	 * A goal's money, on its own page: the savings pot, with a box to put some in or take some
	 * out, and the tally of what's been kept by not going out. Yours alone, even when the goal is
	 * shared.
	 */
	import { enhance } from '$app/forms';
	import {
		centsToInput,
		currencySymbol,
		formatMoney,
		formatMoneyShort
	} from '#lib/features/expenses/money.js';
	import { formatDayLabel } from '#lib/time.js';
	import Icon from '#lib/ui/Icon.svelte';
	import { save, SaveEach } from '#lib/ui/save.svelte.js';
	import { thisWeek, type Goal } from './goal.js';
	import { keptOf, potOf } from './helpers.js';
	import PotBar from './PotBar.svelte';

	interface Props {
		goal: Goal;
		today: string;
		/** What was wrong with the last amount. */
		problem?: string | null;
	}

	let { goal, today, problem = null }: Props = $props();

	const pot = $derived(potOf(goal, today));
	const kept = $derived(keptOf(goal));
	/** This week's nights in, ready to go in the pot. */
	const keptNow = $derived((goal.keptCents ?? 0) * thisWeek(goal, today).done);

	let amount = $state('');
	let all = $state(false);
	const saving = save({
		after: (result) => {
			if (result.type === 'success') amount = '';
		}
	});
	const removing = new SaveEach();
	const entries = $derived(all ? goal.savings : goal.savings.slice(0, 3));
</script>

{#if pot}
	<section aria-labelledby="pot-heading">
		<div class="section-heading-row">
			<h2 id="pot-heading" class="section-label section-heading">Savings pot</h2>
			<span class="private"><Icon name="lock" size={14} /> Just you</span>
		</div>
		<p class="figure">
			<strong>{formatMoney(pot.saved)}</strong> of {formatMoneyShort(pot.target)}
		</p>
		<PotBar part={pot.part} />
		<p class="line" aria-live="polite">
			{#if !pot.left}
				{goal.letGo ? 'That’s the lot. Nice one.' : 'That’s the lot. Go on, paint the second eye.'}
			{:else if pot.weekly}
				About {formatMoneyShort(pot.weekly)} a week gets you there by the end of December.
			{:else}
				{formatMoney(pot.left)} to go.
			{/if}
		</p>

		<form method="POST" action="?/saveUp" class="add" novalidate use:enhance={saving.enhance}>
			<input type="hidden" name="goalId" value={goal.id} />
			<label class="field">
				<span class="field-label">Put away, or took out</span>
				<span class="money-input">
					<span class="currency" aria-hidden="true">{currencySymbol()}</span>
					<input
						class="field-input"
						name="amount"
						inputmode="decimal"
						autocomplete="off"
						placeholder="0.00"
						bind:value={amount}
						aria-invalid={problem ? 'true' : undefined}
					/>
				</span>
				{#if problem}<span class="field-error">{problem}</span>{/if}
			</label>
			{#if keptNow}
				<button type="button" class="button-quiet" onclick={() => (amount = centsToInput(keptNow))}
					>Use the {formatMoney(keptNow)} you kept this week</button
				>
			{/if}
			<div class="buttons">
				<button class="button-secondary" name="way" value="in" disabled={saving.busy}>Put in</button
				>
				<button class="button-secondary" name="way" value="out" disabled={saving.busy}
					>Take out</button
				>
			</div>
			<p class="field-hint">
				Keep the money wherever you like. home base just keeps count of what you tell it.
			</p>
		</form>

		{#if goal.savings.length}
			<ul class="grouped">
				{#each entries as entry (entry.id)}
					<li class="grouped-row">
						<span class="grouped-label"
							>{entry.cents > 0 ? 'Put in' : 'Took out'}
							{formatMoney(Math.abs(entry.cents))}<span class="grouped-sub"
								>{formatDayLabel(entry.on, today)}</span
							></span
						>
						<form method="POST" action="?/unsave" use:enhance={removing.for(entry.id)}>
							<input type="hidden" name="goalId" value={goal.id} />
							<input type="hidden" name="entry" value={entry.id} />
							<button
								class="remove"
								aria-label="Remove {formatMoney(Math.abs(entry.cents))} from {formatDayLabel(
									entry.on,
									today
								)}"><Icon name="close" size={16} /></button
							>
						</form>
					</li>
				{/each}
			</ul>
			{#if goal.savings.length > 3}
				<button type="button" class="button-quiet" onclick={() => (all = !all)}
					>{all ? 'Show fewer' : `Show all ${goal.savings.length}`}</button
				>
			{/if}
		{/if}
	</section>
{/if}

{#if kept !== null}
	<section aria-labelledby="kept-heading">
		<div class="section-heading-row">
			<h2 id="kept-heading" class="section-label section-heading">Money kept</h2>
			<span class="private"><Icon name="lock" size={14} /> Just you</span>
		</div>
		{#if kept}
			<p class="figure"><strong>{formatMoneyShort(kept)}</strong>, give or take</p>
			<p class="line">
				{goal.days.length === 1 ? 'Once' : `${goal.days.length} times`}, at about {formatMoneyShort(
					goal.keptCents!
				)} a go. It only ever goes up.
			</p>
		{:else}
			<p class="line">
				Each one you tick adds about {formatMoneyShort(goal.keptCents!)}. It only ever goes up.
			</p>
		{/if}
	</section>
{/if}

<style>
	p {
		margin: 0;
	}

	.figure {
		margin-bottom: var(--space-s);
		color: var(--colour-text-muted);
	}

	.figure strong {
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		color: var(--colour-text);
	}

	.line {
		margin-top: var(--space-s);
		color: var(--colour-text-muted);
	}

	.private {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
		white-space: nowrap;
	}

	form {
		margin: 0;
	}

	.add {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--space-s);
		margin: var(--space-l) 0;
	}

	.buttons {
		display: flex;
		gap: var(--space-s);
	}

	.buttons > button {
		flex: 1 1 0;
		min-width: 0;
	}

	.remove {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		margin-right: -12px;
		border: 0;
		background: none;
		color: var(--colour-text-faint);
	}
</style>
