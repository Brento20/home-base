<script lang="ts">
	import SearchCancel from '#lib/ui/SearchCancel.svelte';
	/**
	 * Building or changing a workout: its name, then each exercise with its sets (weight, reps or
	 * a range like 8–12, or time), rest and a note, in the order they're done. Exercises come from
	 * the person's own Hevy list, found by name. The whole workout goes to the server as one
	 * hidden JSON field, checked there against the same list (cleanWorkout), so what's sent to
	 * Hevy is always something Hevy has.
	 *
	 * Every number is a named field, so when the AI builder fills it in, what it filled glows
	 * (ai-fill.ts) like any other form.
	 */
	import { untrack } from 'svelte';
	import DueChoice from '#lib/features/tasks/DueChoice.svelte';
	import FormShell from '#lib/ui/FormShell.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import {
		cleanSet,
		exerciseFrom,
		EXERCISES_MAX,
		measures,
		minutesFor,
		nextSet,
		SETS_MAX,
		WORKOUT_TITLE_MAX,
		type CatalogExercise,
		type Workout,
		type WorkoutExercise,
		type WorkoutSet
	} from './workout.js';

	interface Props {
		catalog: CatalogExercise[];
		workout: Workout | null;
		/** When it's for, or null for a session in a plan (its day is the plan's). */
		due: string | null;
		dueDate?: string;
		action: string;
		submitLabel: string;
		error?: string;
	}

	let { catalog, workout, due, dueDate = '', action, submitLabel, error }: Props = $props();

	let title = $state(untrack(() => workout?.title ?? ''));
	let notes = $state(untrack(() => workout?.notes ?? ''));
	let exercises = $state<WorkoutExercise[]>(
		untrack(() => structuredClone($state.snapshot(workout?.exercises) ?? []))
	);
	let search = $state('');
	// The search has the keyboard or holds a search: Cancel shows beside it.
	let searching = $state(false);

	const RESTS = [30, 45, 60, 90, 120, 150, 180, 240];
	const restLabel = (seconds: number) =>
		seconds < 60
			? `${seconds} s`
			: seconds % 60
				? `${Math.floor(seconds / 60)} min ${seconds % 60} s`
				: `${seconds / 60} min`;
	const muscle = (exercise: { templateId?: string; id?: string }) => {
		const known = catalog.find((entry) => entry.id === (exercise.templateId ?? exercise.id));
		return known ? known.muscle.replaceAll('_', ' ') : '';
	};

	const matches = $derived.by(() => {
		const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
		if (!words.length) return [];
		return catalog
			.filter((entry) => {
				const hay = `${entry.title} ${entry.muscle} ${entry.equipment}`.toLowerCase();
				return words.every((word) => hay.includes(word));
			})
			.slice(0, 8);
	});

	const json = $derived(JSON.stringify({ title, notes, exercises }));
	const minutes = $derived(
		exercises.length ? minutesFor({ title, notes, exercises: $state.snapshot(exercises) }) : 0
	);

	function add(known: CatalogExercise) {
		if (exercises.length >= EXERCISES_MAX) return;
		exercises.push(exerciseFrom(known));
		search = '';
	}

	function move(index: number, by: -1 | 1) {
		const to = index + by;
		if (to < 0 || to >= exercises.length) return;
		const [taken] = exercises.splice(index, 1);
		exercises.splice(to, 0, taken);
	}

	/** "8", "8-12" or "8–12" into the set's reps. */
	function setReps(set: WorkoutSet, typed: string) {
		const [low, high] = typed.split(/\s*[-–]\s*/).map((part) => Number(part));
		const range = high !== undefined && Number.isFinite(high) && high !== low;
		Object.assign(
			set,
			cleanSet(
				{
					...set,
					reps: range ? null : Number.isFinite(low) && typed.trim() ? low : null,
					repMin: range ? low : null,
					repMax: range ? high : null
				},
				'weight_reps'
			),
			{ type: set.type, weightKg: set.weightKg, seconds: set.seconds, metres: set.metres }
		);
	}

	const repsText = (set: WorkoutSet) =>
		set.repMin !== null && set.repMax !== null
			? `${set.repMin}–${set.repMax}`
			: set.reps !== null
				? String(set.reps)
				: '';

	const number = (typed: string) => (typed.trim() === '' ? null : Number(typed));
</script>

