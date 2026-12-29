<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import AppGestures from '#lib/ui/AppGestures.svelte';
	import TabBar from '#lib/ui/TabBar.svelte';
	import { drift } from '#lib/ui/backdrop-drift.js';
	import { startLiveRefresh } from '#lib/ui/live-refresh.js';
	import { startConnectionLog } from '#lib/ui/connection-log.js';
	import { startSavedData } from '#lib/ui/saved-data.js';
	import { keepOnPhone } from '#lib/data/client.js';
	import { startRealtime } from '#lib/data/realtime.js';
	import { prefetchLinks } from '#lib/data/prefetch.js';
	import { warmScreens } from '#lib/ui/screen.js';
	import SaveProblem from '#lib/ui/SaveProblem.svelte';
	import PageOutline from '#lib/ui/PageOutline.svelte';
	import { fade } from 'svelte/transition';
	import { navigating } from '$app/state';
	import { setHomeSettings } from '#lib/home.js';
	import { applyDisplay, displayPrefs } from '#lib/display.svelte.js';
	import PoolLight from '#lib/ui/PoolLight.svelte';
	import SnowGlobe from '#lib/ui/SnowGlobe.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// Your display preferences on this phone: steady words, and the glow switch (the server has
	// already drawn the first paint with them; src/lib/display.svelte.ts).
	$effect(() => applyDisplay(displayPrefs(data.display)));

	// The app icon's count on the Home Screen: notifications you haven't seen. Only shows once
	// notifications are allowed; the browser ignores it otherwise.
	$effect(() => {
		const unread = data.unread;
		const nav = navigator as Navigator & {
			setAppBadge?: (count: number) => Promise<void>;
			clearAppBadge?: () => Promise<void>;
		};
		if (!nav.setAppBadge) return;
		void (unread ? nav.setAppBadge(unread) : nav.clearAppBadge?.())?.catch(() => {});
	});

	// Dates and money on this phone follow the home's time zone and currency, set before any
	// page below renders (so hydration matches the server), and again if they're changed.
	untrack(() => setHomeSettings(data.home));
	$effect.pre(() => setHomeSettings(data.home));

	// Picks up what other phones changed: everything on return to the app, and Today every minute.
	// Navigations tell the refresher the page is fresh, so it doesn't reload it straight away.
	let markFresh: (() => void) | null = null;
	afterNavigate(() => markFresh?.());
	// Once a page has settled, the pages it links to are fetched ahead (src/lib/data/prefetch.ts),
	// so the next tap opens at once.
	afterNavigate(() => {
		prefetchLinks(document.querySelector('[data-page]'));
	});
	onMount(() =>
		startLiveRefresh(60_000, (done) => {
			markFresh = done;
			return () => (markFresh = null);
		})
	);
	// Every tab's data straight away, in one request, so a tab's first visit opens at once however
	// soon it's tapped (the code is all here already). Here, not in the root layout: signed out
	// (welcome, sign in, sign up) there are no tabs, and the data request only sent you back to the
	// welcome page, which reloaded it every couple of seconds and pulled you off sign up or sign in
	// mid-tap.
	onMount(() => void warmScreens());
	// Notes slow requests on this phone, for Preferences › Connection (connection-log.ts).
	onMount(startConnectionLog);
	// Fresh copies the service worker fetched behind saved ones (src/lib/saved-data.ts).
	onMount(startSavedData);
	// The tabs' data, saved on this phone for this person between visits (src/lib/data).
	onMount(() => {
		keepOnPhone(data.me.id);
	});
	// Changes made on other phones, as they happen (src/lib/data/realtime.ts).
	onMount(startRealtime);

	// A move to another page that hasn't finished after OPENING_MS fades the page you're leaving
	// and shows the outline of the one coming (PageOutline), over the same backdrop.
	const OPENING_MS = 150;
	let opening = $state(false);
	let openingRoute = $state<string | null>(null);
	$effect(() => {
		if (!navigating.to || navigating.type === 'leave') return;
		const route = navigating.to.route.id;
		const timer = setTimeout(() => {
			openingRoute = route;
			opening = true;
		}, OPENING_MS);
		return () => {
			clearTimeout(timer);
			opening = false;
		};
	});
</script>

