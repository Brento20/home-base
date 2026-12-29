<script lang="ts">
	/**
	 * The outline of a page still on its way: its back link, its title and boxes where its cards,
	 * lists and controls will be, in the placeholders' glass (Placeholder.svelte). Shown by the
	 * app layout when a move takes more than a moment. Its background is the page's own (the
	 * backdrop and, in season, the snow, behind it), since only the page you're leaving is faded.
	 * Each kind of page has its shape here, by route; others get a plain one.
	 */
	import Placeholder, { type PlaceholderBlock } from './Placeholder.svelte';

	interface Shape {
		/** A back link above the title: every page but the tabs. */
		back?: boolean;
		/** A row of controls under the title (Week | Fortnight | Month, a search field). */
		bar?: 'segmented' | 'search';
		blocks: PlaceholderBlock[];
	}

	const PLAIN: Shape = { back: true, blocks: [168, 104, 104] };
	const FORM: Shape = { back: true, blocks: [52, 52, 52, 128] };

	const SHAPES: Record<string, Shape> = {
		'/(app)/lists/[id]': { back: true, blocks: [392] },
		'/(app)/lists/past': { back: true, blocks: [328] },
		'/(app)/lists/dinners': { back: true, blocks: [{ height: 264, heading: true }, 136] },
		'/(app)/lists/tasks/[id]': { back: true, blocks: [176, 112] },
		'/(app)/lists/tasks/past': { back: true, blocks: [392] },
		'/(app)/lists/tasks/new': FORM,
		'/(app)/lists/tasks/[id]/edit': FORM,
		'/(app)/plans/[id]': { back: true, blocks: [200, { height: 168, heading: true }] },
		'/(app)/plans/new': FORM,
		'/(app)/plans/[id]/edit': FORM,
		'/(app)/dinner': { back: true, bar: 'search', blocks: [456] },
		'/(app)/dinner/[id]': { back: true, blocks: [136, { height: 296, heading: true }] },
		'/(app)/dinner/[id]/edit': FORM,
		'/(app)/workout/new': FORM,
		'/(app)/training': { back: true, blocks: [180, 40, 160, 200] },
		'/(app)/training/setup': FORM,
		'/(app)/training/plan': { back: true, blocks: [96, 72, 64, 64, 64] },
		'/(app)/training/plan/[key]': FORM,
		'/(app)/training/session/[key]': { back: true, blocks: [64, 72, 72, 72, 72] },
		'/(app)/training/workouts/[id]': { back: true, blocks: [40, 80, 80, 80] },
		'/(app)/training/lifts/[id]': { back: true, blocks: [168, 220, 64, 64] },
		'/(app)/training/body': { back: true, blocks: [240, 80, 140, 120] },
		'/(app)/profile/preferences/hevy': { back: true, blocks: [160, 64] },
		'/(app)/workout/[id]': { back: true, blocks: [104, 136, 296] },
		'/(app)/workout/[id]/edit': FORM,
		'/(app)/dinner/cook/[taskId]': { back: true, blocks: [168, { height: 264, heading: true }] },
		'/(app)/money/[groupId]': { back: true, blocks: [136, { height: 328, heading: true }] },
		'/(app)/money/[groupId]/reports': {
			back: true,
			bar: 'segmented',
			blocks: [432, { height: 232, heading: true }]
		},
		'/(app)/money/[groupId]/expenses/new': FORM,
		'/(app)/money/[groupId]/expenses/[expenseId]': FORM,
		'/(app)/money/[groupId]/settle': { back: true, blocks: [200, 104] },
		'/(app)/money/work': { back: true, blocks: [136, { height: 296, heading: true }] },
		'/(app)/feed/[id]': { back: true, blocks: [232, 168] },
		'/(app)/feed/new': FORM,
		'/(app)/postcards/[id]': { back: true, blocks: [264, 136] },
		'/(app)/home/notes/[id]': FORM,
		'/(app)/home/notes/[id]/view': { back: true, blocks: [328] },
		'/(app)/notifications': { back: true, blocks: [456] },
		'/(app)/goal': { back: true, blocks: [180, 168, { height: 200, heading: true }] },
		'/(app)/goal/new': FORM,
		'/(app)/goal/edit': FORM,
		'/(app)/points': { back: true, blocks: [200, { height: 232, heading: true }] },
		'/(app)/profile': { back: true, blocks: [200, 104, { height: 168, heading: true }] },
		'/(app)/profile/[id]': { back: true, blocks: [232, 136] },
		'/(app)/people/[id]': { back: true, blocks: [232] },
		'/(app)/profile/edit': FORM,
		'/(app)/profile/details': FORM,
		'/(app)/profile/manage': { back: true, blocks: [{ height: 200, heading: true }] }
	};

	let { route }: { route: string | null } = $props();
	const shape = $derived((route && SHAPES[route]) || PLAIN);
</script>

<div class="outline" role="status" aria-label="Opening">
	<div class="header">
		{#if shape.back}<span class="back"></span>{/if}
		<span class="title"></span>
	</div>
	{#if shape.bar === 'segmented'}
		<span class="bar segmented"></span>
	{:else if shape.bar === 'search'}
		<span class="bar search"></span>
	{/if}
	<Placeholder heights={shape.blocks} label="Opening" />
</div>

<style>
	.outline {
		display: flex;
		flex-direction: column;
	}

	/* Where PageHeader puts the back link and the title. */
	.header {
		display: flex;
		flex-direction: column;
		gap: 22px;
		margin-bottom: var(--space-l);
	}

	.back,
	.title,
	.bar {
		display: block;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		animation: breathe 2.4s ease-in-out infinite;
	}

	.back {
		width: 112px;
		height: 18px;
		margin-top: 2px;
	}

	.title {
		width: 56%;
		height: 30px;
	}

	.bar {
		height: 44px;
		margin-bottom: var(--space-l);
	}

	.segmented {
		width: 100%;
	}

	.search {
		width: 100%;
		height: 48px;
	}

	@keyframes breathe {
		50% {
			opacity: 0.55;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.back,
		.title,
		.bar {
			animation: none;
		}
	}
</style>
