<script lang="ts">
	import { working } from '#lib/ui/working.js';
	/**
	 * The plan, at a glance first: a hero card with the block's name, then a body lit up where the
	 * work goes with a two-line summary, then a glass card a session. Open a card for its
	 * exercises. For a draft, one main action (Start, which sends it to Hevy), and two quiet ones:
	 * plan it again (saying what to change, if you like) and bin it, which asks for a second tap.
	 */
	import { onDestroy } from 'svelte';
	import { enhance } from '$app/forms';
	import { TRAINING } from '#lib/copy/voice.js';
	import BodyMap from '#lib/features/training/BodyMap.svelte';
	import { DAY_NAME } from '#lib/features/training/program.js';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { placeholderReel } from '#lib/ui/placeholder-reel.js';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const starting = save();
	const redoing = save({ reset: true, after: () => (changing = false) });
	// Bin it: the first tap asks, the second does it. The question goes away after a few seconds.
	let sure = $state(false);
	let sureTimer: ReturnType<typeof setTimeout> | undefined;
	const binning = save({
		start: () => {
			if (sure) return;
			sure = true;
			clearTimeout(sureTimer);
			sureTimer = setTimeout(() => (sure = false), 4000);
			return false;
		}
	});
	let open = $state<string | null>(null);
	let changing = $state(false);

	onDestroy(() => clearTimeout(sureTimer));

	// While Claude plans again: a line every few seconds, so the wait looks like work.
	let waitLine = $state(0);
	$effect(() => {
		if (!redoing.busy) return;
		waitLine = 0;
		const timer = setInterval(
			() => (waitLine = Math.min(waitLine + 1, TRAINING.building.length - 1)),
			5000
		);
		return () => clearInterval(timer);
	});

	const busy = $derived(starting.busy || redoing.busy || binning.busy);
	const total = $derived(data.groups.reduce((sum, group) => sum + group.sets, 0));
</script>

<svelte:head>
	<title>{data.title} · home base</title>
</svelte:head>

<PageHeader
	title={data.which === 'draft' ? 'Your plan' : 'Plan'}
	back={{ href: '/training', name: 'Training' }}
/>

