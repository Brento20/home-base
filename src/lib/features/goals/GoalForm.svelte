<script lang="ts">
	/**
	 * Setting a goal, and changing it. `guided` is two screens: say the goal (or tap one, which moves on by itself), then one
	 * small step and how often. The rest is added from the goal's page while it's got ready
	 * (GetReady), each on a page of its own (`opens`), or all together on the change page, where
	 * every goal starts out private. It's one form either way, so without JavaScript the two
	 * screens simply stack.
	 */
	import { flushSync, onDestroy, onMount, untrack, type Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { pushState } from '$app/navigation';
	import { page } from '$app/state';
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
	import { keepUnfinished, takeUnfinished } from '#lib/ui/unfinished.js';
	import type { FieldErrors } from '#lib/types.js';
	import Daruma from './Daruma.svelte';
	import type { GoalField, GoalInput } from './form.js';
	import {
		MILESTONE_MAX,
		PART_MAX,
		PARTS_MAX,
		STEP_MAX,
		STEPS_MAX,
		TITLE_MAX,
		TREAT_MAX,
		WHY_MAX,
		type Counts,
		type Part,
		type Per
	} from './goal.js';
	import { potOf, themeOf } from './helpers.js';
	import { paceIn, TIMES_MAX } from './pace.js';
	import { suggestedParts } from './parts.js';
	import { countsFor, hintsFor, suits } from './hints.js';
	import { IDEAS, type Idea } from './ideas.js';
	import Support from './Support.svelte';
	import { DAY_NAMES, endOf, WEEK_ORDER } from './words.js';

	type Extra = 'reminder' | 'parts' | 'money' | 'stop' | 'why';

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
		/** Only this extra, on a page of its own: one thing at a time, from the goal's page. */
		opens?: Extra | null;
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
	/** Other steps that would do as well. */
	let more = $state([...(start.moreSteps ?? [])]);
	let times = $state(String(start.times));
	let per = $state<Per>(start.per ?? 'week');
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
	/** The AI's, when it was asked on the way in: it only offers them, and "Break it down" brings them in. */
	const offered = untrack(() =>
		opens === 'parts' ? takeUnfinished<Part[]>(`parts:${start.title}`) : null
	);
	const suggestions = $derived(offered ?? suggestedParts(title));

	/** Opens the parts with some to start from. A blank step, or one we suggested, follows. */
	function breakDown() {
		if (parts.length) return;
		const ours = [picked?.step, draft?.step, ...hintsFor(title).steps];
		parts = suggestions.map((part) => ({ ...part }));
		partsFor = title;
		if (parts[0]?.step && (!step || ours.includes(step))) step = parts[0].step;
	}

	let stepBoxes = $state<HTMLElement>();
	/** Another step: one that's been tapped, or an empty box to type in. The first blank box takes it. */
	function addStep(text = '') {
		if (text && !step.trim()) {
			step = text;
			return;
		}
		const blank = more.findIndex((other) => !other.trim());
		if (blank >= 0) more[blank] = text;
		else if (more.length < STEPS_MAX - 1) more.push(text);
		if (text) return;
		flushSync();
		[...(stepBoxes?.querySelectorAll<HTMLElement>('.field-input') ?? [])]
			.at(blank >= 0 ? blank + 1 : -1)
			?.focus();
	}

	/** The next one moves up when it's the first that goes. */
	function removeStep(index: number) {
		if (index) more.splice(index - 1, 1);
		else step = more.shift() ?? '';
	}

	/** Reworded, it's theirs, so our step for it goes. */
	function reword(part: Part) {
		part.step = '';
		part.more = [];
		partsFor = null;
	}

	function removePart(index: number) {
		parts.splice(index, 1);
		partsFor = null;
		if (!parts.length && !opens) open.parts = false;
	}

	const is = (extra: Extra) => untrack(() => opens) === extra;
	const off = (extra: Extra) => Boolean(opens && opens !== extra);
	/** The extras that are open: the ones with something in them, to begin with. */
	let open = $state({
		reminder: is('reminder') || Boolean(start.weekdays.length || start.remindAt),
		parts: is('parts') || start.parts.length > 0,
		money: is('money') || Boolean(start.potCents || start.keptCents),
		stop: is('stop') || Boolean(start.milestone || start.treat),
		why: is('why') || Boolean(start.why)
	});
	const EXTRAS = [
		['reminder', 'Days and reminder'],
		['parts', 'Break it down'],
		['money', 'Savings'],
		['stop', 'First milestone'],
		['why', 'Why it matters']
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
		(picked?.steps ?? hints.steps).filter((other) => other !== step && !more.includes(other))
	);
	const n = $derived(Number(times));
	const PER_LABELS = $derived([
		['week', 'A week'],
		['month', 'A month'],
		['year', `In ${year}`]
	] as const);

	/** The goal its own words last answered how often for, and the step that came with it. */
	let paced = $state<{ title: string; step: string } | null>(null);
	/** "Read 24 books" says how often already, so that's filled in. Typed over, it goes again. */
	function setPace() {
		if (paced?.title === title) return;
		const found = paceIn(title);
		if (step === paced?.step) step = '';
		if (found) {
			({ per } = found);
			times = String(found.times);
			// What leads up to a book isn't what's being counted.
			if (per !== 'week' && step === picked?.step) step = '';
			if (!step.trim()) step = found.step;
		} else if (paced) {
			({ per } = start);
			times = String(start.times);
		}
		paced = found && { title, step: found.step };
	}

	/** The second screen is a step in the phone's history, so its own back goes to the first. */
	const onStep = $derived(Boolean(page.state.goalStep));
	let heading2 = $state<HTMLElement>();
	// A new screen, so that's where the keyboard and a screen reader should be.
	$effect(() => {
		if (onStep) heading2?.focus({ preventScroll: true });
	});
	let enhanced = $state(false);
	onMount(() => {
		enhanced = true;
		if (opens === 'parts') breakDown();
	});
	const stepping = $derived(guided && enhanced);
	const showGoal = $derived(!stepping || !onStep);
	const showStep = $derived(!stepping || onStep);

	let box1 = $state<HTMLInputElement>();
	let ideas = $state(false);
	/** Something to go on, and not just the start of one ("Learn "). */
	const said = $derived(
		Boolean(title.trim()) && !IDEAS.some((idea) => idea.begins?.trim() === title.trim())
	);

	/** A tap is an answer: it fills in the goal and moves on, or waits in the box to be finished. */
	function startFrom(idea: Idea) {
		ideas = false;
		if (picked !== idea) {
			// What suits learning depends on what: that's offered once they've said.
			step = idea.begins && !idea.steps ? '' : idea.step;
			more = [];
			times = String(idea.times);
			per = 'week';
			paced = null;
			counts = idea.counts;
			if (picked?.money === 'pot' && !pot) open.money = false;
			if (idea.money === 'pot') open.money = true;
			picked = idea;
		}
		if (!idea.begins) {
			title = idea.title;
			next();
			return;
		}
		if (!title.startsWith(idea.begins)) title = idea.begins;
		// Now, while it's still their tap, or an iPhone won't bring up the keyboard.
		flushSync();
		box1?.focus();
		box1?.setSelectionRange(title.length, title.length);
	}

	$effect(() => {
		if (!draft) return;
		const filled = draft;
		untrack(() => {
			title = filled.title ?? title;
			step = filled.step ?? step;
			times = String(filled.times ?? times);
			per = filled.per ?? per;
			// Their own number, whatever the AI made of it.
			const said = paceIn(title);
			if (said) ({ per, times } = { per: said.per, times: String(said.times) });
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
		const bad = Object.keys(errors) as GoalField[];
		if (!bad.length) return;
		untrack(() => {
			if (onStep && bad.includes('title')) history.back();
			for (const field of bad) {
				const extra = EXTRA_OF[field];
				if (extra) open[extra] = true;
			}
		});
	});

	const saving = save({
		answered: (result) => {
			if (result.type !== 'redirect' && result.type !== 'success') return;
			done = true;
			if (guided && draft?.parts?.length) keepUnfinished(`parts:${title.trim()}`, draft.parts);
		}
	});

	// Leaving halfway keeps what's there for when they're back.
	let done = false;
	const KEPT = 'goal';
	const answers = () => ({
		title,
		why,
		step,
		more,
		times,
		per,
		paced,
		counts,
		weekdays,
		remindAt,
		milestone,
		treat,
		pot,
		kept,
		parts,
		partsFor,
		open,
		picked
	});
	const left = untrack(() => (guided ? takeUnfinished<ReturnType<typeof answers>>(KEPT) : null));
	function restore(left: ReturnType<typeof answers>) {
		({ title, why, step, more, times, counts, weekdays, remindAt, milestone, treat } = left);
		({ pot, kept, parts, partsFor, open, picked, per, paced } = left);
	}
	if (left) restore(left);
	onDestroy(() => {
		if (guided && !done && title.trim())
			keepUnfinished(KEPT, { ...$state.snapshot(answers()), picked });
	});

	/** An answer that's been changed isn't wrong any more, until it's sent again. */
	let fixed = $state<GoalField[]>([]);
	$effect(() => {
		void errors;
		fixed = [];
	});
	// The step can also be filled by a tap, a part or the AI.
	const wrong = (field: GoalField) =>
		fixed.includes(field) || (field === 'step' && step.trim()) ? undefined : errors[field];
	function oninput(event: Event) {
		const { name } = event.target as HTMLInputElement;
		if (name in errors) fixed.push(name as GoalField);
	}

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
			more = [];
			times = String(start.times);
			({ per } = start);
			paced = null;
			counts = start.counts;
			if (picked.money === 'pot' && !pot) open.money = false;
			picked = null;
		}
		setPace();
		pushState('', { goalStep: true });
		window.scrollTo({ top: 0 });
	}

	/** Return on the keyboard moves on rather than saving half a goal. */
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || !stepping || onStep) return;
		if (!(event.target instanceof HTMLInputElement)) return;
		event.preventDefault();
		if (said) next();
	}

	function toggleDay(day: number) {
		weekdays = weekdays.includes(day)
			? weekdays.filter((entry) => entry !== day)
			: [...weekdays, day];
	}
