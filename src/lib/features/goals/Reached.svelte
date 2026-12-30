<script lang="ts">
	/**
	 * Getting there: painting the Daruma's second eye. It isn't a delete, so it's one tap, and it
	 * can be taken back.
	 */
	import { enhance } from '$app/forms';
	import { save } from '#lib/ui/save.svelte.js';
	import type { Goal } from './goal.js';

	interface Props {
		goal: Goal;
		/** Paints the eye on the page straight away. */
		onpaint(eyes: 1 | 2 | null): void;
	}

	let { goal, onpaint }: Props = $props();
	const saving = save({
		start: ({ formData }) => {
			const reached = formData.get('reached') === 'yes';
			onpaint(reached ? 2 : 1);
			// Up to the doll, to see it done.
			if (reached) {
				const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
				scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
			}
		},
		after: () => onpaint(null)
	});
</script>

<section aria-labelledby={goal.reachedOn ? undefined : 'reached-heading'}>
	{#if goal.reachedOn && goal.treat}<p>Now for the good bit: {goal.treat}</p>{/if}
	{#if !goal.reachedOn}
		<h2 id="reached-heading" class="section-label section-heading">Got there?</h2>
		<p>Whenever you’d say you’ve done it. Weeks and ticks don’t decide.</p>
	{/if}
	<form method="POST" action="?/reach" use:enhance={saving.enhance}>
		<input type="hidden" name="goalId" value={goal.id} />
		<input type="hidden" name="reached" value={goal.reachedOn ? 'no' : 'yes'} />
		<button
			class={goal.reachedOn ? 'button-quiet' : 'button-secondary'}
			data-haptic
			disabled={saving.busy}
			>{goal.reachedOn ? 'Not there yet? Take the eye back' : 'Paint the second eye'}</button
		>
	</form>
</section>

<style>
	p {
		margin: 0 0 var(--space-m);
		color: var(--colour-text-muted);
	}

	form {
		margin: 0;
	}
</style>
