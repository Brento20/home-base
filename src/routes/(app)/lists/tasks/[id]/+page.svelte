<script lang="ts">
	import PageHeader from '#lib/ui/PageHeader.svelte';
	/**
	 * A task's details, read-only: the same shape as a plan's page. Edit (top right) opens the
	 * form; ticking it off and deleting are here, as everywhere else.
	 */
	import { enhance } from '$app/forms';
	import { save } from '#lib/ui/save.svelte.js';
	import LinkedText from '#lib/features/plans/LinkedText.svelte';
	import { repeatLabel } from '#lib/features/tasks/repeat.js';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { daysBetween, formatLongDate, formatTimeOfDay, zonedParts } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const task = $derived(data.task);
	const people = $derived(data.household.members);
	const assignee = $derived(people.find((person) => person.id === task.assigneeId));
	const nameOf = (id: string | null) => people.find((person) => person.id === id)?.displayName;

	const overdue = $derived(!task.completedAt && !!task.dueOn && task.dueOn < data.today);
	// "Due today", "Due in 3 days", "2 days overdue": the line above the title.
	const status = $derived.by(() => {
		if (task.completedAt) return 'Done';
		if (!task.dueOn) return 'No due date';
		if (overdue) {
			const late = daysBetween(task.dueOn, data.today);
			return late === 1 ? 'Overdue since yesterday' : `${late} days overdue`;
		}
		// The Due line below has the date, so this one says how soon.
		const away = daysBetween(data.today, task.dueOn);
		return away === 0 ? 'Due today' : away === 1 ? 'Due tomorrow' : `Due in ${away} days`;
	});
	const repeats = $derived(repeatLabel(task.repeat));
	const doneOn = $derived(task.completedAt ? zonedParts(new Date(task.completedAt)).date : null);

	const working = save();
</script>

<svelte:head>
	<title>{task.title} · home base</title>
</svelte:head>

<PageHeader back={{ href: '/lists/tasks', name: 'Tasks' }}>
	{#snippet trailing()}<a class="button-edit" href="/lists/tasks/{task.id}/edit">Edit</a>{/snippet}
</PageHeader>

<article class="summary">
	<header class="hero">
		<GlassSurface radius={28} lit />
		<div class="hero-body">
			<p class="status caption-label" class:overdue class:done={!!task.completedAt}>{status}</p>
			<h1>{task.title}</h1>
			<p class="who">
				<span
					class="ring"
					class:anyone={!assignee}
					style:--ring-colour={assignee?.accentColour ?? 'var(--colour-text-faint)'}
					aria-hidden="true"
				></span>
				{assignee ? assignee.displayName : 'Anyone'}
			</p>
		</div>
	</header>

	<!-- Label left, value right, on one panel, as in an event's details in Calendar. -->
	<dl class="grouped details">
		<div class="grouped-row">
			<dt class="grouped-label">Due</dt>
			<dd class="grouped-value" class:late={overdue}>
				{task.dueOn ? formatLongDate(task.dueOn, data.today) : 'Whenever'}
			</dd>
		</div>
		<div class="grouped-row">
			<dt class="grouped-label">Repeats</dt>
			<dd class="grouped-value">{repeats || 'Never'}</dd>
		</div>
		{#if task.remindAt}
			<div class="grouped-row">
				<dt class="grouped-label">Reminder</dt>
				<dd class="grouped-value">{formatTimeOfDay(task.remindAt)} on the day</dd>
			</div>
		{/if}
		{#if task.completedAt && doneOn}
			<div class="grouped-row">
				<dt class="grouped-label">Ticked off</dt>
				<dd class="grouped-value">
					{formatLongDate(doneOn, data.today)}{#if nameOf(task.completedBy)}
						by {nameOf(task.completedBy)}{/if}
				</dd>
			</div>
		{/if}
		{#if nameOf(task.createdBy)}
			<div class="grouped-row">
				<dt class="grouped-label">Added by</dt>
				<dd class="grouped-value">{nameOf(task.createdBy)}</dd>
			</div>
		{/if}
	</dl>

	{#if task.notes}
		<section class="note" aria-labelledby="note-heading">
			<h2 id="note-heading" class="caption-label">Notes</h2>
			<p class="note-text"><LinkedText text={task.notes} /></p>
		</section>
	{/if}

	<form
		method="POST"
		action={task.completedAt ? '?/reopen' : '?/complete'}
		use:enhance={working.enhance}
	>
		{#if task.completedAt}
			<button class="button-secondary" disabled={working.busy}>
				{working.busy ? 'Putting it back…' : 'Put it back on the list'}
			</button>
		{:else}
			<button class="button-primary" disabled={working.busy}>
				<Icon name="check" size={18} />
				{working.busy ? 'Ticking off…' : 'Tick it off'}
			</button>
		{/if}
	</form>
</article>

<ConfirmDelete action="?/delete" label="Delete task" />

<style>
	.summary {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
	}

	.hero {
		position: relative;
		border-radius: var(--radius-card);
	}

	.hero-body {
		position: relative;
		z-index: 1;
		padding: 24px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.status.overdue {
		color: var(--colour-danger);
	}

	h1 {
		margin-top: 8px;
		font-size: var(--text-event-title);
		line-height: 1.05;
		font-family: var(--font-display);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		overflow-wrap: anywhere;
	}

	.done ~ h1 {
		color: var(--colour-text-muted);
	}

	.who {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 14px;
		font-size: var(--text-body);
	}

	/* The same ring as the task's row: their colour, dashed for anyone. */
	.ring {
		flex: none;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 2px solid var(--ring-ink);
	}

	.ring.anyone {
		border-style: dashed;
	}

	/* <dl> rows: separators drawn the grouped way, by sibling, since these aren't <li>s. */
	.details > .grouped-row + .grouped-row {
		box-shadow: inset 0 var(--hairline) var(--colour-separator);
		background-clip: padding-box;
	}

	.details .grouped-row {
		min-height: 50px;
	}

	dt {
		color: var(--colour-text-muted);
	}

	.note {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 0 4px;
	}

	.note-text {
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	dd {
		margin: 0;
		max-width: 65%;
		color: var(--colour-text);
		text-align: right;
	}

	dd.late {
		color: var(--colour-danger);
	}

	form {
		margin: 0;
	}

	form button {
		display: flex;
		width: 100%;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}
</style>
