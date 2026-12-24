<script lang="ts" module>
	import { GLYPHS, type GlyphId } from '#lib/icons/glyphs.js';

	/**
	 * The app's own names for its icons, and the Home Base icon set's drawing each one uses
	 * (src/lib/icons, from tools/icons). A few the set doesn't have are drawn here in the same
	 * hand: the 24-unit grid, the 1.5 stroke, round ends, solid detail dots.
	 */
	const APP_ICONS = {
		today: 'sun',
		plans: 'calendar',
		lists: 'checklist',
		money: 'wallet',
		home: 'home',
		check: 'check',
		plus: 'plus',
		chevron: 'chevron-right',
		back: 'chevron-left',
		repeat: 'repeat',
		close: 'close',
		compose: 'create-post',
		more: 'more',
		dinner: 'utensils',
		star: 'star',
		search: 'search',
		clock: 'clock',
		filter: 'filter',
		leaf: 'plant',
		sparkle: 'sparkles',
		camera: 'camera',
		wifi: 'wifi',
		phone: 'call',
		message: 'message',
		basket: 'groceries',
		archive: 'archive',
		share: 'share'
	} as const satisfies Record<string, GlyphId>;

	const DRAWN = {
		photo:
			'<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m3.75 16 4.6-4.6a1.5 1.5 0 0 1 2.1 0L16.5 17.5"/><path d="m14 15 1.55-1.55a1.5 1.5 0 0 1 2.1 0l2.6 2.6"/><circle cx="15.75" cy="9.5" r="1.25" fill="currentColor" stroke="none"/>',
		reply: '<path d="M9.5 6.5 4.5 11.5l5 5"/><path d="M4.75 11.5h8.75a6 6 0 0 1 6 6v1"/>',
		refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.25h-4.25"/>',
		minus: '<path d="M5 12h14"/>',
		umbrella:
			'<path d="M12 4.25a8 8 0 0 0-8 8h16a8 8 0 0 0-8-8z"/><path d="M12 12.25v5.5a2 2 0 0 0 4 0"/><path d="M12 2.75v1.5"/>',
		storm:
			'<path d="M7 16.5a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17.1 8.6a3.95 3.95 0 0 1 .4 7.9"/><path d="m12.75 12-2.5 4h3.5l-2.5 4"/>',
		wind: '<path d="M3.5 9h10a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3.5 13h14a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3.5 17h5.5"/>',
		mailbox:
			'<path d="M7.5 6.75h9a4.25 4.25 0 0 1 4.25 4.25v4.25H3.25V11A4.25 4.25 0 0 1 7.5 6.75Z"/><path d="M7.5 6.75A4.25 4.25 0 0 1 11.75 11v4.25"/><path d="M15.25 11V3.75h3.25v2.5h-3.25"/><path d="M14 15.25v5.5"/><path d="M11 20.75h6"/>',
		flame:
			'<path d="M12 20.75c-3.45 0-5.75-2.3-5.75-5.4 0-3.15 2.5-4.8 3.35-8.1 1.8 1.35 2.3 2.9 2.4 4.35.95-.65 1.55-1.75 1.75-2.9 1.6 1.55 4 3.65 4 6.65 0 3.1-2.3 5.4-5.75 5.4Z"/>',
		tiles:
			'<rect x="3.5" y="5" width="9" height="12" rx="2"/><rect x="11.5" y="7" width="9" height="12" rx="2" fill="var(--colour-ground)"/><path d="M14.5 11.5h3M16 10v6"/>',
		ibis: '<path d="M4 15.5c1-3.6 4-5.3 7.6-5.3 2 0 2.6-1.1 2.6-2.7a2.7 2.7 0 0 1 5.3-.6c1.5.3 2.3 1.9 2 4.6"/><path d="M4 15.5c3.4 1.7 9.2 1.5 11-3.1.5-1.3.4-2.9.6-4.5"/><path d="M9 16.7V21M12.3 16v5"/>',
		stopwatch: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.8h5"/>',
		pause: '<path d="M9 6v12M15 6v12" stroke-width="2.6"/>',
		sound:
			'<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.3a8 8 0 0 1 0 11.4"/>',
		muted:
			'<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/>',
		cabinet:
			'<rect x="4.25" y="3.75" width="15.5" height="15.5" rx="2"/><path d="M4.25 9h15.5M4.25 14.25h15.5"/><path d="M7.5 19.25v1.5M16.5 19.25v1.5"/><path d="M8.5 6.4h2M8.5 11.6h2M8.5 16.9h2" stroke-width="2"/>',
		qr: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><path d="M13.5 13.5h2.75v2.75M20 13.5v.01M13.5 20v.01M17 20h3v-3"/>'
	} as const;

	export type IconName = keyof typeof APP_ICONS | keyof typeof DRAWN;
</script>

<script lang="ts">
	interface Props {
		/** One of the app's names, or any icon in the set by its own name ("pokeball"). */
		name: IconName | GlyphId;
		size?: number;
		/** The selected state: the set's filled drawing where it has one, else a fill. */
		filled?: boolean;
		/** A chevron after words ("All plans ›"): trims its empty sides so it sits close to them. */
		trim?: boolean;
	}

	let { name, size = 22, filled = false, trim = false }: Props = $props();

	const glyph = $derived<GlyphId | null>(
		name in APP_ICONS
			? APP_ICONS[name as keyof typeof APP_ICONS]
			: name in GLYPHS
				? (name as GlyphId)
				: null
	);
	const fillId = $derived(glyph && `${glyph}-fill` in GLYPHS ? (`${glyph}-fill` as GlyphId) : null);
	const body = $derived(
		filled && fillId
			? GLYPHS[fillId]
			: glyph
				? GLYPHS[glyph]
				: (DRAWN[name as keyof typeof DRAWN] ?? '')
	);
</script>

<!--
	One weight everywhere: the set is drawn with a 1.5 stroke on a 24-unit grid, and everything
	here keeps it. The sparkle only ever means AI, so it's always drawn in the AI spectrum.
-->
<svg
	class="icon icon-{name}"
	class:trim
	style:--icon-size="{size}px"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill={filled && !fillId ? 'currentColor' : 'none'}
	stroke={name === 'sparkle' ? 'url(#ai-spectrum)' : 'currentColor'}
	stroke-width="1.5"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- the set's own drawings, cleaned when generated (tools/make_icons.py) -->
	{@html body}
</svg>

<style>
	.icon {
		flex: none;
		display: block;
	}

	/* A chevron's stroke is narrow in its box: keep 2.5 units either side of it, not 8 or 9. */
	.trim {
		margin-inline: calc(var(--icon-size) * -6.5 / 24) calc(var(--icon-size) * -5.25 / 24);
	}

	/* A back link's chevron lines its stroke up with the page's text edge, as iOS does. */
	:global(.button-quiet) > .icon-back:first-child {
		margin-inline-start: calc(var(--icon-size) * -7.75 / 24);
		margin-inline-end: calc(var(--icon-size) * -5 / 24);
	}
</style>
