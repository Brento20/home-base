<script lang="ts">
	/**
	 * Shortcuts on Today: Plan dinner, which opens the recipe library (and says what's for
	 * dinner tonight once it's planned), and Training: today's session, a rest day and what's
	 * next, or the step to set it up. (Post update lives with the feed.) The training line is
	 * the person's own, so it's asked for after the page is drawn and kept on the phone a while.
	 */
	import { onMount } from 'svelte';
	import { staleDomains } from '#lib/data/client.js';
	import { refresh } from '#lib/ui/save.svelte.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { TrainingToday } from '#lib/features/training/program.js';

	interface Props {
		/** Tonight's dinner, if one's planned. */
		tonight?: string | null;
	}

	let { tonight = null }: Props = $props();

	const KEY = 'hb-training-today';
	const FRESH_MS = 10 * 60_000;
	let training = $state<TrainingToday | null>(null);

	onMount(() => {
		try {
			const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null');
			if (kept?.day === new Date().toDateString()) {
				training = kept.value;
				if (Date.now() - kept.at < FRESH_MS) return;
			}
		} catch {
			// No copy: ask.
		}
		fetch('/training/today', { headers: { accept: 'application/json' } })
			.then((response) => (response.ok ? response.json() : null))
			.then((value: TrainingToday | null) => {
				if (!value) return;
				training = value;
				// A session just logged in Hevy ticked its task off: the row and scores catch up.
				if (value.ticked) {
					staleDomains(['tasks', 'scores']);
					void refresh(['data:tasks', 'data:scores']);
				}
				try {
					localStorage.setItem(
						KEY,
						JSON.stringify({ at: Date.now(), day: new Date().toDateString(), value })
					);
				} catch {
					// Storage off: asked again next time.
				}
			})
			.catch(() => undefined);
	});

	const label = $derived(
		!training?.set
			? 'Training'
			: training.doneToday
				? 'Done today'
				: training.session
					? training.session.title
					: 'Rest day'
	);
	const subline = $derived(
		!training
			? 'Your workouts'
			: !training.set
				? 'Let’s get you a plan'
				: training.doneToday
					? training.next
						? `Next: ${training.next.title} ${training.next.day}`
						: 'Done and dusted'
					: training.session
						? `Today · ${training.session.exercises} exercises${training.lighter ? ' · lighter' : ''}`
						: training.week?.done
							? `${training.week.done} of ${training.week.of} this week`
							: training.next
								? `${training.next.title} ${training.next.day}`
								: 'Feet up'
	);
</script>

<div class="shortcuts" aria-label="Home shortcuts" role="group">
	<a class="tile dinner" class:on={tonight} href="/dinner">
		<GlassSurface radius={24} squish />
		<span class="tile-body">
			<span class="icon"><Icon name="dinner" size={22} /></span>
			<span>
				<span class="label">Plan dinner</span>
				<span class="state">{tonight ? `Tonight: ${tonight}` : 'What’s cooking?'}</span>
			</span>
		</span>
	</a>

	<a class="tile training" class:on={training?.session && !training.doneToday} href="/training">
		<GlassSurface radius={24} squish />
		<span class="tile-body">
			<span class="icon"><Icon name="dumbbell" size={22} /></span>
			<span>
				<span class="label">{label}</span>
				<span class="state">{subline}</span>
			</span>
		</span>
	</a>
</div>

<style>
	.shortcuts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}

	.tile {
		position: relative;
		display: block;
		color: inherit;
		text-decoration: none;
		height: 64px;
		padding: 0;
		border: 0;
		border-radius: var(--radius-tile);
		background: none;
		text-align: left;
		-webkit-touch-callout: none;
		user-select: none;
	}

	/* The lit tile's glow lives on its own layer and fades in and out, rather than animating the
	   big soft shadow itself, which would redraw the tile every frame while Today loads. */
	.tile::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: 0 14px 40px -14px color-mix(in srgb, var(--colour-accent) 55%, transparent);
		opacity: 0;
		transition: opacity var(--duration-settle) var(--ease-out);
		pointer-events: none;
	}

	.on::before {
		opacity: 1;
	}

	.tile-body {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 12px;
		height: 100%;
		padding: 0 14px;
		border-radius: inherit;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		transition: background-color var(--duration-settle) var(--ease-out);
	}

	.tile:global([data-pressed]) .tile-body {
		background-color: var(--colour-press);
	}

	.on .tile-body {
		background: linear-gradient(
			160deg,
			color-mix(in srgb, var(--colour-accent) 30%, transparent),
			color-mix(in srgb, var(--colour-accent) 10%, transparent)
		);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--colour-accent) 34%, transparent);
	}

	/* Icon on the left, words beside it: the compact shape of an iOS Control Centre tile. */
	.icon {
		display: grid;
		flex: none;
		color: var(--colour-text-muted);
	}

	.tile-body > span:last-child {
		min-width: 0;
	}

	.dinner .icon,
	.training .icon {
		color: var(--colour-accent);
	}

	.label {
		display: block;
		font-size: 0.9412rem;
		font-weight: var(--weight-medium);
	}

	.state {
		display: block;
		overflow: hidden;
		margin-top: 2px;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Larger Text: one tile a row, as tall as its words need. */
	:global([data-text-size='large']) .shortcuts {
		grid-template-columns: minmax(0, 1fr);
	}

	:global([data-text-size='large']) .tile {
		height: auto;
		min-height: 64px;
	}

	:global([data-text-size='large']) .tile-body {
		padding: 12px 14px;
	}
</style>