</script>

{#if guided}
	<PageHeader
		back={stepping && onStep && !saving.busy
			? { name: 'Back', onclick: () => history.back() }
			: back}
	/>
	<!-- The same doll on both screens: it rolls in once, and nods when there's a goal to go on with. -->
	<div class="set-out" class:asking={!onStep}>
		<Daruma eyes={0} size={onStep ? 96 : 128} tippable arrives rocks={said ? 1 : 0} />
		<h1 class="page-title" tabindex="-1" bind:this={heading2}>{onStep ? title : heading}</h1>
	</div>
	{#if stepping && onStep && assist && title !== picked?.title}{@render assist(title)}{/if}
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
	{oninput}
>
	{#if goalId}<input type="hidden" name="goalId" value={goalId} />{/if}

	<div class="fields" class:hidden={!showGoal || opens}>
		<label class="field" class:asked={guided}>
			<span class="field-label">{guided ? 'I want to' : 'The goal'}</span>
			<input
				id="goal-title"
				class:long={title.length > 22}
				bind:this={box1}
				enterkeyhint={guided ? 'next' : undefined}
				class="field-input"
				name="title"
				bind:value={title}
				maxlength={TITLE_MAX}
				autocomplete="off"
				aria-invalid={wrong('title') ? 'true' : undefined}
			/>
			{#if stepping}<span class="field-hint">Rough is fine. You can change it any time.</span>{/if}
			{#if wrong('title')}<span class="field-error">{wrong('title')}</span>{/if}
		</label>
		{#if stepping}
			<!-- Out of the way unless they're wanted: the page is about their own words first. -->
			<div class="ideas">
				<button
					type="button"
					class="button-quiet"
					aria-expanded={ideas}
					aria-controls="goal-ideas"
					onclick={() => (ideas = !ideas)}
					><Icon name="lightbulb" size={18} /> {ideas ? 'Hide the ideas' : 'Need an idea?'}</button
				>
				<div id="goal-ideas" class="suggestions" class:hidden={!ideas}>
					{#each IDEAS as idea (idea.id)}
						<button type="button" class="suggestion" onclick={() => startFrom(idea)}
							>{idea.begins ? `${idea.begins.trim()}…` : idea.title}</button
						>
					{/each}
				</div>
			</div>
		{/if}
	</div>

	<div class="fields" class:only={opens} class:hidden={!showStep}>
		<div class="field" bind:this={stepBoxes}>
			<label class="field-label" for="goal-step"
				>{per !== 'week'
					? 'What counts as one?'
					: more.length
						? 'Small steps'
						: 'One small step'}</label
			>
			<div class="part-list">
				<div class="part">
					<input
						id="goal-step"
						class="field-input"
						name="step"
						bind:value={step}
						placeholder={guided ? undefined : hints.step}
						maxlength={STEP_MAX}
						autocomplete="off"
						aria-invalid={wrong('step') ? 'true' : undefined}
					/>
					{#if more.length}{@render removes(step || 'step 1', () => removeStep(0))}{/if}
				</div>
				{#each more as other, index (index)}
					<div class="part">
						<input
							class="field-input"
							name="moreSteps"
							aria-label="Step {index + 2}"
							bind:value={more[index]}
							maxlength={STEP_MAX}
							autocomplete="off"
						/>
						{@render removes(other || `step ${index + 2}`, () => removeStep(index + 1))}
					</div>
				{/each}
			</div>
			{#if more.length}<span class="field-hint"
					>Any one of them counts{per === 'week' ? ' for the day' : ''}.</span
				>{/if}
			{#if wrong('step')}<span class="field-error">{wrong('step')}</span>{/if}
			{#if enhanced && more.length < STEPS_MAX - 1}
				<button type="button" class="button-quiet add-step" onclick={() => addStep()}
					>Add another step</button
				>
			{/if}
		</div>
		{#if guided && suggested.length && !open.parts && more.length < STEPS_MAX - 1}
			<div class="suggestions" role="group" aria-label="Or tap to add one">
				{#each suggested as other (other)}
					<button type="button" class="suggestion" onclick={() => addStep(other)}
						><Icon name="plus" size={14} /> {other}</button
					>
				{/each}
			</div>
		{/if}
		<fieldset class="field">
			<legend class="field-label"
				>{per === 'week'
					? 'How many times a week, even in a bad one?'
					: per === 'month'
						? 'How many times a month?'
						: `How many in ${year}?`}</legend
			>
			{#if per === 'year'}
				<input
					class="field-input how-many"
					name="times"
					aria-label="How many in {year}"
					inputmode="numeric"
					autocomplete="off"
					maxlength="3"
					bind:value={times}
					aria-invalid={wrong('times') ? 'true' : undefined}
				/>
			{:else}<div class="days">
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
				</div>{/if}
			<div class="choice-pills over" role="group" aria-label="Counted over">
				{#each PER_LABELS as [value, label] (value)}
					<label class="choice-pill"
						><input
							class="hidden-input"
							type="radio"
							name="per"
							{value}
							bind:group={per}
							onchange={() => {
								if (Number(times) > TIMES_MAX[per] || per === 'year')
									times = per === 'year' ? '12' : '2';
							}}
						/>{label}</label
					>
				{/each}
			</div>
			<span class="field-hint" aria-live="polite"
				>{per === 'week' && n > 5
					? 'That leaves no room for a bad day. You can always go over.'
					: ''}</span
			>
			{#if wrong('times')}<span class="field-error">{wrong('times')}</span>{/if}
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

		<fieldset
			class="field extra parts"
			class:off={off('parts') || !(open.parts || suggestions.length)}
		>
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
						<input type="hidden" name="partMore" value={(part.more ?? []).join('\n')} />
						<input type="hidden" name="partDone" value={part.doneOn ?? ''} />
						{@render removes(part.title || `part ${index + 1}`, () => removePart(index))}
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

		<div class="fields extra reminder" class:off={off('reminder')}>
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
					aria-invalid={wrong('remindAt') ? 'true' : undefined}
				/>
				<span class="field-hint"
					>{per !== 'week' && !weekdays.length ? 'With no days picked, that’s Sundays. ' : ''}Needs
					notifications on, in Preferences.</span
				>
				{#if wrong('remindAt')}<span class="field-error">{wrong('remindAt')}</span>{/if}
			</label>
		</div>

		<div class="fields extra money" class:off={off('money')}>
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
						aria-invalid={wrong('pot') ? 'true' : undefined}
					/>
				</span>
				<span class="field-hint" aria-live="polite"
					>{weekly
						? `About ${formatMoneyShort(weekly)} a week by the end of December.`
						: 'A pot in Money to fill as you go. Only you see it.'}</span
				>
				{#if wrong('pot')}<span class="field-error">{wrong('pot')}</span>{/if}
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
						aria-invalid={wrong('kept') ? 'true' : undefined}
					/>
				</span>
				<span class="field-hint">What a usual night out costs, say. Only you see the tally.</span>
				{#if wrong('kept')}<span class="field-error">{wrong('kept')}</span>{/if}
			</label>
		</div>

		<div class="fields extra stop" class:off={off('stop')}>
			<label class="field">
				<span class="field-label">By {endOf(stopBy)}, I’d like to</span>
				<input
					class="field-input"
					name="milestone"
					bind:value={milestone}
					placeholder={hints.stop}
					maxlength={MILESTONE_MAX}
					autocomplete="off"
					aria-invalid={wrong('milestone') ? 'true' : undefined}
				/>
				{#if wrong('milestone')}<span class="field-error">{wrong('milestone')}</span>{/if}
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
					aria-invalid={wrong('treat') ? 'true' : undefined}
				/>
				{#if wrong('treat')}<span class="field-error">{wrong('treat')}</span>{/if}
			</label>
		</div>

		<label class="field extra why" class:off={off('why')}>
			<span class="field-label">Why it matters to you</span>
			<input
				class="field-input"
				name="why"
				bind:value={why}
				placeholder={GOALS.why}
				maxlength={WHY_MAX}
				autocomplete="off"
				aria-invalid={wrong('why') ? 'true' : undefined}
			/>
			{#if wrong('why')}<span class="field-error">{wrong('why')}</span>{/if}
		</label>

		<!-- Days first: deciding when is the extra most likely to help. -->
		<p class="field-label optional" class:hidden={stepping || Object.values(open).every(Boolean)}>
			Optional
		</p>
		<div class="extras" class:hidden={stepping || Object.values(open).every(Boolean)}>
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
						>Off, it’s just you. On, everyone at home sees the goal, the first step and how it’s
						going, but never money.</span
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

{#snippet removes(what: string, remove: () => void)}
	<button type="button" class="remove" aria-label="Remove {what}" onclick={remove}
		><Icon name="close" size={16} /></button
	>
{/snippet}

{#if stepping && !onStep}
	<!-- Only once there's a goal to go on with, so an empty page asks for one thing. -->
	{#if said}
		<ActionDock>
			<button type="button" class="button-primary act next" onclick={next}>Next</button>
		</ActionDock>
	{/if}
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

	/* On its own page, just the one thing. The rest is still sent, as it was. */
	.only > :not(.extra),
	.extra.off,
	.fields.hidden,
	.field.hidden,
	.optional.hidden,
	.suggestions.hidden,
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

	.add-step {
		align-self: flex-start;
	}

	.suggestions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-s);
	}

	.suggestion {
		display: inline-flex;
		align-items: center;
		gap: 6px;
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

	/* The goal, in the size it'll have on its own page. */
	.asked {
		align-items: center;
		text-align: center;
	}

	.asked .field-input {
		min-height: 68px;
		border-radius: var(--radius-tile);
		font-family: var(--font-display);
		font-size: max(16px, var(--text-page-title));
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		text-align: center;
	}

	.asked .field-input.long {
		font-size: max(16px, var(--text-body));
		letter-spacing: normal;
	}

	.asking {
		margin-bottom: var(--space-xl);
	}

	.ideas {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-s);
	}

	.ideas .button-quiet {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.ideas .suggestions {
		justify-content: center;
	}

	/* The label belongs to the chips under it. */
	.optional {
		margin: 0 0 calc(var(--space-s) - var(--space-l));
	}

	.set-out h1:focus {
		outline: none;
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

	.how-many {
		max-width: 120px;
	}

	.over {
		margin-top: var(--space-s);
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
