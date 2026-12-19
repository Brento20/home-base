<script lang="ts">
	/**
	 * Fields take their starting values as defaults (defaultValue, defaultChecked), never as
	 * values Svelte keeps setting: the form's state (the vibe) changing would otherwise put every
	 * field back to how it started, wiping what was typed.
	 *
	 * Add and edit form for a plan: title, date, times or all day, and the optional extras:
	 * place, note, photo, link, vibe and (on a new plan) a surprise.
	 *
	 * The extras start tucked behind "+ Place" style chips, so an everyday plan is still one
	 * question and a time. A chip is the label of a hidden checkbox and CSS shows the field, so
	 * it works before any script loads. Anything a plan already has shows open.
	 *
	 * The vibe suggests itself from the name as you type ("Anniversary dinner" is a date night)
	 * until you pick one yourself, and the backdrop eases to its colours so you see it as you
	 * choose. The frame (spacing, save button) is FormShell, shared with the task form.
	 */
	import { untrack } from 'svelte';
	import { pick } from '#lib/copy/pick.js';
	import { PLACEHOLDERS } from '#lib/copy/voice.js';
	import RecipePhotoField from '#lib/features/recipes/RecipePhotoField.svelte';
	import FormShell from '#lib/ui/FormShell.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { setPhoto } from '#lib/ui/photo.js';
	import { placeholderReel } from '#lib/ui/placeholder-reel.js';
	import {
		REVEAL_LABELS,
		REVEAL_WHEN,
		SURPRISE_HINT_MAX,
		type InviteExtras,
		type PlanField,
		type PlanFormValues
	} from './plan-input.js';
	import InviteTray from './InviteTray.svelte';
	import PlaceFinder from './PlaceFinder.svelte';
	import { tidyPlace, type Place } from './place.js';
	import { suggestVibe, VIBES } from './vibes.js';
	import { useVibe } from './use-vibe.svelte.js';

	interface Props {
		values: PlanFormValues;
		errors?: Partial<Record<PlanField, string>>;
		action: string;
		submitLabel: string;
		/** The feed post this plan is being made from, kept with the plan when it's saved. */
		postId?: string | null;
		/** The plan's photo, when editing one that has it. */
		photo?: string | null;
		/** Offer "Make it a surprise": a new plan, or a surprise you're planning. */
		canSurprise?: boolean;
		/** Who it'd be a surprise for: "Chris", "Chris and Sam". */
		surpriseFor?: string;
		/** Editing a surprise that's still hidden: switching it off reveals it. */
		editingSurprise?: boolean;
		/** Places can be looked up online here. */
		lookUp?: boolean;
		/** What an invite said beyond the plan, and what to look up, after "Fill it in". */
		read?: { extras: InviteExtras; more: PlanFormValues[]; lookup: string } | null;
		/** The invite's screenshot, when it was a ticket, to keep with the plan. */
		ticket?: string | null;
		/** `photo` came from a link and goes with the save, unless it's taken off. */
		adoptPhoto?: boolean;
		/** The plan being edited, so it doesn't clash with itself. */
		planId?: string | null;
	}

	let {
		values,
		errors = {},
		action,
		submitLabel,
		postId = null,
		photo = null,
		canSurprise = false,
		surpriseFor = 'everyone else',
		editingSurprise = false,
		lookUp = false,
		read = null,
		ticket = null,
		adoptPhoto = false,
		planId = null
	}: Props = $props();

	// What's in the fields now, read as they change (never written back: see the top).
	let whereText = $state(untrack(() => values.location));
	let dateText = $state(untrack(() => values.date));
	let startText = $state(untrack(() => values.startTime));
	let endText = $state(untrack(() => values.endTime));
	let allDayOn = $state(untrack(() => values.allDay));
	const initialPlace = untrack(() => {
		try {
			return values.place ? tidyPlace(JSON.parse(values.place)) : null;
		} catch {
			return null;
		}
	});
	const weekday = $derived(
		/^\d{4}-\d{2}-\d{2}$/.test(dateText) ? new Date(`${dateText}T12:00:00Z`).getUTCDay() : null
	);

	/** A found place, added: its name goes in Where if Where was left empty. */
	function placeAdded(place: Place) {
		if (whereInput && !whereInput.value.trim()) {
			whereInput.value = place.name;
			whereText = place.name;
		}
	}

	// Another plan at the same time: said under the time, in amber, as a heads-up only.
	let clash = $state<{ title: string; time: string } | null>(null);
	$effect(() => {
		const query = { date: dateText, start: startText, end: endText, allDay: allDayOn };
		if (query.allDay || !query.date || !query.start) {
			clash = null;
			return;
		}
		const controller = new AbortController();
		const wait = setTimeout(async () => {
			const params = new URLSearchParams({
				date: query.date,
				start: query.start,
				end: query.end,
				...(planId ? { except: planId } : {})
			});
			try {
				const response = await fetch(`/plans/clash?${params}`, { signal: controller.signal });
				if (response.ok) clash = ((await response.json()) as { clash: typeof clash }).clash;
			} catch {
				// Offline or cancelled: no heads-up is fine.
			}
		}, 300);
		return () => {
			clearTimeout(wait);
			controller.abort();
		};
	});

	const wherePlaceholder = pick(PLACEHOLDERS.planWhere);
	const notesPlaceholder = pick(PLACEHOLDERS.planNotes);
	// A plan that already has a place or note, or comes back with an error on one, shows it open.
	const whereOpen = $derived(Boolean(values.location || errors.location));
	const notesOpen = $derived(Boolean(values.notes || errors.notes));
	const linkOpen = $derived(Boolean(values.link || errors.link));
	const photoOpen = $derived(Boolean(photo || errors.photo));
	// A vibe that's been chosen shows as one chip until you want to change it.
	let vibeCompact = $state(untrack(() => Boolean(values.vibe)));
	let whereInput = $state<HTMLInputElement>();
	let notesInput = $state<HTMLTextAreaElement>();
	let linkInput = $state<HTMLInputElement>();

	// The vibe: suggested from the name until it's picked by hand.
	let vibe = $state(untrack(() => values.vibe));
	let picked = $state(untrack(() => Boolean(values.vibe)));
	let suggestedBy = $state<string | null>(null);
	let vibeOpen = $state(untrack(() => Boolean(values.vibe)));
	let surprise = $state(untrack(() => values.surprise));

	function titleChanged(event: Event) {
		if (picked) return;
		const suggestion = suggestVibe((event.currentTarget as HTMLInputElement).value);
		vibe = suggestion?.vibe ?? '';
		suggestedBy = suggestion?.word ?? null;
		if (suggestion) {
			vibeOpen = true;
			vibeCompact = true;
		}
	}

	function pickVibe(id: string) {
		vibe = id;
		picked = true;
		suggestedBy = null;
	}

	// The backdrop wears the vibe while you choose it.
	useVibe(() => vibe || null);

	// The photo: the shrunk copy is sent in place of the original.
	let chosenPhoto = $state<File | null>(null);
	let chosenSmall = $state<File | null>(null);
	let photoRemoved = $state(false);
	let readingPhoto = $state(false);

	function start(formData: FormData) {
		formData.delete('photo');
		if (chosenPhoto) setPhoto(formData, 'photo', chosenPhoto, chosenSmall);
		else if (photoRemoved) formData.set('removePhoto', '1');
	}

	/** Opening a field from its chip puts you straight into it. */
	function reveal(event: Event, field: HTMLElement | undefined) {
		if ((event.currentTarget as HTMLInputElement).checked) field?.focus();
	}
