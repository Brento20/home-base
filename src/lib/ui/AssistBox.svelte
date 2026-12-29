<script lang="ts">
	/**
	 * An AI helper above a form: type (or snap) something, and the form below fills in for you
	 * to check and save. It's a separate little form posting to its own action, so the real form
	 * always works by hand too.
	 *
	 * The way in is plain: it says what you'll get ("Scan a receipt", "Fill it in"), not how,
	 * because a sparkle and "AI" on every button reads as a gimmick. Where the AI's work lands it
	 * is honest about it, as Apple's guidance for generative features asks: it says specifically
	 * what it's doing while it works (the spectrum ring spins), shows which fields it filled (the
	 * same ring, ai.css), says AI can get things wrong and to check them, and offers Undo. When it
	 * can't manage, it says so with a fun line and the real form gets the focus.
	 *
	 * The page's action returns `{ assist: 'filled', ... }` or `{ assist: 'failed', ... }`;
	 * pass that as `outcome`, and the real form's selector as `target`. `photo`: 'optional' adds
	 * a photo button (`photoLabel` names it: "Screenshot" on New plan), 'only' is a single "Scan a
	 * receipt" style button that sends as soon as a photo is chosen. With photos on, pasting a
	 * picture into the box (a copied screenshot) adds it the same way.
	 */
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { save } from '#lib/ui/save.svelte.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { pick } from '#lib/copy/pick.js';
	import { AI_OOPS, AI_WAIT } from '#lib/copy/voice.js';
	import { clearFilled, markFilled, restore, snapshot, type Snapshot } from '#lib/ui/ai-fill.js';
	import { shrinkPhoto } from '#lib/ui/photo.js';
	import Icon from '#lib/ui/Icon.svelte';

	interface Props {
		action: string;
		/** The form it fills, e.g. '.recipe-form'. */
		target: string;
		/** Above the box, e.g. "Got a recipe somewhere else?" */
		label: string;
		/** The text box's placeholder. Leave out for a photo-only helper. */
		placeholder?: string;
		multiline?: boolean;
		photo?: 'none' | 'optional' | 'only';
		/** The optional photo button's name, e.g. "Screenshot". */
		photoLabel?: string;
		submitLabel: string;
		/** What it says while working on typed text, e.g. "Reading your recipe…". */
		busyLabel: string;
		/** What it says while reading a photo. */
		photoBusyLabel?: string;
		/** What it says while reading a pasted link. */
		linkBusyLabel?: string;
		/** What the last try did, from the page's action. */
		outcome?: 'filled' | 'failed' | null;
		/** Shown after a fill, e.g. "Filled in from the link." */
		filledNote?: string;
		/** Said when it gives up, in place of the usual line, when the page knows why. */
		failedNote?: string;
		/** Where to send the focus when the helper gives up: the form's first field. */
		focusOnFail?: string;
		/** Words to start with, e.g. what was typed on Today's add bar. */
		initial?: string;
		/** Read `initial` as soon as the page opens, without waiting for a tap. */
		autostart?: boolean;
		/** More to send with the words (the workout builder's time, gear and goal), under the box. */
		extra?: Snippet;
		/**
		 * Words already typed elsewhere on the page (a goal, before its step): no box and no label,
		 * just the button, which sends these.
		 */
		words?: string;
		/** It can go with the box empty: the extra choices are enough to work from. */
		allowEmpty?: boolean;
	}

	let {
		action,
		target,
		label,
		placeholder,
		multiline = false,
		photo = 'none',
		photoLabel = 'Photo',
		submitLabel,
		busyLabel,
		photoBusyLabel = 'Reading your photo…',
		linkBusyLabel = 'Reading the page…',
		outcome = null,
		filledNote = 'Filled in for you.',
		failedNote,
		focusOnFail,
		initial = '',
		autostart = false,
		extra,
		words,
		allowEmpty = false
	}: Props = $props();

	let text = $state(untrack(() => initial));
	let chosen = $state<File | null>(null);
	/** How far into a wait it is: 'long' after a few seconds, 'escape' when it's dragging. */
	let stage = $state<'start' | 'long' | 'escape'>('start');
	let stopped = $state(false);
	let controller: AbortController | null = null;
	let timers: ReturnType<typeof setTimeout>[] = [];
	const LONG_MS = 4_000;
	const ESCAPE_MS = 12_000;
	const longLine = pick(AI_WAIT.long);
	const escapeLine = pick(AI_WAIT.escape);
	let photoProblem = $state(false);
	let filled = $state(0);
	let form = $state<HTMLFormElement>();
	let before: Snapshot | null = null;
	const oops = pick(AI_OOPS);
	const ready = $derived(Boolean(allowEmpty || text.trim() || words?.trim() || chosen));
	const working = $derived(
		chosen ? photoBusyLabel : /^https?:\/\/\S+$/i.test(text.trim()) ? linkBusyLabel : busyLabel
	);
	const targetForm = () => document.querySelector<HTMLFormElement>(target);

	function clearTimers() {
		timers.forEach(clearTimeout);
		timers = [];
	}

	const reading = save({
		// The answer fills the form below through the page's `form`; nothing else reloads.
		refresh: 'none',
		start: ({ formData, controller: sending }) => {
			if (!ready) return false;
			formData.delete('photo');
			if (chosen) formData.set('photo', chosen);
			before = snapshot(targetForm());
			filled = 0;
			stopped = false;
			stage = 'start';
			controller = sending;
			clearTimers();
			timers = [
				setTimeout(() => (stage = 'long'), LONG_MS),
				setTimeout(() => (stage = 'escape'), ESCAPE_MS)
			];
		},
		after: async (result) => {
			clearTimers();
			controller = null;
			await tick();
			if (result.type === 'success' && result.data?.assist === 'filled') {
				text = '';
				chosen = null;
				filled = markFilled(targetForm(), before ?? new Map());
			} else if (focusOnFail) {
				document.querySelector<HTMLElement>(focusOnFail)?.focus({ preventScroll: true });
			}
		}
	});
	const busy = $derived(reading.busy);

	/** Stop waiting: the answer is dropped and the form below is yours. */
	function stop() {
		controller?.abort();
		controller = null;
		clearTimers();
		stopped = true;
		const field = focusOnFail ?? `${target} input:not([type=hidden]), ${target} textarea`;
		document.querySelector<HTMLElement>(field)?.focus({ preventScroll: true });
	}

	onMount(() => clearTimers);

	async function choose(event: Event) {
		await take((event.currentTarget as HTMLInputElement).files?.[0]);
	}

	/** A picture pasted into the box (a copied screenshot) is added as the photo. */
	function pasted(event: ClipboardEvent) {
		if (photo === 'none' || busy) return;
		const file = [...(event.clipboardData?.files ?? [])].find((item) =>
			item.type.startsWith('image/')
		);
		if (!file) return;
		event.preventDefault();
		void take(file);
	}

	async function take(file: File | undefined) {
		photoProblem = false;
		chosen = null;
		if (!file) return;
		try {
			chosen = await shrinkPhoto(file);
		} catch {
			photoProblem = true;
			return;
		}
		if (photo === 'only') form?.requestSubmit();
	}

	// Once, on opening: a page that brings words with it reads them straight away.
	onMount(() => {
		if (autostart && text.trim()) form?.requestSubmit();
	});

	/** Back to how the form was before the fill: the page drops the result, then the snapshot. */
	async function undo() {
		const saved = before;
		clearFilled(targetForm());
		await goto(page.url.pathname + page.url.search, { replace: true, reset: false });
		await tick();
		if (saved) restore(targetForm(), saved);
		clearFilled(targetForm());
		filled = 0;
		before = null;
	}

	// "?/describe" alone would drop the page's own query (New plan's ?text=…): SvelteKit sends the
	// action's address back as where you are, and the page would reload without it.
	function withQuery(name: string) {
		if (!name.startsWith('?/') || !page.url.search) return name;
		return `${page.url.search}&${name.slice(1)}`;
	}
