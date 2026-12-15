<script lang="ts">
	import { enhance } from '$app/forms';
	import { setsLine, minutesFor } from '#lib/features/hevy/workout.js';
	import { formatDueLabel } from '#lib/time.js';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import Avatar from '#lib/ui/Avatar.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const task = $derived(data.task);
	const workout = $derived(task.workout);
	const sending = save();
	const finishing = save();
	const rest = (seconds: number) =>
		seconds < 60 ? `${seconds} s rest` : `${Math.round((seconds / 60) * 10) / 10} min rest`;

	// Delete takes two taps, like Skip on a dinner.
	let deleteArmed = $state(false);
	let deleteTimer: ReturnType<typeof setTimeout> | undefined;
	function armDelete(event: MouseEvent) {
		if (deleteArmed) return;
		event.preventDefault();
		deleteArmed = true;
		clearTimeout(deleteTimer);
		deleteTimer = setTimeout(() => (deleteArmed = false), 4000);
	}
</script>

<svelte:head>
	<title>{workout.title} · home base</title>
</svelte:head>

<PageHeader title={workout.title}>
	{#snippet lead()}
		<a class="button-quiet" href="/"><Icon name="back" size={18} /> Today</a>
	{/snippet}
	{#snippet trailing()}
		{#if data.mine && !task.completedAt}
			<a class="button-edit" href="/workout/{task.id}/edit">Edit</a>
		{/if}
	{/snippet}
</PageHeader>

<div class="workout">
	<dl class="facts">
		<div>
			<dt>When</dt>
			<dd>{task.dueOn ? formatDueLabel(task.dueOn) : 'Whenever'}</dd>
		</div>
		<div>
			<dt>Who</dt>
			<dd class="who">
				{#if data.person}<Avatar person={data.person} size={20} dot />
					{data.mine ? 'You' : data.person.displayName}{/if}
			</dd>
		</div>
		<div>
			<dt>About</dt>
			<dd>{minutesFor(workout)} min</dd>
		</div>
	</dl>

	{#if workout.notes}<p class="notes">{workout.notes}</p>{/if}

	{#if data.mine}
		<section class="hevy" aria-label="Hevy">
			{#if !data.connected}
				<p>Connect Hevy to send this to your routines.</p>
				<a class="button-secondary" href="/profile/preferences/hevy">Connect Hevy</a>
			{:else}
				<p>
					{#if form?.sent === 'added'}
						<Icon name="check" size={18} /> In your Hevy routines. Open Hevy to start it.
					{:else if form?.sent === 'updated'}
						<Icon name="check" size={18} /> Updated in Hevy.
					{:else if task.hevyRoutineId}
						In your Hevy routines. Changed it here? Send it again to update it.
					{:else}
						Send it to Hevy and it’s ready in your routines.
					{/if}
				</p>
				{#if form?.send?.message}<p class="field-error" role="alert">{form.send.message}</p>{/if}
				<form method="POST" action="?/send" use:enhance={sending.enhance}>
					<button class="button-secondary" disabled={sending.busy}>
						{sending.busy ? 'Sending…' : task.hevyRoutineId ? 'Update in Hevy' : 'Send to Hevy'}
					</button>
				</form>
			{/if}
		</section>
	{/if}

	<ol class="exercises">
		{#each workout.exercises as exercise (exercise.templateId)}
			<li>
				<h2>{exercise.title}</h2>
				<p class="line">{setsLine(exercise)} · {rest(exercise.restSeconds)}</p>
				{#if exercise.notes}<p class="cue">{exercise.notes}</p>{/if}
			</li>
		{/each}
	</ol>

	{#if data.mine}
		<form method="POST" action="?/delete" use:enhance={finishing.enhance} class="delete">
			<button
				class="button-quiet"
				class:armed={deleteArmed}
				onclick={armDelete}
				disabled={finishing.busy}
				aria-live="polite">{deleteArmed ? 'Delete this workout?' : 'Delete workout'}</button
			>
		</form>
	{/if}
</div>

{#if !task.completedAt}
	<ActionDock>
		<form method="POST" action="?/done" class="grow" use:enhance={finishing.enhance}>
			<button class="button-primary act" disabled={finishing.busy}>
				<Icon name="check" size={18} /> Done
			</button>
		</form>
	</ActionDock>
{/if}

<style>
	.workout {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-l);
		margin: calc(-1 * var(--space-m)) 0 0;
	}

	.facts div {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	dt {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	dd {
		margin: 0;
		font-weight: var(--weight-medium);
	}

	.who {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.notes {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.hevy {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-s);
		padding: var(--space-m);
		border-radius: 22px;
		background: var(--colour-press);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.hevy p {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-size: var(--text-small);
	}

	.hevy p :global(svg) {
		flex: none;
		color: var(--colour-accent);
	}

	.exercises {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}

	.exercises li {
		padding: var(--space-s) 0;
		border-bottom: var(--hairline) solid var(--colour-separator);
	}

	h2 {
		margin: 0;
		font-size: var(--text-body);
		font-weight: var(--weight-strong);
	}

	.line {
		margin: 2px 0 0;
		color: var(--colour-text-muted);
		font-size: var(--text-small);
		font-variant-numeric: tabular-nums;
	}

	.cue {
		margin: 4px 0 0;
		font-size: var(--text-small);
	}

	.delete {
		align-self: center;
	}

	.armed {
		color: var(--colour-danger, var(--colour-accent));
		font-weight: var(--weight-medium);
	}

	.grow {
		flex: 1;
		min-width: 0;
	}

	.grow .act {
		width: 100%;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
	}
</style>