</script>

<FormShell {action} {submitLabel} class="plan-form" multipart {start}>
	{#if postId}<input type="hidden" name="postId" value={postId} />{/if}

	<label class="field">
		<span class="field-label">What’s happening?</span>
		<input
			id="plan-title"
			class="field-input"
			name="title"
			defaultValue={values.title}
			placeholder={PLACEHOLDERS.planTitle[0]}
			use:placeholderReel={PLACEHOLDERS.planTitle}
			maxlength="160"
			required
			oninput={titleChanged}
			aria-invalid={errors.title ? 'true' : undefined}
		/>
		{#if errors.title}<span class="field-error">{errors.title}</span>{/if}
	</label>

	<label class="field">
		<span class="field-label">When?</span>
		<input
			class="field-input date"
			type="date"
			name="date"
			defaultValue={values.date}
			oninput={(event) => (dateText = event.currentTarget.value)}
			required
			aria-invalid={errors.date ? 'true' : undefined}
		/>
		{#if errors.date}<span class="field-error">{errors.date}</span>{/if}
	</label>

	<label class="switch-line all-day">
		<input
			class="hidden-input"
			type="checkbox"
			name="allDay"
			defaultChecked={values.allDay}
			onchange={(event) => (allDayOn = event.currentTarget.checked)}
		/>
		<span class="switch" aria-hidden="true"></span>
		All day
	</label>

	<!-- Hidden with CSS while "All day" is on, so it works before any script loads. -->
	<div class="times field-row">
		<label class="field">
			<span class="field-label">Starts</span>
			<input
				class="field-input"
				type="time"
				name="startTime"
				defaultValue={values.startTime}
				oninput={(event) => (startText = event.currentTarget.value)}
				aria-invalid={errors.startTime ? 'true' : undefined}
			/>
			{#if errors.startTime}<span class="field-error">{errors.startTime}</span>{/if}
		</label>
		<label class="field">
			<span class="field-label">Ends (optional)</span>
			<input
				class="field-input"
				type="time"
				name="endTime"
				defaultValue={values.endTime}
				oninput={(event) => (endText = event.currentTarget.value)}
				aria-invalid={errors.endTime ? 'true' : undefined}
			/>
			{#if errors.endTime}<span class="field-error">{errors.endTime}</span>{/if}
		</label>
	</div>

	{#if clash && !allDayOn}
		<p class="clash" role="status">
			<Icon name="clock" size={16} />
			<span>Same time as “{clash.title}”, {clash.time}</span>
		</p>
	{/if}

	<div class="field extra where">
		<label class="field">
			<span class="field-label">Where?</span>
			<input
				class="field-input"
				name="location"
				defaultValue={values.location}
				maxlength="200"
				placeholder={wherePlaceholder}
				bind:this={whereInput}
				oninput={(event) => (whereText = event.currentTarget.value)}
			/>
			{#if errors.location}<span class="field-error">{errors.location}</span>{/if}
		</label>
		<PlaceFinder
			initial={initialPlace}
			where={whereText}
			enabled={lookUp}
			auto={read?.lookup ?? ''}
			{weekday}
			onadd={placeAdded}
		/>
	</div>

	<label class="field extra notes">
		<span class="field-label">Anything to add?</span>
		<textarea
			class="field-input"
			name="notes"
			maxlength="2000"
			rows="3"
			placeholder={notesPlaceholder}
			defaultValue={values.notes}
			bind:this={notesInput}></textarea>
		{#if errors.notes}<span class="field-error">{errors.notes}</span>{/if}
	</label>

	<div class="extra photo">
		<RecipePhotoField
			id="plan-photo"
			current={photo}
			adopt={adoptPhoto}
			alt="The plan’s photo"
			note="A place, a poster, the two of you"
			error={errors.photo}
			bind:photo={chosenPhoto}
			bind:small={chosenSmall}
			bind:removed={photoRemoved}
			bind:reading={readingPhoto}
		/>
	</div>

	<label class="field extra link">
		<span class="field-label">Link</span>
		<input
			class="field-input"
			name="link"
			defaultValue={values.link}
			inputmode="url"
			autocapitalize="off"
			autocomplete="off"
			spellcheck="false"
			maxlength="500"
			placeholder="The booking, tickets or the venue"
			bind:this={linkInput}
			aria-invalid={errors.link ? 'true' : undefined}
		/>
		{#if errors.link}<span class="field-error">{errors.link}</span>{/if}
	</label>

	<fieldset class="extra vibe-picker">
		<legend class="field-label vibe-legend">
			Vibe
			{#if suggestedBy && vibe}<span class="suggested">Picked from “{suggestedBy}”</span>{/if}
		</legend>
		{#if vibeCompact && vibe}
			{@const chosen = VIBES.find((option) => option.id === vibe)}
			{#if chosen}
				<button
					class="vibe-chosen"
					type="button"
					data-vibe={chosen.id}
					onclick={() => (vibeCompact = false)}
				>
					<span class="vibe-dot small" aria-hidden="true"
						><Icon name={chosen.icon} size={16} /></span
					>
					{chosen.name}
					<span class="vibe-change">Change</span>
				</button>
			{/if}
		{/if}
		<div class="vibes" class:tucked={vibeCompact && vibe}>
			<label class="vibe-option">
				<input
					class="hidden-input"
					type="radio"
					name="vibe"
					value=""
					checked={vibe === ''}
					onchange={() => pickVibe('')}
				/>
				<span class="vibe-dot" aria-hidden="true"><Icon name="calendar" size={20} /></span>
				Everyday
			</label>
			{#each VIBES as option (option.id)}
				<label class="vibe-option" data-vibe={option.id} title={option.about}>
					<input
						class="hidden-input"
						type="radio"
						name="vibe"
						value={option.id}
						checked={vibe === option.id}
						onchange={() => pickVibe(option.id)}
					/>
					<span class="vibe-dot" aria-hidden="true"><Icon name={option.icon} size={20} /></span>
					{option.name}
				</label>
			{/each}
		</div>
	</fieldset>

	{#if canSurprise}
		<div class="extra surprise">
			<label class="switch-line">
				<input class="hidden-input" type="checkbox" name="surprise" bind:checked={surprise} />
				<span class="switch" aria-hidden="true"></span>
				<span class="surprise-label">
					<Icon name="gift" size={18} /> Make it a surprise for {surpriseFor}
				</span>
			</label>
			<div class="surprise-fields field-row">
				<label class="field">
					<span class="field-label">Reveal it</span>
					<select class="field-input" name="revealWhen" value={values.revealWhen}>
						{#each REVEAL_WHEN as when (when)}
							<option value={when}>{REVEAL_LABELS[when]}</option>
						{/each}
					</select>
				</label>
				<label class="field hint">
					<span class="field-label">A hint for {surpriseFor}</span>
					<input
						class="field-input"
						name="hint"
						defaultValue={values.hint}
						maxlength={SURPRISE_HINT_MAX}
						placeholder="Wear something nice"
						aria-invalid={errors.hint ? 'true' : undefined}
					/>
					{#if errors.hint}<span class="field-error">{errors.hint}</span>{/if}
				</label>
			</div>
			<p class="surprise-note">
				{#if editingSurprise && !surprise}
					Saving like this reveals it now.
				{:else}
					{surpriseFor} sees “Surprise”, the time and your hint until then, here and in the calendar.
					You can reveal it sooner from the plan.
				{/if}
			</p>
		</div>
	{/if}

	{#if read}
		<InviteTray extras={read.extras} more={read.more} {ticket} {surprise} />
	{/if}

	<!-- No name on these: they only show and hide fields, and aren't sent with the form. -->
	<div class="extras">
		<input
			class="extra-toggle"
			type="checkbox"
			id="plan-add-where"
			defaultChecked={whereOpen}
			onchange={(event) => reveal(event, whereInput)}
		/>
		<label class="extra-chip" for="plan-add-where"><Icon name="plus" size={16} /> Place</label>
		<input
			class="extra-toggle"
			type="checkbox"
			id="plan-add-notes"
			defaultChecked={notesOpen}
			onchange={(event) => reveal(event, notesInput)}
		/>
		<label class="extra-chip" for="plan-add-notes"><Icon name="plus" size={16} /> Note</label>
		<input class="extra-toggle" type="checkbox" id="plan-add-photo" defaultChecked={photoOpen} />
		<label class="extra-chip" for="plan-add-photo"><Icon name="plus" size={16} /> Photo</label>
		<input
			class="extra-toggle"
			type="checkbox"
			id="plan-add-link"
			defaultChecked={linkOpen}
			onchange={(event) => reveal(event, linkInput)}
		/>
		<label class="extra-chip" for="plan-add-link"><Icon name="plus" size={16} /> Link</label>
		<input class="extra-toggle" type="checkbox" id="plan-add-vibe" bind:checked={vibeOpen} />
		<label class="extra-chip" for="plan-add-vibe"><Icon name="plus" size={16} /> Vibe</label>
		{#if canSurprise}
			<input
				class="extra-toggle"
				type="checkbox"
				id="plan-add-surprise"
				defaultChecked={values.surprise}
			/>
			<label class="extra-chip" for="plan-add-surprise"
				><Icon name="plus" size={16} /> Surprise</label
			>
		{/if}
	</div>
</FormShell>

<style>
	.date {
		max-width: 220px;
	}

	:global(.plan-form:has(input[name='allDay']:checked) .times) {
		display: none;
	}

	/*
	 * Optional fields stay tucked away until their chip is tapped (chip styles: forms.css), and a
	 * chip goes once its field is showing.
	 */
	:global(.plan-form:has(#plan-add-where:not(:checked)) .where),
	:global(.plan-form:has(#plan-add-notes:not(:checked)) .notes),
	:global(.plan-form:has(#plan-add-photo:not(:checked)) .photo),
	:global(.plan-form:has(#plan-add-link:not(:checked)) .link),
	:global(.plan-form:has(#plan-add-vibe:not(:checked)) .vibe-picker),
	:global(.plan-form:has(#plan-add-surprise:not(:checked)) .surprise),
	:global(.plan-form:has(#plan-add-where:checked) [for='plan-add-where']),
	:global(.plan-form:has(#plan-add-notes:checked) [for='plan-add-notes']),
	:global(.plan-form:has(#plan-add-photo:checked) [for='plan-add-photo']),
	:global(.plan-form:has(#plan-add-link:checked) [for='plan-add-link']),
	:global(.plan-form:has(#plan-add-vibe:checked) [for='plan-add-vibe']),
	:global(.plan-form:has(#plan-add-surprise:checked) [for='plan-add-surprise']),
	:global(.plan-form:has(input[name='surprise']:not(:checked)) .surprise-fields) {
		display: none;
	}

	.switch-line {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: var(--tap-target);
		font-size: var(--text-body);
		cursor: pointer;
	}

	.switch {
		position: relative;
		flex: none;
		width: 50px;
		height: 30px;
		border-radius: var(--radius-pill);
		background: var(--colour-fill-strong);
		transition: background-color var(--duration-quick) var(--ease-out);
	}

	.switch::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.3);
		transition: transform var(--duration-settle) var(--ease-spring);
	}

	.switch-line input:checked + .switch {
		background: var(--colour-accent);
	}

	.switch-line input:checked + .switch::after {
		transform: translateX(20px);
	}

	.switch-line input:focus-visible + .switch {
		outline: 2px solid var(--colour-accent);
		outline-offset: 2px;
	}

	/* Vibes: a row of round choices, each in its own colour (data-vibe tints the accent). */
	.vibe-picker {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	.vibe-legend {
		display: flex;
		justify-content: space-between;
		gap: var(--space-s);
		width: 100%;
		padding: 0;
	}

	.suggested {
		font-weight: var(--weight-regular);
		color: var(--colour-accent);
	}

	.vibes {
		display: flex;
		gap: 4px;
		margin: 4px -4px 0;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.vibes::-webkit-scrollbar {
		display: none;
	}

	/* Chosen: one chip, the row kept (it's what's sent) but tucked away until Change. */
	.vibes.tucked {
		display: none;
	}

	.vibe-chosen {
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		gap: 8px;
		min-height: var(--tap-target);
		margin-top: 4px;
		padding: 4px 16px 4px 6px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-accent-soft);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-edge);
		font: inherit;
		font-weight: var(--weight-medium);
		color: var(--colour-text);
		cursor: pointer;
		animation: settle var(--duration-settle) var(--ease-out) both;
		transition: transform var(--duration-press) var(--ease-out);
	}

	.vibe-chosen:active {
		transform: scale(0.97);
	}

	.vibe-dot.small {
		width: 32px;
		height: 32px;
		background: var(--colour-fill);
	}

	.vibe-change {
		margin-left: 4px;
		font-weight: var(--weight-regular);
		color: var(--colour-accent);
	}

	@keyframes settle {
		from {
			opacity: 0;
		}
	}

	.clash {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		margin-top: calc(-1 * var(--space-s));
		font-size: var(--text-caption);
		color: var(--colour-caution);
		animation: settle var(--duration-settle) var(--ease-out) both;
	}

	.clash :global(svg) {
		flex: none;
		margin-top: 1px;
	}

	.where {
		gap: 8px;
	}

	.vibe-option {
		position: relative;
		display: flex;
		flex: 1 1 0;
		min-width: 0;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 4px 2px;
		font-size: var(--text-micro);
		line-height: 1.2;
		text-align: center;
		color: var(--colour-text-muted);
		cursor: pointer;
	}

	.vibe-dot {
		display: grid;
		place-items: center;
		width: 46px;
		height: 46px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-accent);
		transition:
			background-color var(--duration-quick) var(--ease-out),
			transform var(--duration-press) var(--ease-out);
	}

	.vibe-option:has(input:checked) {
		color: var(--colour-text);
		font-weight: var(--weight-medium);
	}

	/* The chosen one: filled with its colour and ringed, the ring drawn inside so nothing shifts. */
	.vibe-option:has(input:checked) .vibe-dot {
		background: var(--colour-accent-soft);
		box-shadow: inset 0 0 0 2px var(--colour-accent);
	}

	.vibe-option:active .vibe-dot {
		transform: scale(0.94);
	}

	.vibe-option:has(input:focus-visible) .vibe-dot {
		outline: 2px solid var(--colour-accent);
		outline-offset: 2px;
	}

	.surprise {
		display: flex;
		flex-direction: column;
		gap: var(--space-s);
		padding: 6px 16px 16px;
		border-radius: var(--radius-tile);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.surprise-label {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.surprise-label :global(svg) {
		color: var(--colour-accent);
	}

	.surprise-fields {
		grid-template-columns: minmax(0, 1fr);
	}

	.surprise-note {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	@media (prefers-reduced-motion: reduce) {
		.vibe-option:active .vibe-dot,
		.vibe-chosen:active {
			transform: none;
		}
	}
</style>
