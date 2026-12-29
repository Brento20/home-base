<script lang="ts">
	/** Where it's at: a number, or one of five feelings. Shared by the page and the look back. */
	import { FEELINGS } from './measure.js';
	import type { Measure } from './goal.js';

	interface Props {
		kind: Measure['kind'];
		label: string;
		name?: string;
		value?: string;
		error?: string;
	}

	let { kind, label, name = 'value', value = $bindable(''), error }: Props = $props();
</script>

{#if kind === 'feeling'}
	<fieldset class="field">
		<legend class="field-label">{label}</legend>
		<div class="choice-pills">
			{#each FEELINGS as feeling, index (feeling)}
				<label class="choice-pill"
					><input
						class="hidden-input"
						type="radio"
						{name}
						value={String(index + 1)}
						bind:group={value}
					/>{feeling}</label
				>
			{/each}
		</div>
		{#if error}<span class="field-error">{error}</span>{/if}
	</fieldset>
{:else}
	<label class="field">
		<span class="field-label">{label}</span>
		<input
			class="field-input number"
			{name}
			inputmode="decimal"
			autocomplete="off"
			maxlength="12"
			bind:value
			aria-invalid={error ? 'true' : undefined}
		/>
		{#if error}<span class="field-error">{error}</span>{/if}
	</label>
{/if}

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.number {
		max-width: 160px;
	}
</style>
