<script lang="ts">
	/**
	 * Setting a goal, and changing it. `guided` asks one question a screen, as training setup does:
	 * pick a place to start, say it, shrink it to one small step, pick days, a first stop, then the
	 * honest one ("on a bad week, could you still do it?"), which offers an easier pace to anyone
	 * who isn't sure. Changing it later shows the same fields as one page. It's one form either
	 * way, so without JavaScript the questions simply stack.
	 */
	import { onMount, untrack, type Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { pick } from '#lib/copy/pick.js';
	import { GOALS } from '#lib/copy/voice.js';
	import ChoiceCard from '#lib/features/training/ChoiceCard.svelte';
	import ActionDock from '#lib/ui/ActionDock.svelte';
	import type { Back } from '#lib/ui/back.js';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import SaveDock from '#lib/ui/SaveDock.svelte';
	import { formatTimeOfDay, isValidTime } from '#lib/time.js';
	import type { FieldErrors } from '#lib/types.js';
	import {
		centsToInput,
		currencySymbol,
		formatMoneyShort,
		parseMoney
	} from '#lib/features/expenses/money.js';
	import type { GoalField, GoalInput } from './form.js';
	import { MILESTONE_MAX, STEP_MAX, TITLE_MAX, TREAT_MAX, WHY_MAX, type Counts } from './goal.js';
	import { potOf, themeOf } from './helpers.js';
	import Support from './Support.svelte';
	import Daruma from './Daruma.svelte';
	import { IDEAS } from './ideas.js';
	import { DAY_NAMES, daysLine, endOf, timesAWeek, WEEK_ORDER } from './words.js';

	interface Props {
		heading: string;
		back: Back;
		action: string;
		submitLabel: string;
		values: GoalInput;
		/** The day the next stop is for. */
		stopBy: string;
		errors?: FieldErrors<GoalField>;
		message?: string | null;
		guided?: boolean;
		/** What the AI helper came back with, to fill in. */
		draft?: (Partial<GoalInput> & { money?: boolean }) | null;
		/** The year it's for, and the day it starts. */
		year: number;
		startsOn: string;
		/** The AI helper, over the goal question. */
		assist?: Snippet;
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
		errors = {},
		message = null,
		guided = false,
		draft = null,
		year,
		startsOn,
		assist,
		goalId
	}: Props = $props();

	const start = untrack(() => values);
	let idea = $state('');
	let title = $state(start.title);
	let why = $state(start.why);
	let step = $state(start.step);
	let times = $state(String(start.times));
	let counts = $state<Counts>(start.counts);
	let weekdays = $state([...start.weekdays]);
	let remindAt = $state(start.remindAt ?? '');
	let milestone = $state(start.milestone);
	let treat = $state(start.treat);
	const box = (cents: number | null) => (cents ? centsToInput(cents).replace(/\.00$/, '') : '');
	let pot = $state(box(start.potCents));
	let kept = $state(box(start.keptCents));
	let shared = $state(start.shared);
	let sure = $state('');

	const ALL = ['idea', 'goal', 'step', 'money', 'when', 'stop', 'sure'] as const;
	type Step = (typeof ALL)[number];
	const picked = $derived(IDEAS.find((entry) => entry.id === idea));
	/** The money question, only for a goal it suits. */
	const asksMoney = $derived(
		Boolean(picked?.money || idea === 'own' || draft?.money || pot || kept)
	);
	const STEPS = $derived(ALL.filter((name) => name !== 'money' || asksMoney));
	const theme = $derived(themeOf({ title, step }));
	const potCents = $derived(parseMoney(pot));
	const weekly = $derived(
		potOf({ potCents, savings: [], year, startsOn }, startsOn)?.weekly ?? null
	);
	const question = Object.fromEntries(
		ALL.map((name) => [name, pick(GOALS.questions[name])])
	) as Record<Step, string>;
	let at = $state(0);
	let enhanced = $state(false);
	onMount(() => (enhanced = true));
	const stepping = $derived(guided && enhanced);
	const last = $derived(!stepping || at === STEPS.length - 1);
	const shown = (name: Step) =>
		stepping ? STEPS[at] === name : guided || (name !== 'idea' && name !== 'sure');

	/** A place to start fills in what's still blank, or what the last one filled in. */
	let filledFrom = '';
	$effect(() => {
		const id = idea;
		untrack(() => {
			const before = IDEAS.find((entry) => entry.id === filledFrom);
			const next = IDEAS.find((entry) => entry.id === id);
			if (!next || next === before) return;
			filledFrom = id;
			if (!title || title === before?.title) title = next.title;
			if (!step || step === before?.step) step = next.step;
			times = String(next.times);
			counts = next.counts;
		});
	});

	$effect(() => {
		if (!draft) return;
		const filled = draft;
		untrack(() => {
			title = filled.title ?? title;
			step = filled.step ?? step;
			times = String(filled.times ?? times);
			milestone = filled.milestone ?? milestone;
			pot = filled.potCents ? box(filled.potCents) : pot;
			kept = filled.keptCents ? box(filled.keptCents) : kept;
			counts = 'taps';
		});
	});

	// Something's wrong with an answer: back to its question.
	const FIELD_STEP: Record<string, Step> = {
		title: 'goal',
		why: 'goal',
		step: 'step',
		times: 'step',
		remindAt: 'when',
		milestone: 'stop',
		treat: 'stop',
		pot: 'money',
		kept: 'money'
	};
	$effect(() => {
		const wrong = Object.keys(errors)[0];
		if (wrong && untrack(() => stepping)) at = STEPS.indexOf(FIELD_STEP[wrong]);
	});

	// One line, not a reel: a place to start fills this in, and a reel only clears for typing.
	const titleHint = pick(GOALS.titles);
	const saving = save();
	const n = $derived(Number(times));
	const ready = $derived(
		!stepping ||
			(STEPS[at] === 'idea'
				? Boolean(idea)
				: STEPS[at] === 'goal'
					? Boolean(title.trim())
					: STEPS[at] === 'step'
						? Boolean(step.trim())
						: true)
	);
	const room = $derived(
		n === 1
			? 'Once a week. Small is how things stick.'
			: n <= 3
				? 'Leaves room for a bad day or two.'
				: n <= 5
					? 'That’s most weekdays. Fewer is fine, and you can always go over.'
					: 'That leaves no room for a bad day. Could it be fewer? You can always go over.'
	);

	function next() {
		at++;
		window.scrollTo({ top: 0 });
	}

	/** Return on the keyboard moves on a question rather than saving half a goal. */
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || last || !(event.target instanceof HTMLInputElement)) return;
		event.preventDefault();
		if (ready) next();
	}

	function toggleDay(day: number) {
		weekdays = weekdays.includes(day)
			? weekdays.filter((entry) => entry !== day)
			: [...weekdays, day];
	}

	const SURE = [
		{ value: 'yes', label: 'Easy', line: 'I could do it with a cold' },
		{ value: 'think', label: 'I think so', line: 'Most weeks, anyway' },
		{ value: 'no', label: 'Honestly, not sure', line: 'Good to know now, not in March' }
	];
