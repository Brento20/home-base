<script lang="ts">
	/**
	 * One of the day's extras (your goal, a game) as a slim row, for anyone who's chosen Today's
	 * list over its cards. It opens with a tap; anything in `children` takes taps of its own.
	 */
	import type { ComponentProps, Snippet } from 'svelte';
	import Icon from '#lib/ui/Icon.svelte';

	interface Props {
		href: string;
		icon?: ComponentProps<typeof Icon>['name'];
		/** A picture of its own, in place of an icon. */
		picture?: Snippet;
		title: string;
		line: string;
		children?: Snippet;
	}

	let { href, icon, picture, title, line, children }: Props = $props();
</script>

<div class="row" class:acts={children}>
	<a {href}>
		{#if icon}<span class="icon"><Icon name={icon} size={20} /></span>{/if}
		{@render picture?.()}
		<span class="text">{title}<span class="line">{line}</span></span>
		{#if !children}<span class="chevron"><Icon name="chevron" size={16} /></span>{/if}
	</a>
	{@render children?.()}
</div>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 8px;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.acts {
		padding-right: 6px;
	}

	a {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 12px;
		min-width: 0;
		min-height: 52px;
		padding: 0 14px 0 16px;
		color: var(--colour-text);
		text-decoration: none;
	}

	.acts a {
		padding-right: 0;
	}

	.icon,
	.chevron {
		display: flex;
		flex: none;
		color: var(--colour-accent);
	}

	.chevron {
		color: var(--colour-text-faint);
	}

	.text {
		flex: 1;
		min-width: 0;
		font-weight: var(--weight-medium);
	}

	.line {
		display: block;
		font-size: var(--text-caption);
		font-weight: var(--weight-regular);
		color: var(--colour-text-muted);
	}

	.row > :global(form) {
		flex: none;
		margin: 0;
	}
</style>
