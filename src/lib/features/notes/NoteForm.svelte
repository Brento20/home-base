<script lang="ts">
	import { PLACEHOLDERS } from '#lib/copy/voice.js';
	import { placeholderReel } from '#lib/ui/placeholder-reel.js';
	/**
	 * Title, text, named photos and the Hide until tapped option, for adding or editing a home
	 * note. The photos go with the save as a list in order (`photos`, each a saved photo's id or a
	 * new file's number) plus the new files (`photo_file_<n>`): see note-photos.server.ts.
	 */
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { save } from '#lib/ui/save.svelte.js';
	import { smallUrl } from '#lib/photo-sizes.js';
	import { setPhoto } from '#lib/ui/photo.js';
	import type { FieldErrors, NotePhoto } from '#lib/types.js';
	import NotePhotosField, { type PhotoItem } from './NotePhotosField.svelte';

	interface Props {
		action: string;
		values: { title: string; body: string; isSecret: boolean };
		errors?: FieldErrors<'title' | 'body' | 'photos'>;
		/** The note's saved photos, when editing. */
		photos?: NotePhoto[];
		submitLabel: string;
		/** Example text to show instead of the usual rotating ones (a contact: "Plumber"). */
		examples?: { title: string[]; body: string[] };
	}

	let { action, values, errors = {}, submitLabel, examples, photos = [] }: Props = $props();
	const titleExamples = $derived(examples?.title ?? PLACEHOLDERS.noteTitle);
	const bodyExamples = $derived(examples?.body ?? PLACEHOLDERS.noteBody);
	let items = $state<PhotoItem[]>(
		untrack(() =>
			photos.map((photo) => ({
				key: photo.id,
				id: photo.id,
				name: photo.name,
				preview: smallUrl(photo.url)
			}))
		)
	);
	let readingPhotos = $state(false);

	// What's typed lives here, so nothing re-rendering (a photo being added) can put the field
	// back to how the page started.
	let title = $state(untrack(() => values.title));
	let body = $state(untrack(() => values.body));
	let isSecret = $state(untrack(() => values.isSecret));

	const saving = save({
		start: ({ formData }) => {
			let files = 0;
			const list = items.map((item) => {
				if (item.id) return { id: item.id, name: item.name };
				setPhoto(formData, `photo_file_${files}`, item.file!, item.small ?? null);
				return { file: files++, name: item.name };
			});
			formData.set('photos', JSON.stringify(list));
		}
	});
</script>

<form
	novalidate
	method="POST"
	{action}
	enctype="multipart/form-data"
	class="form-stack"
	use:enhance={saving.enhance}
>
	<label class="field">
		<span class="field-label">Call it</span>
		<input
			class="field-input"
			name="title"
			bind:value={title}
			maxlength="60"
			placeholder={titleExamples[0]}
			use:placeholderReel={titleExamples}
			required
			aria-invalid={errors.title ? 'true' : undefined}
		/>
		{#if errors.title}<span class="field-error">{errors.title}</span>{/if}
	</label>

	<label class="field">
		<span class="field-label">The details</span>
		<textarea
			class="field-input"
			name="body"
			rows="5"
			maxlength="2000"
			placeholder={bodyExamples[0]}
			use:placeholderReel={bodyExamples}
			aria-invalid={errors.body ? 'true' : undefined}
			bind:value={body}></textarea>
		{#if errors.body}<span class="field-error">{errors.body}</span>{/if}
	</label>

	<NotePhotosField bind:items bind:reading={readingPhotos} max={12} error={errors.photos} />

	<div class="field">
		<label class="choice-pill secret">
			<input type="checkbox" name="isSecret" bind:checked={isSecret} />
			Hide until tapped
		</label>
		<span class="field-hint">
			Hidden on screen only, photos too. Everyone in your home can still read it, so keep bank
			logins out.
		</span>
	</div>

	<div class="form-actions">
		<button class="button-primary" disabled={saving.busy || readingPhotos}
			>{saving.busy ? 'Saving…' : submitLabel}</button
		>
	</div>
</form>

<style>
	.secret {
		align-self: flex-start;
	}
</style>
