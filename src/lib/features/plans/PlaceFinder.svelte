<script lang="ts">
	/**
	 * Under the plan form's Where: finding the place online, then offering it.
	 *
	 *   Look it up      a quiet button once Where has something (or it starts itself, when the
	 *                   place came from an invite)
	 *   Looking up…     a shimmering line, with Cancel
	 *   Found           a card: the name, address, what came with it and where from; Add to
	 *                   plan or Not this one. Nothing goes on the plan until you say so.
	 *   Added           one line with a tick, and × to take it off. Sent as the hidden "place"
	 *   Not found       a line saying so: the plan still gets a map link from what's typed
	 *
	 * Only what's in Where is sent to be searched: the venue's name and suburb.
	 *
	 * Motion (apple-design, animate skills): the card arrives from just above its place (4px,
	 * 250ms) as the field it belongs to, adding folds it into one line, and nothing slides
	 * sideways. With Reduce Motion it only fades.
	 */
	import { untrack } from 'svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { hoursOn, placeFacts, stillMeans, type Place } from './place.js';

	interface Props {
		/** The place the plan already has (editing, or a form that bounced back). */
		initial: Place | null;
		/** What's in Where right now. */
		where: string;
		/** Looking up is on here (AI on, or sample mode). */
		enabled: boolean;
		/** What to look up as soon as it's shown (the place read from an invite), or ''. */
		auto?: string;
		/** The plan's weekday (0 is Sunday), for the hours that matter. */
		weekday: number | null;
		/** Adding it: the form can put its name in Where if that's empty. */
		onadd?: (place: Place) => void;
	}

	let { initial, where, enabled, auto = '', weekday, onadd }: Props = $props();

	type State =
		| { kind: 'idle' }
		| { kind: 'looking'; query: string }
		| { kind: 'found'; place: Place }
		| { kind: 'added'; place: Place }
		| { kind: 'missing'; query: string };

	let stage = $state<State>(
		untrack(() => (initial ? { kind: 'added', place: initial } : { kind: 'idle' }))
	);
	/** What was last searched, so the same words aren't offered again straight after. */
	let searched = $state(untrack(() => initial?.name ?? ''));
	let controller: AbortController | null = null;

	const typed = $derived(where.trim());
	const canLook = $derived(enabled && typed.length >= 3 && typed !== searched);

	async function lookUp(query: string) {
		controller?.abort();
		controller = new AbortController();
		stage = { kind: 'looking', query };
		searched = query;
		try {
			const response = await fetch('/plans/place', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ query }),
				signal: controller.signal
			});
			const { place } = response.ok
				? ((await response.json()) as { place: Place | null })
				: { place: null };
			stage = place ? { kind: 'found', place } : { kind: 'missing', query };
		} catch (problem) {
			if ((problem as Error).name === 'AbortError') return;
			stage = { kind: 'missing', query };
		}
	}

	function cancel() {
		controller?.abort();
		stage = { kind: 'idle' };
	}

	function add(place: Place) {
		stage = { kind: 'added', place };
		onadd?.(place);
	}

	// From an invite: look its place up straight away.
	$effect(() => {
		const query = untrack(() => auto.trim());
		if (enabled && query && untrack(() => stage.kind === 'idle')) void lookUp(query);
	});

	// Typing somewhere else in Where lets the found (or added) place go.
	$effect(() => {
		const now = typed;
		untrack(() => {
			if ((stage.kind === 'added' || stage.kind === 'found') && !stillMeans(now, stage.place))
				stage = { kind: 'idle' };
			if (stage.kind === 'missing' && now !== stage.query) stage = { kind: 'idle' };
		});
	});

	const hours = (place: Place) => (weekday === null ? null : hoursOn(place, weekday));
</script>

<input
	type="hidden"
	name="place"
	value={stage.kind === 'added' ? JSON.stringify(stage.place) : ''}
/>

