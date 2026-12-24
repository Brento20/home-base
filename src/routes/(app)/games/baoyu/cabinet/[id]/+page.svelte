<script lang="ts">
	/**
	 * A treasure's story: the tile, its names and how to say it, then the story, its meaning, a
	 * little Mandarin, a moment of reflection, a curiosity, and where it all comes from. Written
	 * once for the Jade Cabinet (jade-cabinet.json) and shown exactly as written: verse keeps its
	 * lines, prose wraps, and every citation waits in "From the archives" at the end.
	 *
	 * Designed on the canvas (https://claude.ai/artifact/TpiWjLX7ZoRRadkhHZNAXJ): the top is
	 * "From the treasure" (the live tile over its character, large and faint), the body is "The
	 * catalogue entry" without its numbers. Regular verse stands in columns (verse.ts).
	 */
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Table } from '#lib/features/mahjong/board/table.js';
	import { verseColumns } from '#lib/features/mahjong/verse.js';
	import Icon from '#lib/ui/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let back = $state(false);

	// Opened from the cabinet, Back returns to the same shelf (history keeps its place); from the
	// reveal, it returns there.
	const fromCabinet = $derived(page.url.searchParams.get('from') === 'cabinet');
	let origin = $state<string | null>(null);
	afterNavigate(({ from }) => {
		origin = from?.url.pathname ?? null;
	});
	function leave() {
		const to = fromCabinet ? '/games/baoyu/cabinet' : '/games/baoyu';
		if (origin === to) history.back();
		else void goto(to);
	}

	// The tile, live: the game's own table in showcase mode, once it's loaded (the picture shows
	// until then, and stays if this phone can't draw it). Drag sideways to turn it.
	let host = $state<HTMLDivElement>();
	let table: Table | null = null;
	let live = $state(false);
	onMount(() => {
		if (data.locked) return;
		let closed = false;
		const face = data.face;
		(async () => {
			const { loadTable } = await import('virtual:mahjong-table');
			const { createTable } = await loadTable();
			if (closed || !host) return;
			const quiet = () => {};
			table = await createTable(
				host,
				{
					change: quiet,
					touched: quiet,
					save: quiet,
					finished: quiet,
					announce: quiet,
					treasureTap: quiet
				},
				{ showcase: true, reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }
			);
			if (closed) return table.destroy();
			await table.showTreasure(face);
			live = true;
		})().catch(() => {
			// The picture stays.
		});
		return () => {
			closed = true;
			table?.destroy();
			table = null;
		};
	});

	const columns = $derived(data.locked ? null : verseColumns(data.entry.story.passage.chinese));

	function turn() {
		back = !back;
		void table?.turnOver();
	}
</script>

<svelte:head>
	<title>{data.locked ? 'The Jade Cabinet' : data.entry.name.english} · home base</title>
</svelte:head>

