<script lang="ts">
	/**
	 * The plan, at a glance first: the block's name and why, how many weeks, and a card a session
	 * (its day, name, muscles and length). Open a card for its exercises. One main action: Start
	 * (for a draft), which sends it to Hevy.
	 */
	import { enhance } from '$app/forms';
	import { DAY_NAME } from '#lib/features/training/program.js';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const starting = save();
	const redoing = save();
	let open = $state<string | null>(null);
</script>

<svelte:head>
	<title>{data.title} · home base</title>
</svelte:head>

<PageHeader title={data.which === 'draft' ? 'Your plan' : 'Plan'}>
	{#snippet lead()}
		<a class="button-quiet" href="/training"><Icon name="back" size={18} /> Training</a>
	{/snippet}
</PageHeader>

<div class="plan">
	<div class="intro">
		<h2>{data.title}</h2>
		{#if data.why}<p>{data.why}</p>{/if}
		<p class="facts">{data.weeks} weeks · {data.sessions.length} sessions a week</p>
		{#if data.replacing}<p class="facts">Starting it ends your current block.</p>{/if}
	</div>

	{#if data.sets.length}
		<ul class="sets" aria-label="Hard sets a week">
			{#each data.sets as [muscle, sets] (muscle)}
				<li><strong>{sets}</strong> {muscle}</li>
			{/each}
		</ul>
	{/if}

	<ol class="sessions">
		{#each data.sessions as session (session.key)}
			<li class="session" class:open={open === session.key}>
				<button
					type="button"
					class="head"
					aria-expanded={open === session.key}
					onclick={() => (open = open === session.key ? null : session.key)}
				>
					<span class="day">{DAY_NAME[session.weekday].slice(0, 3)}</span>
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
					<a class="edit" href="/training/plan/{session.key}">Change this session</a>
				{/if}
			</li>
		{/each}
	</ol>

	{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}

	{#if data.which === 'draft'}
		<div class="quiet">
			<form method="POST" action="?/again" use:enhance={redoing.enhance}>
				<button class="button-quiet" disabled={redoing.busy || starting.busy}
					>{redoing.busy ? 'Planning again…' : 'Plan it again'}</button
				>
			</form>
			<form method="POST" action="?/discard" use:enhance>
				<button class="button-quiet" disabled={redoing.busy || starting.busy}>Discard</button>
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
			<button class="button-primary act" disabled={starting.busy || redoing.busy}>
				{starting.busy ? 'Sending to Hevy…' : 'Start · send to Hevy'}
			</button>
		</form>
	</ActionDock>
{/if}

<style>
	.plan {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.intro h2 {
		margin: 0 0 6px;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		line-height: 1.1;
	}

	.intro p {
		margin: 0 0 4px;
		color: var(--colour-text-muted);
	}

	.facts {
		font-size: var(--text-small);
	}

	.sets {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.sets li {
		padding: 6px 12px;
		border-radius: 999px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
	}

	.sets strong {
		color: var(--colour-text);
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
		border-radius: 20px;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
	}

	.head {
		display: flex;
		align-items: center;
		gap: 14px;
		width: 100%;
		min-height: 64px;
		padding: 12px 16px;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.head :global(svg) {
		color: var(--colour-text-muted);
		transition: transform var(--duration-settle) var(--ease-out);
	}

	.open .head :global(svg) {
		transform: rotate(180deg);
	}

	.day {
		width: 36px;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
		text-transform: uppercase;
	}

	.what {
		flex: 1;
		min-width: 0;
	}

	.what strong {
		display: block;
		font-weight: var(--weight-medium);
	}

	.what span {
		display: block;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.exercises {
		margin: 0;
		padding: 0 16px 8px 66px;
		list-style: none;
	}

	.exercises li {
		display: flex;
		justify-content: space-between;
		gap: var(--space-m);
		padding: 8px 0;
		border-top: var(--hairline) solid var(--colour-separator);
		font-size: var(--text-small);
	}

	.target {
		flex: none;
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	.edit {
		display: block;
		padding: 4px 16px 14px 66px;
		font-size: var(--text-small);
		color: var(--colour-accent);
		text-decoration: none;
	}

	.quiet {
		display: flex;
		justify-content: center;
		gap: var(--space-l);
	}

	.grow {
		flex: 1;
		min-width: 0;
	}

	.grow .act {
		width: 100%;
		justify-content: center;
	}
</style>
