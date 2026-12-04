<script lang="ts" module>
	/** A photo in the note form: one already saved (`id`), or one just chosen (`file`). */
	export interface PhotoItem {
		key: string;
		id?: string;
		file?: File;
		/** The new file's small copy (src/lib/photo-sizes.ts), sent beside it. */
		small?: File | null;
		name: string;
		preview: string;
	}
</script>

<script lang="ts">
	/**
	 * The note form's photos: a row each, with a small preview, its name, and a way to take it
	 * off, then "Add photos" (several at once, from the camera or the library). Chosen photos are
	 * shrunk in the browser first (src/lib/ui/photo.ts); NoteForm sends the list with the save.
	 */
	import { onDestroy } from 'svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { shrinkPhoto, trySmallCopy } from '#lib/ui/photo.js';

	interface Props {
		items: PhotoItem[];
		max: number;
		error?: string;
		reading?: boolean;
	}

	let { items = $bindable(), max, error, reading = $bindable(false) }: Props = $props();

	let problem = $state<string | null>(null);
	let input = $state<HTMLInputElement>();

	const NAME_EXAMPLES = ['Lounge lamp', 'Bedroom', 'Hallway strip', 'Router', 'Kitchen'];

	async function choose(event: Event) {
		const files = [...((event.currentTarget as HTMLInputElement).files ?? [])];
		if (input) input.value = '';
		if (!files.length) return;
		problem = null;
		const room = max - items.length;
		if (files.length > room) problem = `Up to ${max} photos on a note.`;
		reading = true;
		try {
			for (const file of files.slice(0, Math.max(0, room))) {
				try {
					const photo = await shrinkPhoto(file);
					const small = await trySmallCopy(photo);
					items = [
						...items,
						{
							key: crypto.randomUUID(),
							file: photo,
							small,
							name: '',
							preview: URL.createObjectURL(small ?? photo)
						}
					];
				} catch {
					problem = 'One of those couldn’t be read. Try a different one.';
				}
			}
		} finally {
			reading = false;
		}
	}

	function remove(key: string) {
		const item = items.find((entry) => entry.key === key);
		if (item?.preview.startsWith('blob:')) URL.revokeObjectURL(item.preview);
		items = items.filter((entry) => entry.key !== key);
	}

	function move(key: string, by: -1 | 1) {
		const from = items.findIndex((entry) => entry.key === key);
		const to = from + by;
		if (from < 0 || to < 0 || to >= items.length) return;
		const next = [...items];
		[next[from], next[to]] = [next[to], next[from]];
		items = next;
	}

	onDestroy(() => {
		for (const item of items)
			if (item.preview.startsWith('blob:')) URL.revokeObjectURL(item.preview);
	});
</script>

<div class="field">
	<span class="field-label" id="note-photos-label">Photos</span>
	{#if items.length}
		<ul class="grouped photos" aria-labelledby="note-photos-label">
			{#each items as item, index (item.key)}
				<li class="photo">
					<img src={item.preview} alt="" />
					<input
						class="field-input name"
						aria-label="Name for photo {index + 1}"
						maxlength="60"
						placeholder={NAME_EXAMPLES[index % NAME_EXAMPLES.length]}
						bind:value={item.name}
					/>
					<span class="tools">
						{#if items.length > 1}
							<button
								type="button"
								class="tool"
								aria-label="Move photo {index + 1} up"
								disabled={index === 0}
								onclick={() => move(item.key, -1)}><Icon name="chevron-up" size={16} /></button
							>
						{/if}
						<button
							type="button"
							class="tool"
							aria-label="Remove photo {index + 1}"
							onclick={() => remove(item.key)}><Icon name="close" size={16} /></button
						>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
	{#if items.length < max}
		<label class="add">
			<Icon name="camera" size={20} />
			<span>{reading ? 'Reading…' : items.length ? 'Add more photos' : 'Add photos'}</span>
			<input
				bind:this={input}
				type="file"
				accept="image/jpeg,image/png,image/webp,image/heic"
				multiple
				aria-labelledby="note-photos-label"
				onchange={choose}
			/>
		</label>
	{/if}
	<span class="field-hint">
		Name each one so you know which is which. They only show once the note’s opened.
	</span>
	{#if problem ?? error}<span class="field-error">{problem ?? error}</span>{/if}
</div>

<style>
	.photo {
		display: grid;
		grid-template-columns: 52px minmax(0, 1fr) auto;
		align-items: center;
		gap: 12px;
		padding: 8px 8px 8px 10px;
	}

	/* Concentric with the row's 16px corner, 10px in. */
	.photo img {
		width: 52px;
		height: 52px;
		border-radius: 8px;
		object-fit: cover;
		background: #fff;
	}

	.name {
		min-height: 40px;
		padding: 0 12px;
		background: transparent;
		box-shadow: none;
	}

	.tools {
		display: flex;
		gap: 2px;
	}

	.tool {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--colour-text-muted);
	}

	.tool:disabled {
		opacity: 0.3;
	}

	.add {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 52px;
		border-radius: var(--radius-tile);
		border: 1.5px dashed var(--colour-accent-edge);
		background: linear-gradient(150deg, var(--colour-accent-soft), transparent);
		color: var(--colour-accent);
		font-weight: var(--weight-medium);
		cursor: pointer;
	}

	.photos + .add {
		margin-top: var(--space-s);
	}

	.add input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}
</style>
