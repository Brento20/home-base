<script lang="ts">
	/**
	 * Bin Chicken's card in Today's row: the same glass, size and shape as every other card, with
	 * the place's stamp where other cards have their drawing, and one action for where your day is
	 * at: play, have another go, pick tomorrow's place, or see the scores. The words are day.ts's
	 * (cardWords), shared with the compact list.
	 */
	import TodayCard from '#lib/features/today/TodayCard.svelte';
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

<TodayCard
	kind="picnic-card"
	href="/games/bin-chicken"
	label="{label ?? 'Bin Chicken'}: {words.title}. {words.line}"
	clear="72px"
	action={words.action}
	{highlighted}
	balanced
>
	{#snippet corner()}
		<span class="stamp" aria-hidden="true">
			<span class="paper-perforated">
				<img src="/binchicken/stamps/{day.place}.webp" alt="" width="369" height="459" />
			</span>
		</span>
	{/snippet}
	{#snippet eyebrow()}Bin Chicken · {PLACES[day.place].name}{/snippet}
	{#snippet title()}{words.title}{/snippet}
	{#snippet note()}<span class="line">{words.line}</span>{/snippet}
</TodayCard>

<style>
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

	.line {
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