{#if stage.kind === 'looking'}
	<div class="looking" role="status">
		<span class="shimmer">Looking up {stage.query}…</span>
		<button class="button-quiet small" type="button" onclick={cancel}>Cancel</button>
	</div>
{:else if stage.kind === 'found'}
	{@const place = stage.place}
	<div class="found">
		<div class="found-text">
			<strong class="found-name">{place.name}</strong>
			{#if place.address}<span class="found-line">{place.address}</span>{/if}
			{#if placeFacts(place) || hours(place)}
				<span class="found-line muted">
					{[placeFacts(place) && `${placeFacts(place)} found`, hours(place)]
						.filter(Boolean)
						.join(' · ')}
				</span>
			{/if}
			{#if place.source}<span class="found-source">From {place.source}. Worth a check.</span>{/if}
		</div>
		<div class="found-actions">
			<button class="button-primary small" type="button" onclick={() => add(place)}>
				Add to plan
			</button>
			<button class="button-quiet small" type="button" onclick={() => (stage = { kind: 'idle' })}>
				Not this one
			</button>
		</div>
	</div>
{:else if stage.kind === 'added'}
	<div class="added">
		<span class="added-tick" aria-hidden="true"><Icon name="check" size={16} /></span>
		<span class="added-text">
			<span class="added-name">{stage.place.name}</span>
			{#if stage.place.address}<span class="added-address">{stage.place.address}</span>{/if}
		</span>
		<button
			class="added-remove"
			type="button"
			aria-label="Take {stage.place.name} off the plan"
			onclick={() => (stage = { kind: 'idle' })}
		>
			<Icon name="close" size={16} />
		</button>
	</div>
{:else if stage.kind === 'missing'}
	<p class="missing">Couldn’t find it online. The plan still gets a map link.</p>
{:else if canLook}
	<button class="look-up" type="button" onclick={() => lookUp(typed)}>
		<Icon name="search" size={16} /> Look it up
	</button>
{/if}

<style>
	.looking,
	.added,
	.found,
	.missing,
	.look-up {
		animation: arrive var(--duration-settle, 250ms) var(--ease-out) both;
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}

	.looking {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-s);
		min-height: 36px;
		font-size: var(--text-small);
	}

	/* The words shimmer while it searches, as the AI box does while it reads. */
	.shimmer {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: transparent;
		background: linear-gradient(
				90deg,
				var(--colour-text-muted) 0 40%,
				var(--colour-text) 50%,
				var(--colour-text-muted) 60% 100%
			)
			0 0 / 250% 100%;
		background-clip: text;
		animation: shimmer 1.6s linear infinite;
	}

	@keyframes shimmer {
		to {
			background-position: -150% 0;
		}
	}

	.small {
		min-height: 36px;
		padding-inline: 14px;
		font-size: var(--text-small);
	}

	.found {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 14px 16px;
		border-radius: var(--radius-tile);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.found-text {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.found-name {
		font-weight: var(--weight-strong);
	}

	.found-line {
		font-size: var(--text-small);
		overflow-wrap: anywhere;
	}

	.muted {
		color: var(--colour-text-muted);
	}

	.found-source {
		margin-top: 4px;
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
	}

	.found-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.added {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
	}

	.added-tick {
		display: grid;
		place-items: center;
		flex: none;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: var(--colour-accent);
		color: var(--colour-on-accent);
	}

	.added-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		font-size: var(--text-small);
	}

	.added-name {
		font-weight: var(--weight-medium);
	}

	.added-address {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--colour-text-muted);
	}

	.added-remove {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--tap-target);
		height: var(--tap-target);
		margin-right: -10px;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--colour-text-faint);
		cursor: pointer;
	}

	.added-remove:active {
		transform: scale(0.94);
	}

	.missing {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.look-up {
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		gap: 6px;
		min-height: 36px;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
		cursor: pointer;
	}

	.look-up:active {
		opacity: 0.6;
	}

	@media (prefers-reduced-motion: reduce) {
		.looking,
		.added,
		.found,
		.missing,
		.look-up {
			animation-name: fade;
		}

		.shimmer {
			animation: none;
			color: var(--colour-text-muted);
		}

		.added-remove:active {
			transform: none;
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}
</style>
