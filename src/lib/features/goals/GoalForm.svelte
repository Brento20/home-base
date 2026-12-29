<script lang="ts">
	/**
	 * Setting a goal, and changing it. `guided` is two screens: say the goal (or tap one), then one
	 * small step and how often. That's a whole goal. Reminders, savings, a first stop and the why
	 * wait behind chips, as on a new plan, and what counts and sharing are only on the change page,
	 * where every goal starts out private. It's one form either way, so without JavaScript the two
	 * screens simply stack.
	 */
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { pick } from '#lib/copy/pick.js';
	import { GOALS } from '#lib/copy/voice.js';
	import {
		centsToInput,
		currencySymbol,
		formatMoneyShort,
		parseMoney
	} from '#lib/features/expenses/money.js';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import type { Back } from '#lib/ui/back.js';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import SaveDock from '#lib/ui/SaveDock.svelte';
	import type { FieldErrors } from '#lib/types.js';
	import Daruma from './Daruma.svelte';
	import type { GoalField, GoalInput } from './form.js';
	import {
		MILESTONE_MAX,
		PART_MAX,
		PARTS_MAX,
		STEP_MAX,
		TITLE_MAX,
		TREAT_MAX,
		WHY_MAX,
		type Counts,
		type Part
	} from './goal.js';
	import { potOf, themeOf } from './helpers.js';
	import { suggestedParts } from './parts.js';
	import { countsFor, hintsFor, suits } from './hints.js';
	import { IDEAS, type Idea } from './ideas.js';
	import Support from './Support.svelte';
	import { DAY_NAMES, endOf, WEEK_ORDER } from './words.js';

	interface Props {
		heading: string;
		back: Back;
		action: string;
		submitLabel: string;
		values: GoalInput;
		/** The day the next stop is for. */
		stopBy: string;
		/** The year it's for, and the day it starts. */
		year: number;
		startsOn: string;
		errors?: FieldErrors<GoalField>;
		message?: string | null;
		guided?: boolean;
		/** What the AI helper came back with, to fill in. */
		draft?: Partial<GoalInput> | null;
		/** An extra to have open from the start, and in view. */
		opens?: 'parts' | 'money' | null;
		/** The AI helper, over the step, given the goal as typed. */
		assist?: Snippet<[string]>;
		/** The goal being changed. */
		goalId?: string;
	}

	let {
		heading,
		back,
		action,
		submitLabel,
		values,
		stopBy,
		year,
		startsOn,
		errors = {},
		message = null,
		guided = false,
		draft = null,
		opens = null,
		assist,
		goalId
	}: Props = $props();

	const start = untrack(() => values);
	const box = (cents: number | null) => (cents ? centsToInput(cents).replace(/\.00$/, '') : '');
	let title = $state(start.title);
	let why = $state(start.why);
	let step = $state(start.step);
	let times = $state(String(start.times));
	let counts = $state<Counts>(start.counts);
	let weekdays = $state([...start.weekdays]);
	let remindAt = $state(start.remindAt ?? '');
	let milestone = $state(start.milestone);
	let treat = $state(start.treat);
	let pot = $state(box(start.potCents));
	let kept = $state(box(start.keptCents));
	let shared = $state(start.shared);

	let parts = $state<Part[]>(start.parts.map((part) => ({ ...part })));
	/** The goal these were suggested for, until they change one. */
	let partsFor = $state<string | null>(null);
	/** The AI's, when it was asked: it only offers them, and "Break it down" brings them in. */
	const suggestions = $derived(draft?.parts?.length ? draft.parts : suggestedParts(title));

	/** Opens the parts with some to start from. A blank step, or one we suggested, follows. */
	function breakDown() {
		if (parts.length) return;
		const ours = [picked?.step, draft?.step, ...hintsFor(title).steps];
		parts = suggestions.map((part) => ({ ...part }));
		partsFor = title;
		if (parts[0]?.step && (!step || ours.includes(step))) step = parts[0].step;
	}

	/** Reworded, it's theirs, so our step for it goes. */
	function reword(part: Part) {
		part.step = '';
		partsFor = null;
	}

	function removePart(index: number) {
		parts.splice(index, 1);
		partsFor = null;
		if (!parts.length) open.parts = false;
	}

	/** The extras that are open: the ones with something in them, to begin with. */
	let open = $state({
		reminder: Boolean(start.weekdays.length || start.remindAt),
		parts: start.parts.length > 0,
		money: Boolean(start.potCents || start.keptCents),
		stop: Boolean(start.milestone || start.treat),
		why: Boolean(start.why)
	});
	const EXTRAS = [
		['parts', 'Break it down'],
		['reminder', 'Reminder'],
		['money', 'Savings'],
		['stop', 'First stop'],
		['why', 'Why']
	] as const;

	let picked = $state.raw<Idea | null>(null);
	/** Steps and examples that suit the goal as typed. */
	const hints = $derived(hintsFor(title));
	const countable = $derived(countsFor(title, start.counts));
	const COUNT_LABELS: Record<Counts, string> = {
		taps: 'When I tick it',
		workouts: 'Workouts too',
		dinners: 'Dinners I cook too'
	};
	const theme = $derived(themeOf({ title, step }));
	const weekly = $derived(
		potOf({ potCents: parseMoney(pot), savings: [], year, startsOn }, startsOn)?.weekly ?? null
	);
	const suggested = $derived(
		(picked ? (picked.steps ?? []) : hints.steps).filter((other) => other !== step)
	);
	const n = $derived(Number(times));

	let onStep = $state(false);
	let enhanced = $state(false);
	onMount(() => {
		enhanced = true;
		if (!opens) return;
		open[opens] = true;
		if (opens === 'parts') breakDown();
		void tick().then(() =>
			document.querySelector(`.goal-form .extra.${opens}`)?.scrollIntoView({ block: 'center' })
		);
	});
	const stepping = $derived(guided && enhanced);
	const showGoal = $derived(!stepping || !onStep);
	const showStep = $derived(!stepping || onStep);

	/** A place to start fills in what's blank or doesn't suit it, and what the last one filled in. */
	function startFrom(idea: Idea) {
		if (!title || title === picked?.title || !suits(idea, title)) title = idea.title;
		if (!step || step === picked?.step) step = idea.step;
		times = String(idea.times);
		counts = idea.counts;
		if (picked?.money === 'pot' && !pot) open.money = false;
		if (idea.money === 'pot') open.money = true;
		picked = idea;
	}

	$effect(() => {
		if (!draft) return;
		const filled = draft;
		untrack(() => {
			title = filled.title ?? title;
			step = filled.step ?? step;
			times = String(filled.times ?? times);
			pot = filled.potCents ? box(filled.potCents) : pot;
			kept = filled.keptCents ? box(filled.keptCents) : kept;
			if (pot || kept) open.money = true;
			counts = 'taps';
		});
	});

	// Something's wrong with an answer: back to where it was asked.
	const EXTRA_OF: Partial<Record<GoalField, keyof typeof open>> = {
		remindAt: 'reminder',
		pot: 'money',
		kept: 'money',
		milestone: 'stop',
		treat: 'stop',
		why: 'why'
	};
	$effect(() => {
		const wrong = Object.keys(errors) as GoalField[];
		if (!wrong.length) return;
		untrack(() => {
			onStep = !wrong.includes('title');
			for (const field of wrong) {
				const extra = EXTRA_OF[field];
				if (extra) open[extra] = true;
			}
		});
	});

	// One line, not a reel: a place to start fills this in, and a reel only clears for typing.
	const titleHint = pick(GOALS.titles);
	const saving = save();

	function next() {
		// Parts suggested for the last thing they typed.
		if (partsFor && partsFor !== title) {
			if (step === parts[0]?.step) step = '';
			parts = [];
			partsFor = null;
			open.parts = false;
		}
		// They tapped one, then typed a goal of their own over it: none of it carries over.
		if (picked && !suits(picked, title)) {
			if (step === picked.step) step = '';
			times = String(start.times);
			counts = start.counts;
			if (picked.money === 'pot' && !pot) open.money = false;
			picked = null;
		}
		onStep = true;
		window.scrollTo({ top: 0 });
	}

	/** Return on the keyboard moves on rather than saving half a goal. */
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || !stepping || onStep) return;
		if (!(event.target instanceof HTMLInputElement)) return;
		event.preventDefault();
		if (title.trim()) next();
	}

	function toggleDay(day: number) {
		weekdays = weekdays.includes(day)
			? weekdays.filter((entry) => entry !== day)
			: [...weekdays, day];
	}
