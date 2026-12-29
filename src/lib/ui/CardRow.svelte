<script lang="ts">
	/**
	 * A card that's one row and one link: something at the front, a name with a line under it, and
	 * a chevron. Expense groups, "My spending", a goal's savings and Body are all this. In
	 * `children`, `.detail` is a quiet line and `.figure` the number in it.
	 */
	import type { ComponentProps, Snippet } from 'svelte';
	import GlassSurface from './GlassSurface.svelte';
	import Icon from './Icon.svelte';

	interface Props {
		href: string;
		/** Its name in the page, for the tests ("group-card"). */
		kind: string;
		title: string;
		icon?: ComponentProps<typeof Icon>['name'];
		/** At the front in place of an icon. */
		front?: Snippet;
		children: Snippet;
		/** At the end, before the chevron. */
		end?: Snippet;
		/** Says "Just you", or only shows the lock when there's no room for words. */
		mine?: 'words' | 'lock';
	}

	let { href, kind, title, icon, front, children, end, mine }: Props = $props();
</script>

<a class="card-row {kind}" {href}>
	<GlassSurface radius={24} squish />
	<span class="body" class:bare={!icon && !front}>
		{#if icon}<span class="badge" aria-hidden="true"><Icon name={icon} size={20} /></span>{/if}
		{@render front?.()}
		<span class="text">
			<span class="name">{title}</span>
			{@render children()}
		</span>
		{@render end?.()}
		{#if mine}
			<span class="private"
				><Icon name="lock" size={14} />{mine === 'words' ? ' Just you' : ''}</span
			>
		{/if}
		<Icon name="chevron" size={18} />
	</span>
</a>

<style>
	.card-row {
		position: relative;
		display: block;
		border-radius: var(--radius-tile);
		color: inherit;
		text-decoration: none;
		-webkit-tap-highlight-color: transparent;
	}

	.body {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 84px;
		padding: 16px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.body.bare {
		padding-left: 20px;
	}

	.badge {
		display: grid;
		flex: none;
		place-items: center;
		width: 42px;
		height: 42px;
		border-radius: 50%;
		background: var(--colour-accent-soft);
		color: var(--colour-accent);
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.name {
		font-size: var(--text-body);
		font-weight: var(--weight-strong);
		overflow-wrap: anywhere;
	}

	/* An expense group keeps to one line, beside its faces (:where, so it wraps at Larger Text). */
	:where(.bare) .name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.text :global(.detail) {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.text :global(.figure) {
		color: var(--colour-text);
		font-variant-numeric: tabular-nums;
	}

	.private {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		color: var(--colour-text-faint);
		white-space: nowrap;
	}

	.body > :global(.icon) {
		color: var(--colour-text-faint);
	}
</style>
