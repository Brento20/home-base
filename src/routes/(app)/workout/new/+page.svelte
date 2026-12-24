<script lang="ts">
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import { GOALS, KITS, TIMES } from '#lib/features/hevy/builder.js';
	import WorkoutEditor from '#lib/features/hevy/WorkoutEditor.svelte';
	import type { Workout } from '#lib/features/hevy/workout.js';
	import AssistBox from '#lib/ui/AssistBox.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ask = $derived(
		form && 'ask' in form && form.ask
			? form.ask
			: { minutes: 45, kit: 'gym', goal: 'muscle', avoid: '', useHistory: true }
	);
	const workout = $derived<Workout | null>(
		form && 'draft' in form && form.draft
			? form.draft
			: form && 'kept' in form
				? (form.kept as Workout | null)
				: null
	);
</script>

<svelte:head>
	<title>New workout · home base</title>
</svelte:head>

<PageHeader title="New workout" back={{ href: '/lists/tasks', name: 'Tasks' }} />

{#if !data.connected}
	<div class="connect">
		<span class="empty-motif"><IconEtching icon="dumbbell" /></span>
		<p>
			Workouts are built from your own Hevy exercises and sent to your Hevy as a routine. Connect it
			first: it takes a minute.
		</p>
		<a class="button-secondary" href="/profile/preferences/hevy">Connect Hevy</a>
	</div>
{:else}
	{#if data.ai}
		<AssistBox
			action="?/build"
			target=".workout-form"
			label="Say what you’re after, and it builds the session from your Hevy exercises."
			placeholder="Push day, go easy on the shoulders"
			submitLabel="Build it"
			busyLabel="Building your session…"
			outcome={form && 'assist' in form ? form.assist : null}
			filledNote="Built from your Hevy exercises."
			focusOnFail="#workout-title"
			initial={data.text}
			autostart={Boolean(data.text) && !form}
			allowEmpty
		>
			{#snippet extra()}
				<fieldset class="choices">
					<legend class="visually-hidden">How long</legend>
					<div class="choice-pills">
						{#each TIMES as minutes (minutes)}
							<label class="choice-pill">
								<input
									type="radio"
									name="minutes"
									value={minutes}
									checked={ask.minutes === minutes}
								/>
								{minutes} min
							</label>
						{/each}
					</div>
				</fieldset>
				<fieldset class="choices">
					<legend class="visually-hidden">Gear</legend>
					<div class="choice-pills">
						{#each Object.entries(KITS) as [value, label] (value)}
							<label class="choice-pill">
								<input type="radio" name="kit" {value} checked={ask.kit === value} />
								{label}
							</label>
						{/each}
					</div>
				</fieldset>
				<fieldset class="choices">
					<legend class="visually-hidden">Goal</legend>
					<div class="choice-pills">
						{#each Object.entries(GOALS) as [value, label] (value)}
							<label class="choice-pill">
								<input type="radio" name="goal" {value} checked={ask.goal === value} />
								{label}
							</label>
						{/each}
					</div>
				</fieldset>
				<input
					class="avoid"
					name="avoid"
					value={ask.avoid}
					placeholder="Anything sore, or to skip?"
					aria-label="Anything sore, or to skip?"
					maxlength="200"
					autocomplete="off"
				/>
				<label class="history">
					<input type="checkbox" name="history" checked={ask.useHistory} />
					<span>
						Use my Hevy history
						<span class="sub">Skips what you trained lately, starts from your last weights</span>
					</span>
				</label>
			{/snippet}
		</AssistBox>
	{/if}

	{#key form}
		<WorkoutEditor
			catalog={data.catalog}
			{workout}
			due={form && 'due' in form ? String(form.due) : 'today'}
			dueDate={form && 'dueDate' in form ? String(form.dueDate) : ''}
			action="?/create"
			submitLabel="Add workout"
			error={form && 'error' in form ? form.error : undefined}
		/>
	{/key}
{/if}

<style>
	.connect {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-m);
		max-width: 34ch;
		color: var(--colour-text-muted);
	}

	/* Empty screens get the cards' etched drawing, bolder, as their picture. */
	.empty-motif {
		display: block;
		width: 64px;
		--motif-colour: var(--colour-text);
		--motif-opacity: 0.22;
	}

	.connect p {
		margin: 0;
	}

	.choices {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	/* One row each, scrolling sideways if it must, so the choices don't stack up the screen. */
	.choices :global(.choice-pills) {
		flex-wrap: nowrap;
		overflow-x: auto;
		scrollbar-width: none;
		margin-inline: calc(-1 * var(--space-l));
		padding-inline: var(--space-l);
	}

	.choices :global(.choice-pill) {
		flex: none;
	}

	.avoid {
		width: 100%;
		padding: 10px 14px;
		border: 0;
		border-radius: var(--radius-field);
		background: var(--colour-press);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
		color: var(--colour-text);
		font-size: var(--text-small);
	}

	.history {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		font-size: var(--text-small);
	}

	.history input {
		margin-top: 3px;
		accent-color: var(--colour-accent);
	}

	.sub {
		display: block;
		color: var(--colour-text-muted);
		font-size: var(--text-caption);
	}
</style>