<!--
	Clips rows that bleed past the screen (the Today carousel) so the page never scrolls or zooms
	sideways. It's a still wrapper: the page inside moves with swipes and the clip edge stays at
	the screen edge, and the tab bar sits outside it, so it's never redrawn as part of the page.
-->
<div class="page-clip">
	<main class="screen" class:leaving={opening} data-page>
		{@render children()}
	</main>
</div>

<!--
	A page still on its way after a moment (its data isn't on the phone yet): its outline in
	placeholders straight away, over the page you're leaving, so a tap always answers at once.
	Tabs and pages the phone has a copy of arrive before this shows.
-->
{#if opening}
	<div class="opening" data-still="opening" transition:fade={{ duration: 180 }}>
		<div class="screen">
			<PageOutline route={openingRoute} />
		</div>
	</div>
{/if}

<!--
	The page melts into the backdrop under the status bar and as it nears the tab bar: these
	paint the backdrop itself over the page, faded in, so content dissolves rather than slides
	under hard edges. Static layers, so scrolling past them costs nothing.
-->
<div class="edge-fade top backdrop-paint" data-still="fade-top" aria-hidden="true" use:drift></div>
<div
	class="edge-fade bottom backdrop-paint"
	data-still="fade-bottom"
	aria-hidden="true"
	use:drift
></div>

<!-- The Christmas snow, for anyone who's switched it on (Preferences). -->
<SnowGlobe prefs={displayPrefs(data.display)} />
<!-- Its summer counterpart, Skinny dip (the pool light), off until switched on. -->
<PoolLight prefs={displayPrefs(data.display)} />

<TabBar homeDot={data.unread} />
<!-- A save that failed after you'd left its page (save.svelte.ts). -->
<SaveProblem />
<!-- Swipe between tabs, swipe right to go back, pull down to refresh. -->
<AppGestures />

<style>
	.page-clip {
		overflow-x: clip;
	}

	.edge-fade {
		position: fixed;
		left: 0;
		right: 0;
		pointer-events: none;
	}

	/* Under the clock and notch: solid behind the status bar, gone a little below it. */
	.top {
		top: 0;
		z-index: 15;
		height: calc(env(safe-area-inset-top) + 22px);
		-webkit-mask-image: linear-gradient(
			to bottom,
			#000 calc(env(safe-area-inset-top) * 0.7),
			transparent
		);
		mask-image: linear-gradient(to bottom, #000 calc(env(safe-area-inset-top) * 0.7), transparent);
	}

	/*
	 * From a little above the tab bar down to the bottom edge, nearly solid by the time it's
	 * behind the bar. iOS Safari sometimes drops a fixed element's blur for a frame; with this
	 * under the bar, there's nothing sharp left to show through when it does.
	 *
	 * The layer itself covers the whole screen and the mask shows only the bottom band, so its
	 * glows line up with the backdrop's exactly: background positions count from an element's
	 * own top, so a band-sized layer painted the glows a screen-height out of step, which
	 * showed as a lighter or darker strip along the bottom.
	 */
	.bottom {
		--fade-height: calc(env(safe-area-inset-bottom) + 136px);
		top: 0;
		bottom: 0;
		z-index: 25;
		-webkit-mask-image: linear-gradient(
			to bottom,
			transparent calc(100% - var(--fade-height)),
			rgb(0 0 0 / 0.92) calc(100% - var(--fade-height) * 0.58),
			rgb(0 0 0 / 0.97)
		);
		mask-image: linear-gradient(
			to bottom,
			transparent calc(100% - var(--fade-height)),
			rgb(0 0 0 / 0.92) calc(100% - var(--fade-height) * 0.58),
			rgb(0 0 0 / 0.97)
		);
	}

	/* Over the backdrop and the snow, under the edge fades and the tab bar; no background of its
	   own, so the page's own shows through. */
	.opening {
		position: fixed;
		inset: 0;
		z-index: 1;
		overflow: hidden;
		pointer-events: none;
	}

	/* The page you're leaving fades while the next one is on its way; the next fades in. */
	main.screen {
		transition: opacity 180ms var(--ease-out);
	}

	main.screen.leaving {
		opacity: 0;
	}

	.screen {
		max-width: 480px;
		margin: 0 auto;
		padding: calc(env(safe-area-inset-top) + 28px) var(--page-gutter)
			calc(env(safe-area-inset-bottom) + 120px);
	}
</style>