</script>

<PageHeader
	title={heading}
	back={stepping && at > 0 && !saving.busy ? { name: 'Back', onclick: () => at-- } : back}
/>

{#if stepping}
	<div
		class="progress"
		role="progressbar"
		aria-label="Setting your goal"
		aria-valuemin={1}
		aria-valuemax={STEPS.length}
		aria-valuenow={at + 1}
	>
		<span style:transform="scaleX({(at + 1) / STEPS.length})"></span>
	</div>
{/if}

{#if assist && shown('goal')}{@render assist()}{/if}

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

	{#if guided}
		<fieldset class:hidden={!shown('idea')}>
			<legend class="question">{question.idea}</legend>
			<div class="choices">
				{#each IDEAS as entry (entry.id)}
					<ChoiceCard
						name="idea"
						value={entry.id}
						bind:group={idea}
						label={entry.label}
						line={entry.line}
						icon={entry.icon}
					/>
				{/each}
			</div>
		</fieldset>
	{/if}

	<fieldset class:hidden={!shown('goal')}>
		{#if guided}<legend class="question">{question.goal}</legend>{/if}
		<div class="fields">
			<label class="field">
				<span class="field-label">The goal</span>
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
			<label class="field">
				<span class="field-label">Why it matters to you (optional)</span>
				<input
					class="field-input"
					name="why"
					bind:value={why}
					placeholder={GOALS.why}
					maxlength={WHY_MAX}
					autocomplete="off"
				/>
				<span class="field-hint">Only ever shown to you, for the weeks you need it.</span>
				{#if errors.why}<span class="field-error">{errors.why}</span>{/if}
			</label>
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('step')}>
		{#if guided}<legend class="question">{question.step}</legend>{/if}
		<div class="fields">
			<label class="field">
				<span class="field-label">One small step</span>
				<input
					class="field-input"
					name="step"
					bind:value={step}
					placeholder={GOALS.steps[0]}
					maxlength={STEP_MAX}
					autocomplete="off"
					aria-invalid={errors.step ? 'true' : undefined}
				/>
				<span class="field-hint">Small enough to do tired, busy or in the rain.</span>
				{#if errors.step}<span class="field-error">{errors.step}</span>{/if}
			</label>
			{#if picked?.steps}
				<div class="suggestions" role="group" aria-label="Or pick one">
					{#each picked.steps as other (other)}
						<button
							type="button"
							class="suggestion"
							aria-pressed={step === other}
							onclick={() => (step = other)}>{other}</button
						>
					{/each}
				</div>
			{/if}
			{#if theme}<Support {theme} />{/if}
			<fieldset class="field">
				<legend class="field-label">How many times a week?</legend>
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
				<span class="field-hint" aria-live="polite">{room}</span>
				{#if errors.times}<span class="field-error">{errors.times}</span>{/if}
			</fieldset>
			<fieldset class="field">
				<legend class="field-label">What counts?</legend>
				<div class="choice-pills">
					{#each [['taps', 'When I tick it'], ['workouts', 'Workouts too'], ['dinners', 'Dinners I cook too']] as [value, label] (value)}
						<label class="choice-pill"
							><input
								class="hidden-input"
								type="radio"
								name="counts"
								{value}
								bind:group={counts}
							/>{label}</label
						>
					{/each}
				</div>
				{#if counts !== 'taps'}
					<span class="field-hint"
						>{counts === 'workouts'
							? 'A workout from Hevy or your tasks ticks the day off for you.'
							: 'A dinner you cooked, marked as cooked, ticks the day off for you.'}</span
					>
				{/if}
			</fieldset>
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('money')}>
		{#if guided}<legend class="question">{question.money}</legend>{/if}
		<div class="fields">
			<label class="field">
				<span class="field-label">I’m saving up to (optional)</span>
				<span class="money-input">
					<span class="currency" aria-hidden="true">{currencySymbol()}</span>
					<input
						class="field-input"
						name="pot"
						inputmode="decimal"
						bind:value={pot}
						autocomplete="off"
						aria-invalid={errors.pot ? 'true' : undefined}
					/>
				</span>
				<span class="field-hint" aria-live="polite"
					>{weekly ? `About ${formatMoneyShort(weekly)} a week by the end of December. ` : ''}Adds a
					savings pot to Money that you fill in as you go.</span
				>
				{#if errors.pot}<span class="field-error">{errors.pot}</span>{/if}
			</label>
			<label class="field">
				<span class="field-label">Each time I skip it, I keep about (optional)</span>
				<span class="money-input">
					<span class="currency" aria-hidden="true">{currencySymbol()}</span>
					<input
						class="field-input"
						name="kept"
						inputmode="decimal"
						bind:value={kept}
						autocomplete="off"
						aria-invalid={errors.kept ? 'true' : undefined}
					/>
				</span>
				<span class="field-hint"
					>What a usual night out, round or takeaway costs you. Each tick adds it to a tally of
					money kept.</span
				>
				{#if errors.kept}<span class="field-error">{errors.kept}</span>{/if}
			</label>
			<p class="field-hint just-you">
				Only you ever see these, even if you share the goal with home.
			</p>
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('when')}>
		{#if guided}<legend class="question">{question.when}</legend>{/if}
		<div class="fields">
			<fieldset class="field">
				<legend class="field-label">Usual days (optional)</legend>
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
				<span class="field-hint"
					>{weekdays.length
						? 'It comes to the front of Today on these. Any other day still counts.'
						: 'Leave them blank and any day will do.'}</span
				>
			</fieldset>
			<label class="field">
				<span class="field-label">Remind me at (optional)</span>
				<input
					class="field-input remind-at"
					type="time"
					name="remindAt"
					bind:value={remindAt}
					aria-invalid={errors.remindAt ? 'true' : undefined}
				/>
				<span class="field-hint"
					>{weekdays.length
						? 'On your usual days, unless it’s done.'
						: 'Only when the week’s running out of days.'} Needs notifications on, in Preferences.</span
				>
				{#if errors.remindAt}<span class="field-error">{errors.remindAt}</span>{/if}
			</label>
		</div>
	</fieldset>

	<fieldset class:hidden={!shown('stop')}>
		{#if guided}<legend class="question">{question.stop}</legend>{/if}
		<div class="fields">
			<label class="field">
				<span class="field-label">By {endOf(stopBy)}, I’d like to (optional)</span>
				<input
					class="field-input"
					name="milestone"
					bind:value={milestone}
					placeholder={GOALS.stops[0]}
					maxlength={MILESTONE_MAX}
					autocomplete="off"
					aria-invalid={errors.milestone ? 'true' : undefined}
				/>
				<span class="field-hint"
					>Just the next few months. Once you’re there, we’ll ask where to next.</span
				>
				{#if errors.milestone}<span class="field-error">{errors.milestone}</span>{/if}
			</label>
			<label class="field">
				<span class="field-label">And to celebrate, I’ll (optional)</span>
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
	</fieldset>

	{#if guided}
		<fieldset class:hidden={!shown('sure')}>
			<legend class="question">{question.sure}</legend>
			<div class="doll"><Daruma eyes={0} size={104} tippable /></div>
			<p class="lead">
				<strong>{step || 'Your step'}</strong>, {timesAWeek(n)}{weekdays.length
					? `, usually ${daysLine(weekdays)}`
					: ''}{isValidTime(remindAt) ? `, with a nudge at ${formatTimeOfDay(remindAt)}` : ''}.
			</p>
			<div class="choices">
				{#each SURE as option (option.value)}
					<ChoiceCard
						name="sure"
						value={option.value}
						bind:group={sure}
						label={option.label}
						line={option.line}
					/>
				{/each}
			</div>
			<div aria-live="polite">
				{#if sure === 'no'}
					<div class="easier">
						{#if n > 1}
							<p>Then make it easier now. You can step it up any month you like.</p>
							<button
								type="button"
								class="button-secondary"
								onclick={() => {
									times = String(n - 1);
									sure = '';
								}}>Make it {timesAWeek(n - 1)}</button
							>
						{:else}
							<p>Then shrink the step. Half as long, or just the first bit of it.</p>
							<button
								type="button"
								class="button-secondary"
								onclick={() => {
									at = STEPS.indexOf('step');
									sure = '';
								}}>Make the step smaller</button
							>
						{/if}
					</div>
				{/if}
			</div>
		</fieldset>
	{/if}

	<label class="toggle-row switch-row" class:hidden={!(guided ? shown('sure') : true)}>
		<span>
			Share with home
			<span class="sub"
				>Off, it’s just you. On, everyone at home sees the goal, the step and your week, but never
				money.</span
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

	{#if message}<p class="field-error" role="alert">{message}</p>{/if}
</form>

{#if last}
	<SaveDock label={submitLabel} saving={saving.busy} form="goal-form" />
{:else}
	<ActionDock>
		<button type="button" class="button-primary act next" disabled={!ready} onclick={next}
			>Next</button
		>
	</ActionDock>
{/if}

<style>
	.progress {
		height: 4px;
		margin: calc(-1 * var(--space-s)) 0 var(--space-xl);
		border-radius: 2px;
		background: var(--colour-fill);
		overflow: hidden;
	}

	.progress span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--colour-accent);
		transform-origin: left;
		transition: transform var(--duration-settle) var(--ease-out);
	}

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

	.hidden {
		display: none;
	}

	.question {
		margin-bottom: var(--space-l);
		padding: 0;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		line-height: 1.1;
	}

	.lead {
		margin: 0 0 var(--space-l);
		color: var(--colour-text-muted);
	}

	.lead strong {
		color: var(--colour-text);
		font-weight: var(--weight-strong);
	}

	.doll {
		display: grid;
		place-items: center;
		margin: calc(-1 * var(--space-s)) 0 var(--space-m);
	}

	.choices {
		display: flex;
		flex-direction: column;
		gap: 10px;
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

	.just-you {
		margin: 0;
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

	.easier {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-s);
		margin-top: var(--space-m);
	}

	.easier p {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.toggle-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		font-weight: var(--weight-medium);
	}

	.toggle-row.hidden {
		display: none;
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
