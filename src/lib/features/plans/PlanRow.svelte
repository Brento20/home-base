<script lang="ts">
	/** One plan in the Plans list, as a tappable glass card that opens its summary. */
	import { arrive, changed, leave } from '#lib/ui/motion.js';
	import type { Plan } from '#lib/types.js';
	import { describePlanTime } from './describe.js';
	import { responseLabel } from './plan-guests.js';
	import EntryCard from './EntryCard.svelte';
	import { vibeInfo } from './vibes.js';

	interface Props {
		plan: Plan;
		/** Earlier today and already over. */
		past?: boolean;
	}

	let { plan, past = false }: Props = $props();

	// Another home's plan says who invited you and your answer; your own shows where and notes.
	const hiddenForMe = $derived(Boolean(plan.surprise?.hidden && !plan.surprise.mine));
	const detail = $derived(
		hiddenForMe
			? plan.surprise?.hint
			: plan.invitedBy
				? `${plan.invitedBy.name} invited you · ${responseLabel(plan.myResponse)}`
				: [plan.location, plan.notes.split('\n')[0]].filter(Boolean).join(' · ')
	);
	const look = $derived(hiddenForMe ? 'surprise' : (plan.vibe ?? null));
	const icon = $derived(
		hiddenForMe || (plan.surprise?.hidden && plan.surprise.mine)
			? 'gift'
			: vibeInfo(plan.vibe)?.icon
	);
</script>

<li
	in:arrive
	out:leave
	use:changed={`${plan.title}|${plan.startsAt}|${plan.location}|${plan.notes}|${plan.myResponse}`}
>
	<EntryCard
		href="/plans/{plan.id}"
		when={describePlanTime(plan)}
		title={plan.title}
		detail={detail || undefined}
		source={plan.calendar && !plan.calendar.homeBase ? plan.calendar : null}
		{past}
		vibe={look}
		{icon}
	/>
</li>

<style>
	li {
		list-style: none;
	}
</style>
