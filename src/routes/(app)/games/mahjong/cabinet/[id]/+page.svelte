<script lang="ts">
	/**
	 * A treasure's story: the tile, its names and how to say it, then the story, its meaning, a
	 * little Mandarin, a moment of reflection, a curiosity, and where it all comes from. Written
	 * once for the Jade Cabinet (jade-cabinet.json) and shown exactly as written: verse keeps its
	 * lines, prose wraps, and every citation waits in "From the archives" at the end.
	 */
	import Icon from '#lib/ui/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let back = $state(false);
</script>

<svelte:head>
	<title>{data.locked ? 'The Jade Cabinet' : data.entry.name.english} · home base</title>
</svelte:head>

<div class="reader">
	<nav class="top" aria-label="Story">
		<a class="button-quiet" href="/games/mahjong"><Icon name="back" size={18} /> Mahjong</a>
	</nav>

	{#if data.locked}
		<div class="closed">
			<span class="tile-back" aria-hidden="true"></span>
			<p class="family-line">{data.family} · {data.rank}</p>
			<h1>Not yet discovered</h1>
			<p>Finish your daily game to discover a treasure.</p>
			<a class="button-primary" href="/games/mahjong">Go to Mahjong</a>
		</div>
	{:else}
		{@const entry = data.entry}
		<article aria-labelledby="treasure-name">
			<header class="head">
				<div class="tile" class:back aria-hidden="true">
					<div class="tile-face">
						<!-- The board's own carved drawing, from the app's faces file. -->
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						{#if data.drawing}{@html data.drawing}{/if}
					</div>
					<div class="tile-reverse"></div>
				</div>
				<button type="button" class="button-quiet turn" onclick={() => (back = !back)}>
					<Icon name="repeat" size={16} />{back ? 'Show the face' : 'Show the back'}
				</button>
				<p class="family-line">
					{entry.tile.family} · {entry.tile.rank} of {entry.tile.familySize}
				</p>
				<h1 id="treasure-name">{entry.name.english}</h1>
				<p class="names">
					<span lang="zh-Hant">{entry.name.chinese}</span> ·
					<span lang="zh-Latn-pinyin">{entry.name.pinyin}</span>
				</p>
				<p class="say">
					Sounds like “{entry.pronunciation.soundsLike}” · {entry.tile.readingMinutes} minute read
				</p>
				<p class="tip">{entry.pronunciation.tip}</p>
			</header>

			<section aria-labelledby="story-title">
				<p class="genre">{entry.story.genre}</p>
				<h2 id="story-title">{entry.story.title}</h2>
				{#each entry.story.introduction as paragraph, i (i)}<p>{paragraph}</p>{/each}
				<figure class="passage">
					<p class="passage-chinese" lang="zh-Hant">{entry.story.passage.chinese}</p>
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
				<p class="reflection">{entry.reflection}</p>
			</section>

			<section aria-labelledby="know-title">
				<h2 id="know-title">Did you know?</h2>
				<p>{entry.didYouKnow}</p>
			</section>

			<details class="archives">
				<summary>{entry.fromTheArchives.heading}</summary>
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
				<a class="button-secondary" href="/games/mahjong#cabinet">View in Cabinet</a>
				<a class="button-quiet" href="/">Back to Today</a>
			</footer>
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
		z-index: 2;
		width: fit-content;
	}

	.top a {
		background: color-mix(in srgb, var(--colour-ground) 60%, transparent);
		-webkit-backdrop-filter: blur(20px) saturate(150%);
		backdrop-filter: blur(20px) saturate(150%);
		border-radius: 999px;
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--colour-text) 12%, transparent);
	}

	.head,
	.closed {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 6px;
		padding-top: var(--space-m);
	}

	/* The tile, drawn flat: ivory with its carving, on a quarter of jade; the back is all jade. */
	.tile {
		position: relative;
		width: 132px;
		aspect-ratio: 28 / 38;
		margin-bottom: 4px;
		transform-style: preserve-3d;
		transition: transform 420ms cubic-bezier(0.3, 0.7, 0.2, 1);
	}

	.tile.back {
		transform: rotateY(180deg);
	}

	.tile-face,
	.tile-reverse,
	.tile-back {
		border-radius: 12px;
		backface-visibility: hidden;
		box-shadow:
			0 10px 0 -2px #0d6b47,
			0 14px 28px -10px rgb(0 0 0 / 0.6);
	}

	.tile-face,
	.tile-reverse {
		position: absolute;
		inset: 0;
	}

	.tile-face {
		display: grid;
		place-items: center;
		background: radial-gradient(120% 90% at 30% 20%, #fbf5e8, #efe2c6);
	}

	.tile-face :global(svg) {
		width: 78%;
		height: auto;
	}

	.tile-reverse,
	.tile-back {
		background:
			radial-gradient(80% 60% at 30% 25%, rgb(255 255 255 / 0.14), transparent 60%),
			linear-gradient(150deg, #0e7a52, #075c3d 70%);
	}

	.tile-reverse {
		transform: rotateY(180deg);
	}

	.tile-back {
		display: block;
		width: 96px;
		aspect-ratio: 28 / 38;
		margin-bottom: var(--space-s, 8px);
		opacity: 0.55;
	}

	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition-duration: 1ms;
		}
	}

	.turn {
		font-size: var(--text-small);
	}

	.family-line,
	.say,
	.genre,
	.attribution,
	.domain {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		font-variant-numeric: tabular-nums;
	}

	h1 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 34px;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	.names {
		margin: 0;
		font-size: 20px;
	}

	.tip {
		margin: 6px 0 0;
		max-width: 34em;
		color: var(--colour-text-muted);
	}

	section {
		margin-top: var(--space-l, 32px);
	}

	h2 {
		margin: 0 0 var(--space-s, 8px);
		font-family: var(--font-display);
		font-size: 22px;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
	}

	.genre {
		margin-bottom: 4px;
		text-transform: none;
	}

	article p {
		line-height: 1.65;
	}

	/* Each paragraph its own, with room between. */
	section p,
	.archives p {
		margin: 0 0 0.9em;
	}

	section p:last-child {
		margin-bottom: 0;
	}

	.passage {
		margin: var(--space-m) 0;
		padding: var(--space-m);
		border-radius: 18px;
		background: color-mix(in srgb, var(--colour-text) 6%, transparent);
	}

	.passage-chinese {
		margin: 0 0 var(--space-s, 8px);
		font-size: 19px;
		line-height: 1.8;
		letter-spacing: 0.04em;
	}

	blockquote {
		margin: 0;
		font-style: italic;
		line-height: 1.7;
	}

	.line {
		display: block;
	}

	.terms {
		display: grid;
		gap: 8px;
		margin: 0 0 var(--space-s, 8px);
		padding: 0;
		list-style: none;
	}

	.terms li {
		display: grid;
		grid-template-columns: minmax(3.5em, auto) minmax(6em, auto) 1fr;
		align-items: baseline;
		gap: 10px;
	}

	.term-chinese {
		font-size: 20px;
	}

	.term-pinyin {
		color: var(--colour-accent);
	}

	.term-english {
		color: var(--colour-text-muted);
	}

	.reflection {
		font-size: 19px;
	}

	.archives {
		margin-top: var(--space-l, 32px);
		padding: var(--space-m);
		border-radius: 18px;
		background: color-mix(in srgb, var(--colour-text) 6%, transparent);
	}

	.archives summary {
		cursor: pointer;
		font-weight: var(--weight-medium, 500);
		min-height: var(--tap-target);
		display: flex;
		align-items: center;
	}

	.work {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: var(--space-s, 8px) 0 0;
	}

	.note {
		color: var(--colour-text-muted);
	}

	.sources {
		display: grid;
		gap: 10px;
		margin: 0;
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
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 10px;
		margin-top: var(--space-l, 32px);
	}

	.closed p {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.closed .button-primary {
		margin-top: var(--space-m);
	}
</style>