</script>

{#if stepping && onStep}
	<PageHeader back={saving.busy ? back : { name: 'Back', onclick: () => (onStep = false) }} />
	<div class="set-out">
		<Daruma eyes={0} size={96} tippable arrives />
		<h1 class="page-title">{title}</h1>
	</div>
	{#if assist && title !== picked?.title}{@render assist(title)}{/if}
{:else}
	<PageHeader title={heading} {back} />
{/if}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
	method="POST"
	{action}
	id="goal-form"
	class="goal-form"
	novalidate
	use:enhance={saving.enhance}
	{onkeydown}
>
	{#if goalId}<input type="hidden" name="goalId" value={goalId} />{/if}

	<div class="fields" class:hidden={!showGoal}>
		<label class="field">
			<span class="field-label" class:visually-hidden={stepping}>The goal</span>
			<input
				id="goal-title"
				class="field-input"
				name="title"
				bind:value={title}
				placeholder={titleHint}
				maxlength={TITLE_MAX}
				autocomplete="off"
				aria-invalid={errors.title ? 'true' : undefined}
			/>
			{#if errors.title}<span class="field-error">{errors.title}</span>{/if}
		</label>
		{#if stepping}
			<div class="suggestions" role="group" aria-label="Or start from one of these">
				{#each IDEAS as idea (idea.id)}
					<button
						type="button"
						class="suggestion"
						aria-pressed={picked === idea}
						onclick={() => startFrom(idea)}>{idea.label}</button
					>
				{/each}
			</div>
		{/if}
	</div>

	<div class="fields" class:hidden={!showStep}>
		<label class="field">
			<span class="field-label">One small step</span>
			<input
				class="field-input"
				name="step"
				bind:value={step}
				placeholder={hints.step}
				maxlength={STEP_MAX}
				autocomplete="off"
				aria-invalid={errors.step ? 'true' : undefined}
			/>
			{#if errors.step}<span class="field-error">{errors.step}</span>{/if}
		</label>
		{#if guided && suggested.length && !open.parts}
			<div class="suggestions" role="group" aria-label="Or pick one">
				{#each suggested as other (other)}
					<button type="button" class="suggestion" onclick={() => (step = other)}>{other}</button>
				{/each}
			</div>
		{/if}
		<fieldset class="field">
			<legend class="field-label">Times a week, even a bad week</legend>
			<div class="days">
				{#each [1, 2, 3, 4, 5, 6, 7] as value (value)}
					<label class="day" class:on={n === value}>
						<input
							class="visually-hidden"
							type="radio"
							name="times"
							value={String(value)}
							bind:group={times}
						/>
						<span>{value}</span>
					</label>
				{/each}
			</div>
			<span class="field-hint" aria-live="polite"
				>{n > 5 ? 'That leaves no room for a bad day. You can always go over.' : ''}</span
			>
			{#if errors.times}<span class="field-error">{errors.times}</span>{/if}
		</fieldset>

		{#if guided}
			<input type="hidden" name="counts" value={counts} />
		{:else if countable.length === 1}
			<input type="hidden" name="counts" value="taps" />
		{:else}
			<fieldset class="field">
				<legend class="field-label">What counts?</legend>
				<div class="choice-pills">
					{#each countable as value (value)}
						<label class="choice-pill"
							><input
								class="hidden-input"
								type="radio"
								name="counts"
								{value}
								bind:group={counts}
							/>{COUNT_LABELS[value]}</label
						>
					{/each}
				</div>
			</fieldset>
		{/if}

		<fieldset class="field extra parts">
			<legend class="field-label">One part at a time</legend>
			<div class="part-list">
				{#each parts as part, index (part)}
					<div class="part">
						<input
							class="field-input"
							name="part"
							aria-label="Part {index + 1}"
							bind:value={part.title}
							oninput={() => reword(part)}
							maxlength={PART_MAX}
							autocomplete="off"
						/>
						<input type="hidden" name="partStep" value={part.step} />
						<input type="hidden" name="partDone" value={part.doneOn ?? ''} />
						<button
							type="button"
							class="remove"
							aria-label="Remove {part.title || `part ${index + 1}`}"
							onclick={() => removePart(index)}><Icon name="close" size={16} /></button
						>
					</div>
				{/each}
			</div>
			{#if parts.length < PARTS_MAX}
				<button
					type="button"
					class="button-quiet"
					onclick={() => {
						parts.push({ title: '', step: '', doneOn: null });
						partsFor = null;
					}}>Add a part</button
				>
			{/if}
		</fieldset>

		<div class="fields extra reminder">
			<fieldset class="field">
				<legend class="field-label">Usual days</legend>
				<div class="days">
					{#each WEEK_ORDER as day (day)}
						<label class="day" class:on={weekdays.includes(day)}>
							<input
								class="visually-hidden"
								type="checkbox"
								name="weekdays"
								value={day}
								checked={weekdays.includes(day)}
								onchange={() => toggleDay(day)}
							/>
							<span>{DAY_NAMES[day].slice(0, 2)}</span>
						</label>
					{/each}
				</div>
			</fieldset>
			<label class="field">
				<span class="field-label">Remind me at</span>
				<input
					class="field-input remind-at"
					type="time"
					name="remindAt"
					bind:value={remindAt}
					aria-invalid={errors.remindAt ? 'true' : undefined}
				/>
				<span class="field-hint">Needs notifications on, in Preferences.</span>
				{#if errors.remindAt}<span class="field-error">{errors.remindAt}</span>{/if}
			</label>
		</div>

		<div class="fields extra money">
			<label class="field" class:hidden={stepping && picked?.money === 'kept' && !pot}>
				<span class="field-label">I’m saving up to</span>
				<span class="money-input">
					<span class="currency" aria-hidden="true">{currencySymbol()}</span>
					<input
						class="field-input"
						name="pot"
						inputmode="decimal"
						bind:value={pot}
						placeholder="0"
						autocomplete="off"
						aria-invalid={errors.pot ? 'true' : undefined}
					/>
				</span>
				<span class="field-hint" aria-live="polite"
					>{weekly
						? `About ${formatMoneyShort(weekly)} a week by the end of December.`
						: 'A pot in Money to fill as you go. Only you see it.'}</span
				>
				{#if errors.pot}<span class="field-error">{errors.pot}</span>{/if}
			</label>
			<label class="field" class:hidden={stepping && picked?.money === 'pot' && !kept}>
				<span class="field-label">Each time saves me about</span>
				<span class="money-input">
					<span class="currency" aria-hidden="true">{currencySymbol()}</span>
					<input
						class="field-input"
						name="kept"
						inputmode="decimal"
						bind:value={kept}
						placeholder="0"
						autocomplete="off"
						aria-invalid={errors.kept ? 'true' : undefined}
					/>
				</span>
				<span class="field-hint">What a usual night out costs, say. Only you see the tally.</span>
				{#if errors.kept}<span class="field-error">{errors.kept}</span>{/if}
			</label>
		</div>

		<div class="fields extra stop">
			<label class="field">
				<span class="field-label">By {endOf(stopBy)}, I’d like to</span>
				<input
					class="field-input"
					name="milestone"
					bind:value={milestone}
					placeholder={hints.stop}
					maxlength={MILESTONE_MAX}
					autocomplete="off"
					aria-invalid={errors.milestone ? 'true' : undefined}
				/>
				{#if errors.milestone}<span class="field-error">{errors.milestone}</span>{/if}
			</label>
			<label class="field">
				<span class="field-label">And to celebrate, I’ll</span>
				<input
					class="field-input"
					name="treat"
					bind:value={treat}
					placeholder={GOALS.treat}
					maxlength={TREAT_MAX}
					autocomplete="off"
					aria-invalid={errors.treat ? 'true' : undefined}
				/>
				{#if errors.treat}<span class="field-error">{errors.treat}</span>{/if}
			</label>
		</div>

		<label class="field extra why">
			<span class="field-label">Why it matters to you</span>
			<input
				class="field-input"
				name="why"
				bind:value={why}
				placeholder={GOALS.why}
				maxlength={WHY_MAX}
				autocomplete="off"
				aria-invalid={errors.why ? 'true' : undefined}
			/>
			{#if errors.why}<span class="field-error">{errors.why}</span>{/if}
		</label>

		<div class="extras" class:hidden={Object.values(open).every(Boolean)}>
			{#each EXTRAS.filter(([name]) => name !== 'parts' || open.parts || suggestions.length) as [name, label] (name)}
				<input
					class="extra-toggle visually-hidden"
					type="checkbox"
					id="goal-add-{name}"
					bind:checked={open[name]}
					onchange={() => name === 'parts' && breakDown()}
				/>
				<label class="extra-chip" for="goal-add-{name}"
					><Icon name="plus" size={16} /> {label}</label
				>
			{/each}
		</div>

		{#if stepping && theme === 'drinking'}<Support {theme} brief />{/if}

		{#if !guided}
			<label class="toggle-row switch-row">
				<span>
					Share with home
					<span class="sub"
						>Off, it’s just you. On, everyone at home sees the goal, the step and your week, but
						never money.</span
					>
				</span>
				<input
					class="hidden-input"
					type="checkbox"
					role="switch"
					name="shared"
					value="on"
					bind:checked={shared}
				/><span class="switch" aria-hidden="true"></span>
			</label>
		{/if}
	</div>

	{#if message}<p class="field-error" role="alert">{message}</p>{/if}
</form>

{#if stepping && !onStep}
	<ActionDock>
		<button type="button" class="button-primary act next" disabled={!title.trim()} onclick={next}
			>Next</button
		>
	</ActionDock>
{:else}
	<SaveDock label={submitLabel} saving={saving.busy} form="goal-form" />
{/if}

<style>
	.goal-form,
	.fields {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.fields.hidden,
	.field.hidden,
	.extras.hidden {
		display: none;
	}

	.set-out {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-m);
		margin-bottom: var(--space-l);
		text-align: center;
	}

	.set-out h1 {
		margin: 0;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	.goal-form:has(#goal-add-parts:not(:checked)) .parts,
	.goal-form:has(#goal-add-reminder:not(:checked)) .reminder,
	.goal-form:has(#goal-add-money:not(:checked)) .money,
	.goal-form:has(#goal-add-stop:not(:checked)) .stop,
	.goal-form:has(#goal-add-why:not(:checked)) .why {
		display: none;
	}

	.part-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-s);
	}

	.part {
		display: flex;
		align-items: center;
	}

	.part .field-input {
		flex: 1;
		min-width: 0;
	}

	.remove {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--colour-text-muted);
	}

	.suggestions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-s);
	}

	.suggestion {
		min-height: var(--tap-target);
		padding: 8px 16px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-text);
		font: inherit;
		font-size: var(--text-small);
		text-align: left;
	}

	.suggestion[aria-pressed='true'] {
		background: var(--colour-accent-soft);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		color: var(--colour-accent);
	}

	.days {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 6px;
	}

	.day {
		position: relative;
		display: grid;
		place-items: center;
		min-height: var(--tap-target);
		border-radius: 50%;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		user-select: none;
	}

	.day span {
		display: grid;
		place-items: center;
		width: 100%;
		max-width: 48px;
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-text-muted);
	}

	.day.on span {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		box-shadow: none;
	}

	.day:has(input:focus-visible) span {
		outline: 2px solid var(--colour-accent);
		outline-offset: 2px;
	}

	.remind-at {
		max-width: 220px;
	}

	.toggle-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		font-weight: var(--weight-medium);
	}

	.sub {
		display: block;
		font-size: var(--text-caption);
		font-weight: normal;
		color: var(--colour-text-muted);
	}

	.next {
		flex: 1;
	}
</style>