{#if redoing.busy}
	<div class="building" role="status">
		<div class="mark">
			<GlassSurface radius={48} glow />
			<span class="etch"><IconEtching icon="dumbbell" /></span>
		</div>
		<p class="building-title">Planning it again</p>
		{#key waitLine}<p class="building-line">{TRAINING.building[waitLine]}</p>{/key}
	</div>
{:else}
	<div class="plan">
		<section class="hero">
			<GlassSurface radius={28} squish lit />
			<div class="hero-body">
				<span class="motif"><IconEtching icon="dumbbell" /></span>
				<span class="caption-label"
					>{data.weeks} weeks · {data.sessions.length}
					{data.sessions.length === 1 ? 'day' : 'days'} a week</span
				>
				<h2 class="hero-title">{data.title}</h2>
				{#if data.replacing}
					<span class="chip"><Icon name="repeat" size={14} /> Replaces your current block</span>
				{/if}
			</div>
		</section>

		{#if data.which === 'draft' && !data.byAi}
			<p class="note" role="status"><Icon name="info" size={16} /> {TRAINING.standard}</p>
		{/if}

		<section class="focus" aria-labelledby="focus-title">
			<h3 id="focus-title" class="group-title">Where the work goes</h3>
			<div class="focus-card">
				<GlassSurface radius={28} />
				<div class="focus-body">
					<p class="focus-head">
						<span class="side">Front</span>
						{#if total}<span class="total"><strong>{total}</strong> hard sets a week</span>{/if}
						<span class="side">Back</span>
					</p>
					<BodyMap load={data.load} groups={data.groups} />
				</div>
			</div>
			{#if data.summary ?? data.why}
				<p class="summary">{data.summary ?? data.why}</p>
				{#if data.byAi}<span class="by-ai"><Icon name="sparkles" size={12} /> Written by AI</span
					>{/if}
			{/if}
		</section>

		<section aria-labelledby="week-title">
			<h3 id="week-title" class="group-title">Your week</h3>
			<ol class="sessions">
				{#each data.sessions as session (session.key)}
					<li class="session" class:open={open === session.key}>
						<GlassSurface radius={24} squish={open !== session.key} />
						<button
							type="button"
							class="head"
							aria-expanded={open === session.key}
							onclick={() => (open = open === session.key ? null : session.key)}
						>
							<span class="day" aria-label={DAY_NAME[session.weekday]}
								>{DAY_NAME[session.weekday].slice(0, 3)}</span
							>
							<span class="what">
								<strong>{session.title}</strong>
								<span>{session.focus} · {session.minutes} min</span>
							</span>
							<Icon name="chevron-down" size={18} />
						</button>
						{#if open === session.key}
							<ul class="exercises">
								{#each session.exercises as exercise, index (index)}
									<li>
										<span>{exercise.title}</span>
										<span class="target">{exercise.sets} × {exercise.target}</span>
									</li>
								{/each}
							</ul>
							<a class="edit" href="/training/plan/{session.key}"
								><Icon name="edit" size={14} /> Change this session</a
							>
						{/if}
					</li>
				{/each}
			</ol>
		</section>

		{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}

		{#if data.which === 'draft'}
			{#if changing}
				<form method="POST" action="?/again" class="change" use:enhance={redoing.enhance}>
					<label class="change-label" for="change">What should change?</label>
					<div class="change-row">
						<input
							id="change"
							class="field-input"
							name="change"
							maxlength="200"
							autocomplete="off"
							placeholder={TRAINING.change[0]}
							use:placeholderReel={TRAINING.change}
						/>
						<button class="button-secondary" disabled={busy} {@attach working(redoing.busy)}
							>Plan again</button
						>
					</div>
					<p class="hint">Or leave it blank for a fresh take.</p>
				</form>
			{/if}
			<div class="quiet">
				{#if !changing}
					<button
						type="button"
						class="button-quiet"
						disabled={busy}
						onclick={() => (changing = true)}><Icon name="repeat" size={16} /> Plan it again</button
					>
				{/if}
				<form method="POST" action="?/discard" use:enhance={binning.enhance}>
					<button class="button-quiet" class:sure disabled={binning.busy || starting.busy}>
						<Icon name="bin" size={16} />
						{binning.busy ? 'Binning…' : sure ? 'Tap again to bin it' : 'Bin this plan'}
					</button>
				</form>
			</div>
		{:else}
			<form method="POST" action="/training?/end" class="quiet" use:enhance>
				<button class="button-quiet">End this block</button>
			</form>
		{/if}
	</div>

	{#if data.which === 'draft'}
		<ActionDock>
			<form method="POST" action="?/start" class="grow" use:enhance={starting.enhance}>
				<button class="button-primary act" disabled={busy} {@attach working(starting.busy)}>
					{starting.busy ? 'Sending to Hevy…' : 'Start · send to Hevy'}
				</button>
			</form>
		</ActionDock>
	{/if}
{/if}

<style>
	.plan {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	/* The block, like Today's next plan: glass, the etching in the corner, a big display title. */
	.hero {
		position: relative;
		border-radius: var(--radius-card);
	}

	.hero-body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		min-height: 150px;
		padding: 18px 22px 22px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-accent-separator),
			var(--glass-highlight);
		overflow: hidden;
	}

	.hero-body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 75%);
		pointer-events: none;
	}

	.motif {
		position: absolute;
		right: 18px;
		bottom: 16px;
		z-index: -1;
		width: 96px;
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.14;
		pointer-events: none;
	}

	.hero .caption-label {
		color: var(--colour-accent);
	}

	.hero-title {
		max-width: 80%;
		margin: 10px 0 0;
		font-family: var(--font-display);
		font-size: var(--text-event-title);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		line-height: 1.05;
		overflow-wrap: anywhere;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-top: auto;
		padding: 5px 10px;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		font-size: var(--text-caption);
		font-weight: var(--weight-medium);
		color: var(--colour-text-muted);
		translate: 0 10px;
	}

	.note {
		display: flex;
		gap: 8px;
		align-items: flex-start;
		margin: 0;
		padding: 12px 14px;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.note :global(svg) {
		flex: none;
		margin-top: 2px;
	}

	.focus {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.focus .group-title {
		margin-bottom: 0;
	}

	.focus-card {
		position: relative;
		border-radius: var(--radius-card);
	}

	/* A soft pool of the accent behind the figure, like light through the glass. */
	.focus-body {
		position: relative;
		z-index: 1;
		padding: 14px 8px 10px;
		border-radius: inherit;
		background: radial-gradient(
			60% 45% at 50% 46%,
			color-mix(in srgb, var(--colour-accent) 12%, transparent),
			transparent 70%
		);
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.focus-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0;
		padding: 0 8px 4px;
	}

	.side {
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--colour-text-faint);
	}

	.total {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.total strong {
		margin-right: 4px;
		font-family: var(--font-display);
		font-size: var(--text-body);
		font-weight: var(--weight-display-m);
		font-variant-numeric: tabular-nums;
		color: var(--colour-text);
	}

	.summary {
		margin: 4px 4px 0;
		text-wrap: pretty;
	}

	.by-ai {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin: -6px 4px 0;
		font-size: var(--text-micro);
		font-weight: var(--weight-medium);
		color: var(--colour-text-faint);
	}

	.sessions {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.session {
		position: relative;
		border-radius: var(--radius-tile);
	}

	.head,
	.exercises,
	.edit {
		position: relative;
		z-index: 1;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 14px;
		width: 100%;
		min-height: 68px;
		padding: 12px 16px 12px 12px;
		border: 0;
		border-radius: var(--radius-tile);
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.open .head {
		border-radius: var(--radius-tile) var(--radius-tile) 0 0;
		box-shadow: none;
	}

	.open {
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.head :global(svg) {
		color: var(--colour-text-muted);
		transition: transform var(--duration-settle) var(--ease-out);
	}

	.open .head :global(svg) {
		transform: rotate(180deg);
	}

	/* The day, as a badge: the same circle Personal cards wear. */
	.day {
		display: grid;
		place-items: center;
		flex: none;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: var(--colour-accent-soft);
		font-size: var(--text-caption);
		font-weight: var(--weight-strong);
		letter-spacing: 0.04em;
		color: var(--colour-accent);
		text-transform: uppercase;
	}

	.what {
		flex: 1;
		min-width: 0;
	}

	.what strong {
		display: block;
		font-family: var(--font-display);
		font-size: var(--text-body);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.what span {
		display: block;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.exercises {
		margin: 0;
		padding: 0 16px 6px 70px;
		list-style: none;
	}

	.exercises li {
		display: flex;
		justify-content: space-between;
		gap: var(--space-m);
		padding: 9px 0;
		border-top: var(--hairline) solid var(--colour-separator);
		font-size: var(--text-small);
	}

	.target {
		flex: none;
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.edit {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 16px 16px 70px;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
		text-decoration: none;
	}

	.change {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.change-label {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.change-row {
		display: flex;
		gap: 8px;
	}

	.change-row input {
		flex: 1;
		min-width: 0;
	}

	.hint {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.quiet {
		display: flex;
		justify-content: center;
		flex-wrap: wrap;
		gap: var(--space-l);
	}

	.quiet .button-quiet {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.sure {
		color: var(--colour-danger);
	}

	.grow {
		flex: 1;
		min-width: 0;
	}

	.grow .act {
		width: 100%;
		justify-content: center;
	}

	.building {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-s);
		padding: var(--space-2xl) 0;
		text-align: center;
	}

	.mark {
		position: relative;
		width: 120px;
		height: 120px;
		margin-bottom: var(--space-l);
		border-radius: 48px;
		animation: breathe 2.4s var(--ease-out) infinite alternate;
	}

	.etch {
		position: absolute;
		inset: 28px;
		z-index: 1;
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.5;
	}

	.building-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	.building-line {
		margin: 0;
		color: var(--colour-text-muted);
		animation: line-in 500ms var(--ease-out) both;
	}

	@keyframes breathe {
		to {
			transform: scale(1.05);
		}
	}

	@keyframes line-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.mark,
		.building-line {
			animation: none;
		}
	}
</style>
