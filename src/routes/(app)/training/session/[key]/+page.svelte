<script lang="ts">
	/**
	 * A session: each lift's target, and last time's sets under it, small. It's in Hevy already
	 * (the routine), so the main thing here is what to lift. Changing it for today sits folded
	 * away under "Not feeling it?".
	 */
	import { enhance } from '$app/forms';
	import BodyMap from '#lib/features/training/BodyMap.svelte';
	import TrainingHero from '#lib/features/training/TrainingHero.svelte';
	import { DAY_NAME } from '#lib/features/training/program.js';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import { restLabel as rest } from '#lib/features/hevy/workout.js';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const adjusting = save();
	let showAdjust = $state(false);
</script>

<svelte:head>
	<title>{data.session.title} · home base</title>
</svelte:head>

<PageHeader title="Session">
	{#snippet lead()}
		<a class="button-quiet" href="/training"><Icon name="back" size={18} /> Training</a>
	{/snippet}
</PageHeader>

<div class="session">
	<TrainingHero
		eyebrow="{DAY_NAME[data.session.weekday]} · about {data.session.minutes} min"
		title={data.session.title}
		glow
	>
		{data.session.focus}
	</TrainingHero>

	<div class="glance">
		<div class="map"><BodyMap load={data.load} compact /></div>
		<ul class="facts">
			<li><strong>{data.exercises.length}</strong> exercises</li>
			<li class="hevy"><Icon name="check" size={16} /> Ready in Hevy</li>
			{#if data.lighter}<li class="lighter">Lighter week: half the sets, a bit less weight</li>{/if}
		</ul>
	</div>

	<div class="lifts-card">
		<GlassSurface radius={24} />
		<ol class="lifts">
			{#each data.exercises as exercise, index (index)}
				<li>
					<span class="number" aria-hidden="true">{index + 1}</span>
					<div class="lift">
						<div class="row">
							<span class="name">{exercise.title}</span>
							<span class="target">{exercise.sets} × {exercise.target}</span>
						</div>
						<p class="small">
							{#if exercise.last}Last time {exercise.last}{:else}First go{/if} · rest {rest(
								exercise.rest
							)}
							{#if exercise.warmups}· {exercise.warmups} warm-up{exercise.warmups > 1
									? 's'
									: ''}{/if}
						</p>
						{#if exercise.notes}<p class="cue">{exercise.notes}</p>{/if}
					</div>
				</li>
			{/each}
		</ol>
	</div>

	<section class="adjust">
		<button
			type="button"
			class="toggle"
			aria-expanded={showAdjust}
			onclick={() => (showAdjust = !showAdjust)}
		>
			Not feeling it? <span>Change it for today</span>
			<Icon name="chevron-down" size={16} />
		</button>
		{#if showAdjust}
			<form method="POST" action="?/adjust" class="form-stack" use:enhance={adjusting.enhance}>
				<fieldset class="pills">
					<legend class="visually-hidden">Time you have</legend>
					<div class="choice-pills">
						{#each [20, 30, 45] as minutes (minutes)}
							<label class="choice-pill"
								><input type="radio" name="minutes" value={minutes} /> {minutes} min</label
							>
						{/each}
					</div>
				</fieldset>
				<input
					class="field-input"
					name="sore"
					placeholder="Anything sore?"
					maxlength="120"
					autocomplete="off"
				/>
				{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}
				<button class="button-secondary" disabled={adjusting.busy}
					>{adjusting.busy ? 'Adjusting…' : 'Adjust today’s session'}</button
				>
				<p class="small">Makes a one-off workout for today. Your plan stays as it is.</p>
			</form>
		{/if}
	</section>
</div>

<style>
	.session {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.glance {
		display: flex;
		align-items: center;
		gap: var(--space-l);
	}

	.map {
		flex: none;
		width: 156px;
	}

	.facts {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.facts strong {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		color: var(--colour-text);
	}

	.hevy {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.hevy :global(svg) {
		color: var(--colour-accent);
	}

	.lighter {
		color: var(--colour-accent);
	}

	.lifts-card {
		position: relative;
		border-radius: 24px;
	}

	.lifts {
		position: relative;
		z-index: 1;
		margin: 0;
		padding: 4px 16px;
		border-radius: inherit;
		list-style: none;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.lifts li {
		display: flex;
		gap: 12px;
		padding: 14px 0;
	}

	.lifts li + li {
		border-top: var(--hairline) solid var(--colour-separator);
	}

	.number {
		display: grid;
		flex: none;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--colour-accent-soft);
		font-size: var(--text-caption);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
		font-variant-numeric: tabular-nums;
	}

	.lift {
		flex: 1;
		min-width: 0;
	}

	.row {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--space-m);
	}

	.name {
		font-weight: var(--weight-medium);
	}

	.target {
		flex: none;
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
	}

	.small {
		margin: 2px 0 0;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.cue {
		margin: 2px 0 0;
		font-size: var(--text-caption);
		color: var(--colour-accent);
	}

	.toggle {
		display: flex;
		align-items: center;
		gap: 6px;
		width: 100%;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--colour-text);
		font: inherit;
		font-weight: var(--weight-medium);
		cursor: pointer;
	}

	.toggle span {
		color: var(--colour-text-muted);
		font-weight: normal;
	}

	.toggle :global(svg) {
		margin-left: auto;
		color: var(--colour-text-muted);
	}

	.pills {
		margin: 0;
		padding: 0;
		border: 0;
	}
</style>
