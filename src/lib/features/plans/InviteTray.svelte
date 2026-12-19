<script lang="ts">
	/**
	 * "From the invite": what a screenshot or link said beyond the plan itself, each a switch
	 * (on to start, as you'd expect), saved with the plan by the same Lock it in. Nothing here
	 * is a new screen or another step: leave it as it is and it's all kept, switch any off and
	 * it isn't. Only shown when the invite had something.
	 *
	 * The rows arrive one after another (40ms apart) as the tray opens, so it reads as a short
	 * list being handed over rather than a block appearing. Reduce Motion: a fade.
	 */
	import { formatDayLabel, formatTimeOfDay } from '#lib/time.js';
	import Icon from '#lib/ui/Icon.svelte';
	import type { InviteExtras, PlanFormValues } from './plan-input.js';

	interface Props {
		extras: InviteExtras;
		more: PlanFormValues[];
		/** The ticket's screenshot, when it was one. */
		ticket: string | null;
		/** The plan's a surprise: the bring list isn't offered (everyone would see it). */
		surprise: boolean;
	}

	let { extras, more, ticket, surprise }: Props = $props();

	let bringOn = $state(true);

	const when = (plan: PlanFormValues) =>
		[formatDayLabel(plan.date), plan.allDay ? '' : formatTimeOfDay(plan.startTime)]
			.filter(Boolean)
			.join(', ');

	const listed = (items: string[]) =>
		items.length <= 2
			? items.join(' and ')
			: `${items.slice(0, 2).join(', ')} and ${items.length - 2} more`;

	const replyDay = $derived.by(() => {
		const day = extras.replyBy ? formatDayLabel(extras.replyBy) : '';
		return day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : day;
	});

	const showBring = $derived(extras.bring.length > 0 && !surprise);
	const any = $derived(
		Boolean(extras.replyBy) ||
			extras.notes.length > 0 ||
			showBring ||
			Boolean(ticket) ||
			more.length > 0
	);
</script>

{#if any}
	<section class="tray" aria-labelledby="invite-tray-title">
		<h2 class="group-title" id="invite-tray-title">From the invite</h2>
		<ul class="grouped">
			{#each more as plan, index (index)}
				<li style:--row={index}>
					<label class="grouped-row switch-row">
						<span class="grouped-label">
							Also add “{plan.title}”
							<span class="grouped-sub">{when(plan)}</span>
						</span>
						<input
							class="hidden-input"
							type="checkbox"
							role="switch"
							name="morePlan"
							value={JSON.stringify(plan)}
							defaultChecked
						/>
						<span class="switch" aria-hidden="true"></span>
					</label>
				</li>
			{/each}
			{#if extras.replyBy}
				<li style:--row={more.length}>
					<label class="grouped-row switch-row">
						<span class="grouped-label">
							Remind me to reply
							<span class="grouped-sub">By {replyDay}, on your list</span>
						</span>
						<input
							class="hidden-input"
							type="checkbox"
							role="switch"
							name="replyBy"
							value={extras.replyBy}
							defaultChecked
						/>
						<span class="switch" aria-hidden="true"></span>
					</label>
				</li>
			{/if}
			{#each extras.notes as note, index (note)}
				<li style:--row={more.length + 1 + index}>
					<label class="grouped-row switch-row">
						<span class="grouped-label">
							Add to notes
							<span class="grouped-sub">{note}</span>
						</span>
						<input
							class="hidden-input"
							type="checkbox"
							role="switch"
							name="inviteNote"
							value={note}
							defaultChecked
						/>
						<span class="switch" aria-hidden="true"></span>
					</label>
				</li>
			{/each}
			{#if showBring}
				<li style:--row={more.length + 1 + extras.notes.length}>
					<label class="grouped-row switch-row">
						<span class="grouped-label">
							You’re bringing
							<span class="grouped-sub">{listed(extras.bring)}, on the plan’s list</span>
						</span>
						<input class="hidden-input" type="checkbox" role="switch" bind:checked={bringOn} />
						<span class="switch" aria-hidden="true"></span>
					</label>
					{#if bringOn}
						{#each extras.bring as item (item)}<input
								type="hidden"
								name="bring"
								value={item}
							/>{/each}
					{/if}
				</li>
			{/if}
			{#if ticket}
				<li style:--row={more.length + 2 + extras.notes.length}>
					<label class="grouped-row switch-row">
						<span class="ticket-thumb" aria-hidden="true">
							<img src={ticket} alt="" />
						</span>
						<span class="grouped-label">
							Keep it as your ticket
							<span class="grouped-sub">Tap Ticket on the plan at the door</span>
						</span>
						<input
							class="hidden-input"
							type="checkbox"
							role="switch"
							name="ticketData"
							value={ticket}
							defaultChecked
						/>
						<span class="switch" aria-hidden="true"></span>
					</label>
				</li>
			{/if}
		</ul>
		<p class="group-note"><Icon name="sparkle" size={14} /> Read from the invite. Worth a check.</p>
	</section>
{/if}

<style>
	.tray {
		animation: open var(--duration-settle) var(--ease-out) both;
	}

	.tray li {
		animation: open var(--duration-settle) var(--ease-out) both;
		animation-delay: calc(80ms + var(--row, 0) * 40ms);
	}

	@keyframes open {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}

	.ticket-thumb {
		flex: none;
		width: 30px;
		height: 40px;
		overflow: hidden;
		border-radius: 6px;
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
	}

	.ticket-thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.group-note {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	@media (prefers-reduced-motion: reduce) {
		.tray,
		.tray li {
			animation-name: fade;
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}
</style>