<FormShell {action} {submitLabel} class="workout-form">
	<input type="hidden" name="workout" value={json} />

	<label class="field">
		<span class="field-label">What’s the session?</span>
		<input
			id="workout-title"
			class="field-input"
			name="title"
			bind:value={title}
			placeholder="Push day"
			maxlength={WORKOUT_TITLE_MAX}
			autocomplete="off"
			required
		/>
	</label>

	{#if due !== null}<DueChoice {due} date={dueDate} />{/if}

	{#if error}<p class="field-error" role="alert">{error}</p>{/if}

	{#if exercises.length}
		<p class="summary">
			{exercises.length}
			{exercises.length === 1 ? 'exercise' : 'exercises'} · about {minutes} min
		</p>
	{/if}

	<ol class="exercises">
		{#each exercises as exercise, index (exercise)}
			{@const has = measures(exercise.kind)}
			<li class="exercise">
				<div class="exercise-head">
					<div>
						<h3>{exercise.title}</h3>
						{#if muscle(exercise)}<p class="muscle">{muscle(exercise)}</p>{/if}
					</div>
					<div class="tools">
						<button
							type="button"
							class="icon-button"
							aria-label="Move {exercise.title} up"
							disabled={index === 0}
							onclick={() => move(index, -1)}><Icon name="chevron-up" size={18} /></button
						>
						<button
							type="button"
							class="icon-button"
							aria-label="Move {exercise.title} down"
							disabled={index === exercises.length - 1}
							onclick={() => move(index, 1)}><Icon name="chevron-down" size={18} /></button
						>
						<button
							type="button"
							class="icon-button"
							aria-label="Remove {exercise.title}"
							onclick={() => exercises.splice(index, 1)}><Icon name="close" size={18} /></button
						>
					</div>
				</div>

				<table class="sets">
					<thead>
						<tr>
							<th scope="col">Set</th>
							{#if has.weight}<th scope="col">kg</th>{/if}
							{#if has.reps}<th scope="col">Reps</th>{/if}
							{#if has.seconds}<th scope="col">Seconds</th>{/if}
							{#if has.metres}<th scope="col">Metres</th>{/if}
							<th><span class="visually-hidden">Remove</span></th>
						</tr>
					</thead>
					<tbody>
						{#each exercise.sets as set, number_ (number_)}
							<tr class:warmup={set.type === 'warmup'}>
								<td>
									<button
										type="button"
										class="set-type"
										aria-label={set.type === 'warmup'
											? `Warm-up set. Make it a working set`
											: `Set ${number_ + 1}. Make it a warm-up`}
										onclick={() => (set.type = set.type === 'warmup' ? 'normal' : 'warmup')}
										>{set.type === 'warmup' ? 'W' : number_ + 1}</button
									>
								</td>
								{#if has.weight}
									<td>
										<input
											class="cell"
											name="weight-{index}-{number_}"
											inputmode="decimal"
											aria-label="{exercise.title}, set {number_ + 1}, kilograms"
											value={set.weightKg ?? ''}
											placeholder="–"
											onchange={(event) =>
												(set.weightKg = cleanSet(
													{ weightKg: number(event.currentTarget.value) },
													'weight_reps'
												).weightKg)}
										/>
									</td>
								{/if}
								{#if has.reps}
									<td>
										<input
											class="cell"
											name="reps-{index}-{number_}"
											inputmode="numeric"
											aria-label="{exercise.title}, set {number_ + 1}, reps"
											value={repsText(set)}
											placeholder="–"
											onchange={(event) => setReps(set, event.currentTarget.value)}
										/>
									</td>
								{/if}
								{#if has.seconds}
									<td>
										<input
											class="cell"
											name="seconds-{index}-{number_}"
											inputmode="numeric"
											aria-label="{exercise.title}, set {number_ + 1}, seconds"
											value={set.seconds ?? ''}
											placeholder="–"
											onchange={(event) =>
												(set.seconds = cleanSet(
													{ seconds: number(event.currentTarget.value) },
													'duration'
												).seconds)}
										/>
									</td>
								{/if}
								{#if has.metres}
									<td>
										<input
											class="cell"
											name="metres-{index}-{number_}"
											inputmode="numeric"
											aria-label="{exercise.title}, set {number_ + 1}, metres"
											value={set.metres ?? ''}
											placeholder="–"
											onchange={(event) =>
												(set.metres = cleanSet(
													{ metres: number(event.currentTarget.value) },
													'distance_duration'
												).metres)}
										/>
									</td>
								{/if}
								<td>
									<button
										type="button"
										class="icon-button small"
										aria-label="Remove set {number_ + 1} of {exercise.title}"
										disabled={exercise.sets.length === 1}
										onclick={() => exercise.sets.splice(number_, 1)}
										><Icon name="minus" size={16} /></button
									>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>

				<div class="exercise-foot">
					<button
						type="button"
						class="button-quiet"
						disabled={exercise.sets.length >= SETS_MAX}
						onclick={() => exercise.sets.push(nextSet(exercise))}
						><Icon name="plus" size={16} /> Add set</button
					>
					<label class="rest">
						<span>Rest</span>
						<select name="rest-{index}" bind:value={exercise.restSeconds}>
							{#each RESTS.includes(exercise.restSeconds) ? RESTS : [...RESTS, exercise.restSeconds].sort((a, b) => a - b) as seconds (seconds)}
								<option value={seconds}>{restLabel(seconds)}</option>
							{/each}
						</select>
					</label>
				</div>
				<input
					class="note"
					name="note-{index}"
					bind:value={exercise.notes}
					placeholder="Add a note"
					aria-label="Note for {exercise.title}"
					maxlength="200"
				/>
			</li>
		{/each}
	</ol>

	{#if exercises.length < EXERCISES_MAX}
		<div class="add">
			<div class="field">
				<label class="field-label" for="exercise-search"
					>{exercises.length ? 'Add an exercise' : 'Add exercises'}</label
				>
				<div class="search-row">
					<input
						id="exercise-search"
						class="field-input"
						type="search"
						bind:value={search}
						onfocus={() => (searching = true)}
						onblur={() => (searching = !!search)}
						placeholder="Search your Hevy exercises"
						autocomplete="off"
						enterkeyhint="search"
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								if (matches[0]) add(matches[0]);
							}
						}}
					/>
					<SearchCancel
						shown={searching}
						oncancel={() => {
							search = '';
							searching = false;
						}}
					/>
				</div>
			</div>
			{#if matches.length}
				<ul class="grouped matches" aria-label="Exercises">
					{#each matches as match (match.id)}
						<li>
							<button type="button" class="grouped-row" onclick={() => add(match)}>
								<span class="grouped-label"
									>{match.title}<span class="grouped-sub">{match.muscle.replaceAll('_', ' ')}</span
									></span
								>
								<Icon name="plus" size={18} />
							</button>
						</li>
					{/each}
				</ul>
			{:else if search.trim()}
				<p class="hint">Nothing in your Hevy exercises by that name.</p>
			{/if}
		</div>
	{/if}

	<label class="field">
		<span class="field-label">Note for the session</span>
		<input
			class="field-input"
			name="notes"
			bind:value={notes}
			placeholder="Keep a rep or two in the tank"
			maxlength="500"
		/>
	</label>
</FormShell>

<style>
	.summary {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.exercises {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
	}

	.exercise {
		padding: var(--space-m);
		border-radius: var(--radius-card, 20px);
		background: var(--colour-press);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.exercise-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--space-s);
	}

	h3 {
		margin: 0;
		font-size: var(--text-body);
		font-weight: 600;
	}

	.muscle {
		margin: 2px 0 0;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		text-transform: capitalize;
	}

	.tools {
		display: flex;
		gap: 2px;
		margin: -6px -6px 0 0;
	}

	.icon-button {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: 0;
		border-radius: 10px;
		background: none;
		color: var(--colour-text-muted);
		cursor: pointer;
	}

	.icon-button.small {
		width: 32px;
		height: 32px;
	}

	.icon-button:disabled {
		opacity: 0.3;
		cursor: default;
	}

	.sets {
		width: 100%;
		margin-top: var(--space-s);
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}

	.sets th {
		padding: 0 4px 4px;
		font-size: var(--text-caption);
		font-weight: 500;
		color: var(--colour-text-muted);
		text-align: center;
	}

	.sets th:first-child {
		text-align: start;
		width: 44px;
	}

	.sets td {
		padding: 3px 4px;
		text-align: center;
	}

	.sets td:last-child {
		width: 36px;
	}

	.set-type {
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: 10px;
		background: var(--colour-press);
		color: var(--colour-text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.warmup .set-type {
		color: var(--colour-accent);
	}

	.cell {
		width: 100%;
		min-width: 0;
		height: 36px;
		padding: 0 6px;
		border: 0;
		border-radius: 10px;
		background: var(--colour-well, var(--colour-press));
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-text);
		font: inherit;
		text-align: center;
	}

	.exercise-foot {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: var(--space-xs);
	}

	.rest {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.rest select {
		border: 0;
		background: none;
		color: var(--colour-text);
		font: inherit;
	}

	.note {
		width: 100%;
		margin-top: var(--space-xs);
		padding: 8px 0;
		border: 0;
		border-top: var(--hairline) solid var(--colour-separator);
		background: none;
		color: var(--colour-text);
		font-size: var(--text-small);
	}

	.matches {
		margin-top: var(--space-s);
	}

	.matches button {
		width: 100%;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}

	.grouped-sub {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		text-transform: capitalize;
	}

	.hint {
		margin: var(--space-xs) 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
</style>
