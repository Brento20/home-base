<script lang="ts">
	/**
	 * A note opened: its words, then each photo with its name above it, big enough to scan a QR
	 * code straight off the screen. Tap one to see it on its own, filling the screen on white.
	 * A hidden note's photos stay blurred until Show. Edit is at the top.
	 */
	import LinkedText from '#lib/features/plans/LinkedText.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { NotePhoto } from '#lib/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let revealed = $state(false);
	let open = $state<NotePhoto | null>(null);
	let dialog = $state<HTMLDialogElement>();

	const hidden = $derived(data.note.isSecret && !revealed);
	const label = (photo: NotePhoto, index: number) => photo.name || `Photo ${index + 1}`;

	function show(photo: NotePhoto) {
		if (hidden) return;
		open = photo;
		dialog?.showModal();
	}
</script>

<svelte:head>
	<title>{data.note.title} · home base</title>
</svelte:head>

<PageHeader title={data.note.title}>
	{#snippet lead()}
		<a class="button-quiet" href="/home"><Icon name="back" size={18} /> Home</a>
	{/snippet}
	{#snippet trailing()}
		<a class="button-quiet" href="/home/notes/{data.note.id}">Edit</a>
	{/snippet}
</PageHeader>

{#if data.note.body}
	<p class="words">
		{#if hidden}<span class="dots" aria-label="Hidden">••••••••••</span>{:else}<LinkedText
				text={data.note.body}
			/>{/if}
	</p>
{/if}

{#if data.note.isSecret}
	<button type="button" class="button-secondary reveal" onclick={() => (revealed = !revealed)}>
		{revealed ? 'Hide' : 'Show'}
	</button>
{/if}

{#if data.photos.length}
	<ul class="photos">
		{#each data.photos as photo, index (photo.id)}
			<li>
				<h2 class="photo-name">{label(photo, index)}</h2>
				<button
					type="button"
					class="frame"
					class:hidden
					aria-label={hidden ? `${label(photo, index)}, hidden` : `Open ${label(photo, index)}`}
					onclick={() => show(photo)}
				>
					<img src={photo.url} alt={hidden ? '' : label(photo, index)} loading="lazy" />
					{#if data.note.isSecret}
						<!-- The blurred copy over a secret note's photo. Show fades it away (the blur
						     itself never animates: a 22px blur redrawn every frame stutters in Safari). -->
						<img class="cover" src={photo.url} alt="" aria-hidden="true" loading="lazy" />
					{/if}
				</button>
			</li>
		{/each}
	</ul>
{:else}
	<p class="none">No photos on this one yet. <a href="/home/notes/{data.note.id}">Add some</a></p>
{/if}

<dialog
	bind:this={dialog}
	class="viewer"
	aria-label={open?.name || 'Photo'}
	onclose={() => (open = null)}
	onclick={(event) => {
		if (event.target === dialog) dialog?.close();
	}}
>
	{#if open}
		<div class="viewer-inner">
			<p class="viewer-name">{open.name || 'Photo'}</p>
			<img src={open.url} alt={open.name || 'Photo'} />
			<button type="button" class="button-secondary" onclick={() => dialog?.close()}>Done</button>
		</div>
	{/if}
</dialog>

<style>
	.words {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		user-select: text;
	}

	.dots {
		letter-spacing: 0.12em;
	}

	.reveal {
		margin-bottom: var(--space-l);
	}

	.photos {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.photo-name {
		margin: 0 0 var(--space-s);
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		letter-spacing: var(--tracking-display-m);
	}

	/* On white, so a QR code has the quiet margin a scanner needs, whatever the theme. */
	.frame {
		position: relative;
		display: block;
		width: 100%;
		padding: 14px;
		border: 0;
		border-radius: var(--radius-tile);
		background: #fff;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		overflow: hidden;
		cursor: zoom-in;
	}

	/* Concentric with the frame: its corner less the 14px inset. */
	.frame img {
		display: block;
		width: 100%;
		max-height: 70vh;
		object-fit: contain;
		border-radius: calc(var(--radius-tile) - 14px);
		transition: opacity var(--duration-settle) var(--ease-out);
	}

	/* Hidden: the photo itself is out of sight, and its blurred copy sits exactly over it. Show
	   crossfades the two (opacity only, so the compositor does it). */
	.frame img.cover {
		position: absolute;
		inset: 14px;
		width: calc(100% - 28px);
		height: calc(100% - 28px);
		object-fit: contain;
		filter: blur(22px) saturate(0.6);
		opacity: 0;
		pointer-events: none;
	}

	.frame.hidden img:not(.cover) {
		opacity: 0;
	}

	.frame.hidden img.cover {
		opacity: 1;
	}

	.frame.hidden {
		cursor: default;
	}

	.none {
		color: var(--colour-text-muted);
	}

	.none a {
		color: var(--colour-accent);
	}

	.viewer {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: #fff;
		color: #111;
	}

	.viewer::backdrop {
		background: #fff;
	}

	.viewer-inner {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 20px;
		height: 100%;
		padding: calc(env(safe-area-inset-top) + 20px) 20px calc(env(safe-area-inset-bottom) + 20px);
	}

	.viewer-name {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		color: #111;
	}

	.viewer img {
		width: 100%;
		max-height: 70dvh;
		object-fit: contain;
	}

	.viewer .button-secondary {
		color: #111;
		background: rgb(0 0 0 / 0.06);
	}
</style>
