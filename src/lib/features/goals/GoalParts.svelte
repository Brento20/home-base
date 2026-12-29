<script lang="ts">
	/**
	 * A goal's parts, to tick off as they're done. The one they're on says so, and the goal's step
	 * follows it. No count and no dates: it's a map, not a scoreboard. Below, the ways to add to the
	 * goal that suit it: breaking it down, what it needs, and keeping track of it.
	 */
	import { enhance } from '$app/forms';
	import Icon from '#lib/ui/Icon.svelte';
	import { SaveEach } from '#lib/ui/save.svelte.js';
	import { gearLine, needsGear } from './gear.js';
	import type { Goal } from './goal.js';
	import { isSaving, nowPart, suggestedParts } from './parts.js';

	let { goal }: { goal: Goal } = $props();
	/** A page kept on the phone from before parts existed has none. */
	const parts = $derived(goal.parts ?? []);
	const gear = $derived(goal.gear ?? []);
	const now = $derived(nowPart(parts));
	const offerParts = $derived(!parts.length && suggestedParts(goal.title).length > 0);
	const offerGear = $derived(gear.length > 0 || needsGear(goal.title));
	/** Ticked the moment it's tapped. One at a time: each save moves the step on from the last. */
	const saving = new SaveEach({ optimistic: ({ formData }) => formData.get('done') === 'yes' });
	const isDone = (index: number) => saving.pending(String(index)) ?? Boolean(parts[index].doneOn);
</script>

{#if parts.length}
	<section aria-labelledby="parts-heading">
		<h2 id="parts-heading" class="section-label section-heading">One part at a time</h2>
		<ul class="grouped">
			{#each parts as part, index (index)}
				<li>
					<form method="POST" action="?/part" use:enhance={saving.for(String(index))}>
						<input type="hidden" name="goalId" value={goal.id} />
						<input type="hidden" name="index" value={index} />
						<input type="hidden" name="title" value={part.title} />
						<input type="hidden" name="done" value={part.doneOn ? 'no' : 'yes'} />
						<button
							class="grouped-row"
							class:done={isDone(index)}
							aria-pressed={isDone(index)}
							disabled={saving.anyBusy}
						>
							<span class="ring" class:now={index === now}
								>{#if isDone(index)}<Icon name="check" size={14} />{/if}</span
							>
							<span class="grouped-label"
								>{part.title}{#if index === now}<span class="grouped-sub">You’re here</span
									>{/if}</span
							>
						</button>
					</form>
				</li>
			{/each}
		</ul>
		{#if now === -1}
			<p>That’s every part. If you reckon you’re there, paint the second eye.</p>
		{:else if isSaving(parts[now]) && !goal.potCents && !offerGear}
			<a class="button-quiet" href="/goal/edit?year={goal.year}&open=money">Start a savings pot</a>
		{/if}
	</section>
{/if}

{#if offerParts || offerGear || !goal.measure}
	<ul class="grouped">
		{#if offerParts}
			<li>
				<a class="grouped-row" href="/goal/edit?year={goal.year}&open=parts">
					<span class="grouped-label"
						>Break it down<span class="grouped-sub">A few parts, one at a time</span></span
					>
					<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/if}
		{#if offerGear}
			<li>
				<a class="grouped-row" href="/goal/gear?year={goal.year}">
					<span class="grouped-label"
						>What you’ll need<span class="grouped-sub">{gearLine(gear)}</span></span
					>
					<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/if}
		{#if !goal.measure}
			<li>
				<a class="grouped-row" href="/goal/measure?year={goal.year}">
					<span class="grouped-label"
						>Measure it<span class="grouped-sub">A number or a feeling, if that helps</span></span
					>
					<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/if}
	</ul>
{/if}

<style>
	form {
		margin: 0;
	}

	.ring {
		flex: none;
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1.5px var(--colour-separator-strong);
	}

	.ring.now {
		box-shadow: inset 0 0 0 2px var(--colour-accent);
	}

	.done .ring {
		background: var(--colour-accent);
		box-shadow: none;
		color: var(--colour-on-accent);
	}

	.done .grouped-label {
		color: var(--colour-text-muted);
	}

	p {
		margin: var(--space-m) 0 0;
		color: var(--colour-text-muted);
	}
</style>
