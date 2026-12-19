<script lang="ts">
	/**
	 * The on-screen keyboard: each letter wears the best colour it's earned so far (keyStates), so
	 * what's left to try stands out. Keys take a firm press (a quick dip, no bounce), the same as
	 * the app's buttons, and a Bluetooth or laptop keyboard works too (the page listens).
	 */
	import Icon from '#lib/ui/Icon.svelte';
	import type { Mark } from './game.js';
	import './letterbox.css';

	interface Props {
		states: Record<string, Mark>;
		onkey: (key: string) => void;
		disabled?: boolean;
	}

	let { states, onkey, disabled = false }: Props = $props();
	const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
	const NAMES: Record<Mark, string> = {
		c: 'right spot',
		p: 'in the word',
		a: 'not in it'
	};
</script>

<div class="keyboard" role="group" aria-label="Keyboard">
	{#each ROWS as row, index (row)}
		<div class="keys">
			{#if index === 2}
				<button type="button" class="key wide" {disabled} data-haptic onclick={() => onkey('enter')}
					>Enter</button
				>
			{/if}
			{#each row.split('') as letter (letter)}
				{@const state = states[letter]}
				<button
					type="button"
					class="key {state ?? ''}"
					{disabled}
					aria-label={state ? `${letter.toUpperCase()}, ${NAMES[state]}` : letter.toUpperCase()}
					onclick={() => onkey(letter)}>{letter}</button
				>
			{/each}
			{#if index === 2}
				<button
					type="button"
					class="key wide"
					{disabled}
					aria-label="Delete"
					onclick={() => onkey('back')}><Icon name="back" size={20} /></button
				>
			{/if}
		</div>
	{/each}
</div>

<style>
	.keyboard {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 0 4px;
	}

	.keys {
		display: flex;
		justify-content: center;
		gap: 5px;
	}

	.key {
		flex: 0 1 34px;
		min-width: 0;
		height: 54px;
		padding: 0;
		border: 0;
		border-radius: 9px;
		background: var(--lb-key);
		color: var(--colour-text);
		font: inherit;
		font-size: 17px;
		font-weight: var(--weight-strong);
		text-transform: uppercase;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--duration-press) var(--ease-out),
			background-color var(--duration-quick) var(--ease-out);
	}

	.key:active {
		transform: scale(0.94);
	}

	.wide {
		flex-basis: 56px;
		display: grid;
		place-items: center;
		font-size: 13px;
		text-transform: none;
	}

	.c {
		background: var(--lb-right);
		color: var(--lb-right-ink);
	}

	.p {
		background: var(--lb-near);
		color: var(--lb-near-ink);
	}

	.a {
		background: transparent;
		color: var(--colour-text-faint);
		box-shadow: inset 0 0 0 1px var(--lb-edge);
	}

	@media (prefers-reduced-motion: reduce) {
		.key:active {
			transform: none;
		}
	}
</style>
