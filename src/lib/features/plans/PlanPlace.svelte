<script lang="ts" module>
	/** Leave-by answers already fetched this visit, so coming back shows it at once. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache, read once per visit
	const routeKept = new Map<string, LeaveBy | null>();

	interface LeaveBy {
		leaveBy: string;
		minutes: number;
	}
</script>

<script lang="ts">
	/**
	 * On a plan: what you can do about where it is, as buttons, then the place itself.
	 *
	 * The buttons are only the ones this plan has (Directions, Call, Menu, Ticket, Website), at
	 * most four in a row, as round tiles with their names under them (the way a contact card's
	 * are). Four are plenty to see at a glance; a fifth (the website) moves into the card.
	 *
	 * On the day, once the drive is worked out (Google Routes, from home), Directions becomes
	 * one wide button that says when to leave. It fades in where the tiles were; nothing jumps.
	 *
	 * The card: the name, the address (opens Google Maps), the hours on the plan's day or, on
	 * the day, whether it's open now, and where the details came from. A plan with only a typed
	 * place gets that and a Google Maps link.
	 */
	import { enhance } from '$app/forms';
	import Icon, { type IconName } from '#lib/ui/Icon.svelte';
	import type { GlyphId } from '#lib/icons/glyphs.js';
	import Sheet from '#lib/ui/Sheet.svelte';
	import { saveForm } from '#lib/ui/save.svelte.js';
	import { formatClock, zonedParts } from '#lib/time.js';
	import type { Plan } from '#lib/types.js';
	import { directionsUrl, hoursOn, mapsUrl, openNow, telUrl } from './place.js';

	interface Props {
		plan: Plan;
		/** The plan's date (household), and today's. */
		day: string;
		today: string;
		/** The drive can be worked out here (Google Routes is set up, or sample mode). */
		leaveByOn: boolean;
		/** You can add or take off a ticket (it's your home's plan). */
		canEdit: boolean;
		ticketMessage?: string | null;
	}

	let { plan, day, today, leaveByOn, canEdit, ticketMessage = null }: Props = $props();

	const place = $derived(plan.place ?? null);
	const onTheDay = $derived(day === today);
	const weekday = $derived(new Date(`${day}T12:00:00Z`).getUTCDay());
	const directions = $derived(directionsUrl(place, plan.location));

	// Leave by: asked for once the page is drawn, only on the day.
	let leave = $state<LeaveBy | null>(null);
	$effect(() => {
		const id = plan.id;
		leave = routeKept.get(id) ?? null;
		if (!leaveByOn || !onTheDay || !place?.address || plan.allDay || routeKept.has(id)) return;
		fetch(`/plans/${id}/route`)
			.then((response) => (response.ok ? response.json() : null))
			.then((body: { leaveBy: string | null; minutes?: number } | null) => {
				const answer = body?.leaveBy ? { leaveBy: body.leaveBy, minutes: body.minutes ?? 0 } : null;
				routeKept.set(id, answer);
				if (plan.id === id) leave = answer;
			})
			.catch(() => {});
	});

	let ticketOpen = $state(false);

	interface Action {
		key: string;
		label: string;
		icon: IconName | GlyphId;
		href?: string;
		onclick?: () => void;
	}
	const actions = $derived.by(() => {
		const all: Action[] = [];
		if (directions && !leave)
			all.push({ key: 'directions', label: 'Directions', icon: 'location', href: directions });
		if (place?.phone)
			all.push({ key: 'call', label: 'Call', icon: 'phone', href: telUrl(place.phone) });
		if (place?.menu) all.push({ key: 'menu', label: 'Menu', icon: 'dinner', href: place.menu });
		if (plan.ticketUrl)
			all.push({ key: 'ticket', label: 'Ticket', icon: 'qr', onclick: () => (ticketOpen = true) });
		if (place?.website)
			all.push({ key: 'website', label: 'Website', icon: 'link', href: place.website });
		return all;
	});
	const shown = $derived(actions.slice(0, 4));
	const websiteInCard = $derived(
		Boolean(place?.website && !shown.some((a) => a.key === 'website'))
	);

	const nowParts = $derived(zonedParts(new Date()));
	const openLine = $derived.by(() => {
		if (!place) return null;
		if (!onTheDay) return hoursOn(place, weekday);
		const open = openNow(place, weekday, nowParts.time);
		if (!open) return null;
		if (open.open) return `Open now · until ${open.until}`;
		return open.opens ? `Opens at ${open.opens}` : 'Closed today';
	});

	const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');
</script>

