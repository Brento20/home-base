<script lang="ts">
	/**
	 * Bin Chicken's card in Today's row: the same glass, size and shape as every other card, with
	 * the place's stamp where other cards have their drawing, and one action for where your day is
	 * at: play, have another go, pick tomorrow's place, or see the scores. The words are day.ts's
	 * (cardWords), shared with the compact list.
	 */
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import '#lib/styles/paper.css';
	import { cardWords, type Day } from './day.js';
	import { PLACES } from './places.js';

	interface Props {
		day: Day;
		me: string;
		nameOf: (id: string) => string;
		highlighted?: boolean;
		label?: string;
	}
	let { day, me, nameOf, highlighted = false, label }: Props = $props();

	const words = $derived(cardWords(day, me, nameOf));
</script>

<div class="picnic-card" class:highlighted>
	<GlassSurface radius={28} squish lit />
	<a
		class="cover"
		href="/games/bin-chicken"
		aria-label="{label ?? 'Bin Chicken'}: {words.title}. {words.line}"
	></a>
	<div class="body">
		<span class="stamp" aria-hidden="true">
			<span class="paper-perforated">
				<img src="/binchicken/stamps/{day.place}.webp" alt="" width="246" height="306" />
			</span>
		</span>
		<span class="when caption-label">Bin Chicken · {PLACES[day.place].name}</span>
		<span class="title">{words.title}</span>
		<span class="footer">
			<span class="who">{words.line}</span>
			<span class="go">{words.action} <Icon name="chevron" size={16} /></span>
		</span>
	</div>
</div>

<style>
	.picnic-card {
		--highlight-speed: 450ms;
		position: relative;
		height: 100%;
		border-radius: var(--radius-card);
		-webkit-touch-callout: none;
	}

	.cover {
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
	}

	.body {
		position: relative;
		z-index: 2;
		pointer-events: none;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 18px 22px 16px;
		box-sizing: border-box;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 70%);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--highlight-speed) var(--ease-out);
		pointer-events: none;
	}

	.highlighted .body::before {
		opacity: 1;
	}

	.stamp {
		position: absolute;
		top: 16px;
		right: 20px;
		rotate: 5deg;
		filter: drop-shadow(0 5px 8px rgb(0 0 0 / 0.28));
	}

	.stamp img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.when {
		/* Clear of the stamp. */
		padding-right: 72px;
		transition: color var(--highlight-speed) var(--ease-out);
	}

	.highlighted .when {
		color: var(--colour-accent);
	}

	.title {
		margin-top: 10px;
		padding-right: 72px;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		text-wrap: balance;
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-top: auto;
		padding-top: 12px;
		min-height: var(--tap-target);
	}

	.who {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.go {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 2px;
		font-size: var(--text-small);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
	}
</style>