<div class="reader">
	<nav class="top" aria-label="Story">
		<button type="button" class="button-quiet" onclick={leave}
			><Icon name="back" size={18} /> {fromCabinet ? 'Cabinet' : 'Baoyu'}</button
		>
	</nav>

	{#if data.locked}
		<div class="closed">
			<span class="tile-back" aria-hidden="true"></span>
			<p class="family-line">{data.family} · {data.rank}</p>
			<h1>Not yet discovered</h1>
			<p>Finish your daily game to discover a treasure.</p>
			<a class="button-primary" href="/games/baoyu">Go to Baoyu</a>
		</div>
	{:else}
		{@const entry = data.entry}
		<article aria-labelledby="treasure-name">
			<header class="hero">
				<div class="stage">
					<!-- The name, large and faint, with the tile sitting over it. -->
					<span
						class="watermark"
						lang="zh-Hant"
						aria-hidden="true"
						style:--length={[...entry.name.chinese].length}>{entry.name.chinese}</span
					>
					<div class="tile" class:live aria-hidden="true">
						<img
							class="picture"
							src="/mahjong/tiles/{back && !live ? 'back' : entry.tile.id}.webp"
							alt=""
							width="246"
							height="328"
						/>
						<div class="live-tile" bind:this={host}></div>
					</div>
				</div>
				<button type="button" class="button-quiet turn" onclick={turn}>
					<Icon name="repeat" size={16} />{back ? 'Show the face' : 'Show the back'}
				</button>
				<h1 id="treasure-name">{entry.name.english}</h1>
				<p class="names">
					<span lang="zh-Hant">{entry.name.chinese}</span> ·
					<span lang="zh-Latn-pinyin">{entry.name.pinyin}</span>
				</p>
				<p class="sounds">sounds like “{entry.pronunciation.soundsLike}”</p>
				<p class="meta">
					{entry.tile.family} · {entry.tile.rank} of {entry.tile.familySize} · {entry.tile
						.readingMinutes} minute read
				</p>
			</header>

			<div class="body">
				<p class="tip">{entry.pronunciation.tip}</p>

				<section aria-labelledby="story-title">
					<p class="genre">{entry.story.genre}</p>
					<h2 id="story-title">{entry.story.title}</h2>
					{#each entry.story.introduction as paragraph, i (i)}<p>{paragraph}</p>{/each}
					<figure class="passage" class:columns>
						{#if columns}
							<!-- Verse in columns, read top to bottom and right to left. -->
							<p class="passage-chinese" lang="zh-Hant">
								{#each columns as line, i (i)}<span class="column">{line}</span>{/each}
							</p>
						{:else}
							<p class="passage-chinese" lang="zh-Hant">{entry.story.passage.chinese}</p>
						{/if}
						<blockquote>
							{#each entry.story.passage.english as line, i (i)}<span class="line">{line}</span
								>{/each}
						</blockquote>
					</figure>
					{#each entry.story.closing as paragraph, i (i)}<p>{paragraph}</p>{/each}
				</section>

				<section aria-labelledby="meaning-title">
					<h2 id="meaning-title">The meaning</h2>
					{#each entry.meaning as paragraph, i (i)}<p>{paragraph}</p>{/each}
				</section>

				<section aria-labelledby="mandarin-title">
					<h2 id="mandarin-title">A little Mandarin</h2>
					<ul class="terms">
						{#each entry.characters.terms as term, i (i)}
							<li>
								<span class="term-chinese" lang="zh-Hant">{term.chinese}</span>
								<span class="term-pinyin" lang="zh-Latn-pinyin">{term.pinyin}</span>
								<span class="term-english">{term.english}</span>
							</li>
						{/each}
					</ul>
					<p>{entry.characters.tip}</p>
				</section>

				<section aria-labelledby="reflection-title">
					<h2 id="reflection-title">A moment of reflection</h2>
					<p>{entry.reflection}</p>
				</section>

				<section aria-labelledby="know-title">
					<h2 id="know-title">Did you know?</h2>
					<p>{entry.didYouKnow}</p>
				</section>

				<details class="archives">
					<summary>
						<span class="summary-title">{entry.fromTheArchives.heading}</span>
						<span class="summary-count">{entry.fromTheArchives.sources.length} sources</span>
					</summary>
					<p class="work">
						<strong>{entry.fromTheArchives.work}</strong>
						<span lang="zh-Hant">{entry.fromTheArchives.chineseTitle}</span>
					</p>
					<p class="attribution">{entry.fromTheArchives.attribution}</p>
					<p class="note">{entry.fromTheArchives.editorialNote}</p>
					<ul class="sources">
						{#each entry.fromTheArchives.sources as source (source.url)}
							<li>
								<a href={source.url} target="_blank" rel="noopener noreferrer external"
									>{source.title}</a
								>
								<span class="domain">{source.publisherDomain}</span>
							</li>
						{/each}
					</ul>
				</details>

				<footer class="after">
					<div class="after-row">
						{#if data.next}
							<a
								class="button-primary"
								href="/games/baoyu/cabinet/{data.next.id}{fromCabinet ? '?from=cabinet' : ''}"
								data-sveltekit-replacestate>Next: {data.next.name}</a
							>
						{/if}
						<a class="button-secondary" href="/">Back to Today</a>
					</div>
					<a class="button-quiet" href="/games/baoyu/cabinet">View in Cabinet</a>
				</footer>
			</div>
		</article>
	{/if}
</div>

<style>
	.reader {
		max-width: 620px;
		margin: 0 auto;
		padding-bottom: var(--space-xl, 48px);
	}

	/* A small glass Back that stays at the top while you read. */
	.top {
		position: sticky;
		top: calc(env(safe-area-inset-top) + 6px);
		z-index: 3;
		width: fit-content;
	}

	.top button {
		background: color-mix(in srgb, var(--colour-ground) 60%, transparent);
		-webkit-backdrop-filter: blur(20px) saturate(150%);
		backdrop-filter: blur(20px) saturate(150%);
		border-radius: 999px;
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--colour-text) 12%, transparent);
	}

	/* The top: the live tile over its character, large and faint, on a pool of warm light. */
	.hero {
		position: relative;
		display: grid;
		justify-items: center;
		text-align: center;
		margin: -56px calc(-1 * var(--page-gutter)) 0;
		padding: 64px var(--page-gutter) 26px;
		background: radial-gradient(
			90% 60% at 50% 34%,
			color-mix(in srgb, var(--glow-one) 26%, transparent),
			transparent 72%
		);
		overflow: hidden;
	}

	.stage {
		position: relative;
		display: grid;
		justify-items: center;
	}

	/* Centred on the tile itself (the tile leaves room below it for its canvas, hence the
	   offset), on one line, as large as the width allows. */
	.watermark {
		position: absolute;
		left: 50%;
		top: calc(50% - 11px);
		transform: translate(-50%, -50%);
		white-space: nowrap;
		font-family: 'Noto Serif TC', 'Songti TC', 'STSong', serif;
		font-size: min(300px, calc(86vw / var(--length)));
		line-height: 1;
		color: var(--colour-accent);
		opacity: 0.07;
		pointer-events: none;
	}

	/* The tile: its picture first, then the live one over it once it's ready. It grows from its
	   shelf on the way in (view-transition-name, matched by the cabinet's slot). */
	.tile {
		position: relative;
		width: 150px;
		aspect-ratio: 246 / 328;
		/* Room for the live canvas, which reaches a little below the picture. */
		margin: 12px 0 34px;
		view-transition-name: mahjong-tile;
	}

	.picture {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	/* The live tile's canvas is framed like the uncropped picture, so it lines up exactly with
	   the cropped one (tools/make-mahjong-tiles.mjs). */
	.live-tile {
		position: absolute;
		left: -15.45%;
		top: -8.54%;
		width: 130.08%;
		height: 126.83%;
		opacity: 0;
		transition: opacity 250ms ease;
	}

	.live .live-tile {
		opacity: 1;
	}

	.live .picture {
		visibility: hidden;
	}

	.live-tile :global(canvas) {
		display: block;
		width: 100%;
		height: 100%;
	}

	.turn {
		position: relative;
		font-size: var(--text-small);
	}

	h1 {
		position: relative;
		margin: 6px 0 0;
		font-family: var(--font-display);
		font-size: 44px;
		line-height: 1;
		font-weight: var(--weight-display-l);
		letter-spacing: -0.03em;
	}

	.names {
		position: relative;
		margin: 10px 0 0;
		font-size: 17px;
	}

	.sounds,
	.meta,
	.genre,
	.attribution,
	.domain,
	.note,
	.summary-count {
		color: var(--colour-text-muted);
	}

	.sounds {
		position: relative;
		margin: 2px 0 0;
		font-size: 15px;
	}

	.meta {
		position: relative;
		margin: 12px 0 0;
		font-size: var(--text-small);
		font-variant-numeric: tabular-nums;
	}

	/* The body: one readable column, each part under a fine rule. */
	/* Over the pool light, the story reads on a frosted sheet; the tile stays in the water. */
	:global(:root[data-pool]) .body {
		margin-inline: calc(-1 * var(--page-gutter) + 6px);
		padding: 16px calc(var(--page-gutter) - 6px) 24px;
		border-radius: 28px;
		background: var(--pool-frost);
		background-size:
			var(--grain-size) var(--grain-size),
			100% 100%;
	}

	/* How to say it, in a soft card. */
	.tip {
		margin: 0;
		padding: 14px 16px;
		border-radius: 16px;
		background: color-mix(in srgb, var(--colour-text) 5%, transparent);
		font-size: 14px;
		line-height: 1.55;
		color: color-mix(in srgb, var(--colour-text) 78%, transparent);
	}

	section {
		margin-top: 36px;
	}

	h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 21px;
		line-height: 1.2;
		font-weight: var(--weight-display-l);
		letter-spacing: -0.02em;
	}

	.genre {
		margin: 0 0 4px;
		font-size: var(--text-small);
		color: var(--colour-accent);
	}

	section p {
		margin: 12px 0 0;
		line-height: 1.65;
	}

	/* The passage: verse in columns beside its English, or prose above it. */
	.passage {
		margin: 22px 0 6px;
	}

	.passage.columns {
		display: flex;
		align-items: flex-start;
		gap: 20px;
	}

	.passage-chinese {
		margin: 0 0 12px;
		font-family: 'Noto Serif TC', 'Songti TC', 'STSong', serif;
		font-size: 19px;
		line-height: 1.8;
		letter-spacing: 0.04em;
	}

	.columns .passage-chinese {
		flex: none;
		display: flex;
		flex-direction: row-reverse;
		gap: 2px;
		margin: 0;
		font-size: 20px;
		line-height: 1.5;
		letter-spacing: 0.12em;
	}

	.column {
		writing-mode: vertical-rl;
	}

	blockquote {
		margin: 0;
		font-style: italic;
		line-height: 1.75;
		color: color-mix(in srgb, var(--colour-text) 85%, transparent);
	}

	.line {
		display: block;
	}

	.terms {
		margin: 10px 0 0;
		padding: 0;
		list-style: none;
	}

	.terms li {
		display: grid;
		grid-template-columns: minmax(3.4em, auto) minmax(6em, auto) 1fr;
		align-items: baseline;
		gap: 10px;
		padding: 7px 0;
	}

	.term-chinese {
		font-family: 'Noto Serif TC', 'Songti TC', 'STSong', serif;
		font-size: 21px;
	}

	.term-pinyin {
		font-size: 15px;
		color: var(--colour-accent);
	}

	.term-english {
		font-size: 15px;
		color: color-mix(in srgb, var(--colour-text) 75%, transparent);
	}

	.archives {
		margin-top: 28px;
	}

	.archives summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: var(--tap-target);
		cursor: pointer;
		list-style: none;
	}

	.archives summary::-webkit-details-marker {
		display: none;
	}

	.summary-title {
		font-family: var(--font-display);
		font-size: 21px;
		font-weight: var(--weight-display-l);
		letter-spacing: -0.02em;
	}

	.summary-count {
		font-size: var(--text-small);
	}

	.archives p {
		margin: 10px 0 0;
		line-height: 1.55;
	}

	.work {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.attribution,
	.domain {
		font-size: var(--text-small);
	}

	.sources {
		display: grid;
		gap: 12px;
		margin: 14px 0 0;
		padding: 0;
		list-style: none;
	}

	.sources li {
		display: grid;
		gap: 2px;
	}

	.sources a {
		color: var(--colour-accent);
		overflow-wrap: anywhere;
	}

	.after {
		display: grid;
		justify-items: center;
		gap: 8px;
		margin-top: 32px;
	}

	.after-row {
		display: flex;
		gap: 10px;
		width: 100%;
	}

	.after-row > * {
		flex: 1;
	}

	/* A tile not yet found: no name, no story. */
	.closed {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 6px;
		padding-top: var(--space-m);
	}

	.closed h1 {
		font-size: 30px;
	}

	.closed p {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.family-line {
		font-size: var(--text-small);
	}

	.closed .button-primary {
		margin-top: var(--space-m);
	}

	.tile-back {
		display: block;
		width: 96px;
		aspect-ratio: 28 / 38;
		margin-bottom: var(--space-s, 8px);
		border-radius: 12px;
		opacity: 0.55;
		background:
			radial-gradient(80% 60% at 30% 25%, rgb(255 255 255 / 0.14), transparent 60%),
			linear-gradient(150deg, #0e7a52, #075c3d 70%);
		box-shadow: 0 10px 0 -2px #0d6b47;
	}

	@media (prefers-reduced-motion: reduce) {
		.live-tile {
			transition: none;
		}
	}
</style>