{#if leave && directions}
	<a class="leave-by" href={directions} target="_blank" rel="noopener noreferrer">
		<span class="leave-icon" aria-hidden="true"><Icon name="car" size={22} /></span>
		<span class="leave-text">
			<span class="leave-when">Leave by {formatClock(new Date(leave.leaveBy))}</span>
			<span class="leave-sub">{leave.minutes} min drive · Opens Google Maps</span>
		</span>
		<Icon name="chevron" size={16} />
	</a>
{/if}

{#if shown.length}
	<ul class="actions" style:--count={shown.length}>
		{#each shown as action (action.key)}
			<li>
				{#if action.href}
					<a
						class="action"
						href={action.href}
						target={action.href.startsWith('tel:') ? undefined : '_blank'}
						rel="noopener noreferrer"
					>
						<span class="action-tile"><Icon name={action.icon} size={22} /></span>
						{action.label}
					</a>
				{:else}
					<button class="action" type="button" onclick={action.onclick}>
						<span class="action-tile"><Icon name={action.icon} size={22} /></span>
						{action.label}
					</button>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if place}
	<section class="place" aria-labelledby="where-heading">
		<h2 id="where-heading" class="caption-label">Where</h2>
		<p class="place-name">{place.name}</p>
		{#if place.address}
			<a class="place-address" href={mapsUrl(place)} target="_blank" rel="noopener noreferrer">
				{place.address}
			</a>
		{/if}
		{#if openLine}
			<p class="place-hours" class:open={openLine.startsWith('Open now')}>
				<Icon name="clock" size={16} />{openLine}
			</p>
		{/if}
		{#if websiteInCard && place.website}
			<a class="place-link" href={place.website} target="_blank" rel="noopener noreferrer">
				{host(place.website)}
			</a>
		{/if}
		{#if place.source}<p class="place-source">Found on {place.source}</p>{/if}
		{#if place.point}
			<p class="place-source">
				Map pin ©
				<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"
					>OpenStreetMap contributors</a
				>
			</p>
		{/if}
	</section>
{:else if plan.location}
	<section class="place" aria-labelledby="where-heading">
		<h2 id="where-heading" class="caption-label">Where</h2>
		<p class="place-name plain">{plan.location}</p>
		<a
			class="place-link"
			href={mapsUrl(null, plan.location)}
			target="_blank"
			rel="noopener noreferrer"
		>
			Open in Google Maps
		</a>
	</section>
{/if}

{#if canEdit && !plan.ticketUrl}
	<form
		class="ticket-add"
		method="POST"
		action="?/ticketAdd"
		enctype="multipart/form-data"
		use:enhance={saveForm}
	>
		<label class="ticket-pick">
			<Icon name="qr" size={18} /> Keep a ticket here
			<input
				class="hidden-input"
				type="file"
				name="ticket"
				accept="image/jpeg,image/png,image/webp"
				onchange={(event) => event.currentTarget.form?.requestSubmit()}
			/>
		</label>
		{#if ticketMessage}<span class="field-error">{ticketMessage}</span>{/if}
	</form>
{/if}

{#if plan.ticketUrl}
	<Sheet open={ticketOpen} title="Ticket" onclose={() => (ticketOpen = false)}>
		<div class="ticket">
			<img src={plan.ticketUrl} alt="The ticket for {plan.title}" />
			<p class="ticket-note">Turn your brightness up for the scanner.</p>
			{#if canEdit}
				<form method="POST" action="?/ticketRemove" use:enhance={saveForm}>
					<button class="button-quiet remove" onclick={() => (ticketOpen = false)}>
						Take the ticket off
					</button>
				</form>
			{/if}
		</div>
	</Sheet>
{/if}

<style>
	.leave-by {
		display: flex;
		align-items: center;
		gap: 14px;
		min-height: 68px;
		padding: 12px 16px 12px 12px;
		border-radius: var(--radius-field);
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		text-decoration: none;
		animation: arrive var(--duration-settle) var(--ease-out) both;
		transition: transform var(--duration-press) var(--ease-out);
	}

	.leave-by:active {
		transform: scale(0.98);
		background: var(--colour-accent-pressed);
	}

	.leave-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 44px;
		height: 44px;
		border-radius: 14px;
		background: rgb(255 255 255 / 0.18);
	}

	.leave-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.leave-when {
		font-size: 1.1765rem;
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
	}

	.leave-sub {
		font-size: var(--text-caption);
		opacity: 0.85;
	}

	.actions {
		display: grid;
		grid-template-columns: repeat(var(--count), minmax(0, 1fr));
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.action {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		width: 100%;
		padding: 12px 4px 10px;
		border: 0;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		font: inherit;
		font-size: var(--text-caption);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
		text-decoration: none;
		cursor: pointer;
		animation: arrive var(--duration-settle) var(--ease-out) both;
		transition:
			transform var(--duration-press) var(--ease-out),
			background-color var(--duration-press) var(--ease-out);
	}

	.action:active {
		transform: scale(0.96);
		background: var(--colour-press);
	}

	.action-tile {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
	}

	@keyframes arrive {
		from {
			opacity: 0;
		}
	}

	.place {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 0 4px;
	}

	.place .caption-label {
		margin-bottom: 6px;
	}

	.place-name {
		font-weight: var(--weight-strong);
	}

	.place-name.plain {
		font-weight: var(--weight-regular);
	}

	.place-address {
		align-self: flex-start;
		color: var(--colour-text);
		text-decoration: underline;
		text-decoration-color: var(--colour-separator-strong);
		text-underline-offset: 3px;
		overflow-wrap: anywhere;
	}

	.place-hours {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 6px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.place-hours.open {
		color: var(--colour-veg);
	}

	.place-link {
		align-self: flex-start;
		margin-top: 6px;
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
		text-decoration: none;
	}

	.place-source {
		margin-top: 6px;
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
	}

	.ticket-add {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 0 4px;
	}

	.ticket-pick {
		position: relative;
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		gap: 8px;
		min-height: var(--tap-target);
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
		cursor: pointer;
	}

	.ticket {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-m);
	}

	.ticket img {
		display: block;
		max-width: 100%;
		max-height: 70dvh;
		border-radius: 12px;
		background: #fff;
	}

	.ticket-note {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.remove {
		color: var(--colour-danger);
	}

	@media (prefers-reduced-motion: reduce) {
		.leave-by:active,
		.action:active {
			transform: none;
		}
	}
</style>