</script>

<form
	bind:this={form}
	class="assist"
	class:slim={words !== undefined}
	method="POST"
	action={withQuery(action)}
	enctype="multipart/form-data"
	use:enhance={reading.enhance}
	aria-busy={busy}
>
	{#if words !== undefined}
		<input type="hidden" name="text" value={words} />
	{:else}
		<p class="label">{label}</p>
	{/if}

	{#if photo !== 'only' && words === undefined}
		<div class="box">
			{#if multiline}
				<textarea
					name="text"
					rows="3"
					aria-label={label}
					{placeholder}
					bind:value={text}
					onpaste={pasted}
					maxlength="20000"></textarea>
			{:else}
				<input
					name="text"
					aria-label={label}
					{placeholder}
					bind:value={text}
					onpaste={pasted}
					autocomplete="off"
					maxlength="300"
				/>
			{/if}
		</div>
	{/if}

	{@render extra?.()}

	<div class="row">
		{#if photo !== 'none'}
			<label
				class="button-secondary photo"
				class:has={chosen}
				class:ai-busy={busy && photo === 'only'}
				class:tucked={busy && photo === 'optional'}
				aria-label={busy && photo === 'optional'
					? chosen
						? `${photoLabel} added`
						: photoLabel
					: undefined}
			>
				<Icon name="camera" size={18} />
				<span class="text"
					>{#if photo === 'only'}{busy ? working : submitLabel}{:else}{chosen
							? `${photoLabel} added`
							: photoLabel}{/if}</span
				>
				<input
					class="visually-hidden"
					type="file"
					accept="image/*"
					onchange={choose}
					disabled={busy}
				/>
			</label>
		{/if}
		{#if photo !== 'only'}
			<button class="button-secondary go" class:ai-busy={busy} disabled={!ready || busy}>
				<span class="text">{busy ? working : submitLabel}</span>
			</button>
		{/if}
	</div>

	<div class="status" role="status">
		{#if busy && stage === 'long'}
			<p>{longLine}</p>
		{:else if busy && stage === 'escape'}
			<p>{escapeLine}</p>
			<button type="button" class="undo" onclick={stop}>{AI_WAIT.stop}</button>
		{:else if stopped && !busy}
			<p>{AI_WAIT.stopped}</p>
		{:else if photoProblem}
			<p>That photo couldn’t be read. Try another, or fill it in below.</p>
		{:else if outcome === 'failed' && !busy}
			<p>{failedNote ?? oops}</p>
		{:else if outcome === 'filled' && !busy}
			<p>
				{filledNote}
				{filled ? 'The glowing fields are the ones it filled.' : ''} AI can get things wrong, so check
				it over before saving.
			</p>
			<button type="button" class="undo" onclick={undo}>Undo</button>
		{/if}
	</div>
</form>

<style>
	.assist {
		display: flex;
		flex-direction: column;
		gap: var(--space-s);
		margin-bottom: var(--space-l);
		padding-bottom: var(--space-l);
		border-bottom: var(--hairline) solid var(--colour-separator);
	}

	.slim {
		padding-bottom: 0;
		border-bottom: 0;
	}

	.label {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.box textarea,
	.box input {
		width: 100%;
		padding: 12px 16px;
		border: 0;
		border-radius: var(--radius-field);
		background: var(--colour-press);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator-strong);
		font-size: var(--text-body);
		line-height: 1.4;
		resize: vertical;
		outline: none;
	}

	/* On light, the same white well as every other field, so it doesn't read as disabled. */
	:global([data-mode='light']) .box textarea,
	:global([data-mode='light']) .box input {
		background: var(--colour-well);
	}

	.box input {
		min-height: 52px;
	}

	.box textarea:focus,
	.box input:focus {
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-accent-separator),
			0 0 0 3px var(--colour-accent-soft);
	}

	.row {
		display: flex;
		gap: var(--space-s);
	}

	/*
	 * The buttons share the row and can never push it wider than the screen: a long "Reading
	 * the cookbook page…" gets the room (the photo button shrinks to its icon while it works)
	 * and trims with an ellipsis if it still doesn't fit.
	 */
	.row > * {
		flex: 1 1 0;
		min-width: 0;
	}

	.photo,
	.go {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 0 18px;
		white-space: nowrap;
	}

	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.photo.tucked {
		flex: 0 0 auto;
		width: 50px;
		padding: 0;
	}

	.photo.tucked .text {
		display: none;
	}

	.photo {
		cursor: pointer;
	}

	.photo.has {
		border-color: var(--colour-accent-edge);
	}

	.photo:has(input:focus-visible) {
		outline: 2px solid var(--colour-accent);
		outline-offset: 2px;
	}

	/* Dimmed until there's something to read; full strength (and glowing) while it works. */
	.go:disabled:not(.ai-busy) {
		opacity: 0.45;
	}

	.status {
		display: flex;
		align-items: flex-start;
		gap: var(--space-m);
	}

	.status:empty {
		display: none;
	}

	.status p {
		flex: 1;
		margin: 0;
		font-size: var(--text-small);
		line-height: 1.45;
		color: var(--colour-text-muted);
	}

	.undo {
		flex: none;
		min-height: var(--tap-target);
		margin: -10px 0;
		padding: 0 4px;
		border: 0;
		background: none;
		color: var(--colour-text);
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
	}
</style>
