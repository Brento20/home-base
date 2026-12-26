<script lang="ts" module>
	/** Weather lines already fetched, so a plan revisited shows its line at once. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache, read once per visit
	const weatherKept = new Map<string, string | null>();
</script>

<script lang="ts">
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import {
		describePlanTime,
		describeReveal,
		describeTimeLeft,
		planDay
	} from '#lib/features/plans/describe.js';
	import BringList from '#lib/features/plans/BringList.svelte';
	import PlanPlace from '#lib/features/plans/PlanPlace.svelte';
	import TaskRow from '#lib/features/tasks/TaskRow.svelte';
	import { listNames } from '#lib/features/plans/plan-guests.js';
	import { useVibe } from '#lib/features/plans/use-vibe.svelte.js';
	import { vibeInfo } from '#lib/features/plans/vibes.js';
	import { onMount } from 'svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import LinkedText from '#lib/features/plans/LinkedText.svelte';
	import { describeGuests } from '#lib/features/plans/plan-guests.js';
	import { plansPlace } from '#lib/features/plans/plans-place.js';
	import { afterNavigate } from '$app/navigation';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import { planIcon } from '#lib/icons/meaning.js';
	import Avatar from '#lib/ui/Avatar.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import { enhance } from '$app/forms';
	import { saveForm } from '#lib/ui/save.svelte.js';
	import Icon from '#lib/ui/Icon.svelte';
	import { CALENDAR_KEPT } from '#lib/copy/voice.js';
	import { daysBetween, describeDaysAway, formatLongDate, zonedParts } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Back to Plans as you left it: the step back when you came from there, or its last place.
	let fromPlans = $state(false);
	afterNavigate(({ from }) => (fromPlans = from?.url.pathname === '/plans'));
	function back(event: MouseEvent) {
		if (!fromPlans || event.metaKey || event.ctrlKey || event.shiftKey) return;
		event.preventDefault();
		history.back();
	}

	const plan = $derived(data.plan);
	const day = $derived(planDay(plan));
	const daysAway = $derived(describeDaysAway(day, data.today));
	const vibe = $derived(vibeInfo(plan.vibe));
	const motif = $derived(vibe?.icon ?? planIcon(plan));

	// Surprises. Until it's revealed, whoever it's for sees a mystery; once its time comes they
	// unwrap it (the one moment here that's allowed to take its time). Its planner sees it all.
	const surprise = $derived(plan.surprise ?? null);
	let now = $state(new Date());
	onMount(() => {
		const clock = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(clock);
	});
	const due = $derived(Boolean(surprise?.revealAt && new Date(surprise.revealAt) <= now));
	const hiddenForMe = $derived(Boolean(surprise?.hidden && !surprise.mine));
	const plannedByMe = $derived(Boolean(surprise?.hidden && surprise.mine));
	const readyToUnwrap = $derived(
		Boolean(surprise && !surprise.mine && !surprise.unwrapped && (!surprise.hidden || due))
	);
	const mystery = $derived(hiddenForMe && !readyToUnwrap);
	const planner = $derived(
		data.household.members.find((person) => person.id === surprise?.by) ?? null
	);
	const forWhom = $derived(
		listNames(
			data.household.members
				.filter((person) => person.id !== data.me.id)
				.map((person) => person.displayName)
		)
	);
	let justUnwrapped = $state(false);
	const unwrapping = save({ start: () => void (justUnwrapped = true) });
	const revealing = save();

	// The whole screen wears the plan's vibe (a surprise its own, so it gives nothing away).
	useVibe(() => (hiddenForMe || readyToUnwrap ? 'surprise' : (plan.vibe ?? null)));

	// The weather for its time and place, within a week: asked for once the page is drawn.
	let weather = $state<string | null>(null);
	$effect(() => {
		const id = plan.id;
		const away = daysAway === null ? -1 : daysBetween(data.today, day);
		weather = weatherKept.get(id) ?? null;
		if (hiddenForMe || away < 0 || away > 6) return;
		fetch(`/plans/${id}/weather`)
			.then((response) => (response.ok ? response.json() : null))
			.then((body: { line: string | null } | null) => {
				if (!body) return;
				weatherKept.set(id, body.line);
				if (plan.id === id) weather = body.line;
			})
			.catch(() => {});
	});
	const weatherIcon = $derived(
		weather?.includes('umbrella')
			? 'umbrella'
			: weather?.startsWith('Storm')
				? 'storm'
				: !plan.allDay && zonedParts(new Date(plan.startsAt)).time >= '19:00'
					? 'moon'
					: 'sun'
	);

	const showPhoto = $derived(Boolean(plan.photoUrl && !mystery && !readyToUnwrap));
	// The photo fades in as it arrives rather than popping in.
	let photoReady = $state(false);
	const photoLoaded = (image: HTMLImageElement) => {
		if (image.complete) photoReady = true;
	};

	const linkHost = $derived(plan.link ? new URL(plan.link.url).hostname.replace(/^www\./, '') : '');
	const showBring = $derived(
		!surprise?.hidden &&
			(plan.vibe === 'party' || data.bring.length > 0 || (plan.guestHomes?.length ?? 0) > 0)
	);
	const guests = $derived(data.guests);
	const summary = $derived(describeGuests(guests));
	// Grouped by home, the plan's own home first (the database orders them that way).
	const homes = $derived(
		guests.reduce<{ name: string; host: boolean; people: typeof guests }[]>((groups, guest) => {
			const group = groups.find((each) => each.name === guest.home);
			if (group) group.people.push(guest);
			else groups.push({ name: guest.home, host: guest.isHostHome, people: [guest] });
			return groups;
		}, [])
	);
	const people = $derived([
		...data.household.members,
		...guests
			.filter((guest) => !data.household.members.some((member) => member.id === guest.id))
			.map((guest) => ({
				id: guest.id,
				displayName: guest.name,
				initials: guest.initials,
				accentColour: guest.colour,
				avatarUrl: guest.avatarUrl
			}))
	]);
	const hasGuests = $derived(Boolean(plan.invitedBy) || (plan.guestHomes?.length ?? 0) > 0);
	const status = (response: string | null) =>
		response === 'going' ? 'Going' : response === 'not_going' ? 'Not going' : 'Hasn’t replied';
	// Your home's own plan (not another home's, nor a repeating calendar event): a ticket can go on it.
	const canEdit = $derived(!plan.invitedBy && !plan.calendar?.repeats && !hiddenForMe);
	const openTasks = $derived(data.tasks.filter((task) => !task.completedAt));
	const doneTasks = $derived(data.tasks.filter((task) => task.completedAt));
</script>

<svelte:head>
	<title>{plan.title} · home base</title>
</svelte:head>

<div class="top" class:has-photo={showPhoto}>
	{#if showPhoto && plan.photoUrl}
		<div class="photo" class:ready={photoReady}>
			<img
				src={plan.photoUrl}
				alt=""
				decoding="async"
				onload={() => (photoReady = true)}
				{@attach photoLoaded}
			/>
		</div>
	{/if}
	<PageHeader
		back={{ href: plansPlace.get(), name: 'Plans', onclick: back }}
		overPicture={Boolean(showPhoto)}
	>
		{#snippet trailing()}
			{#if !plan.invitedBy && !plan.calendar?.repeats && !hiddenForMe}<a
					class="button-edit"
					href="/plans/{plan.id}/edit">Edit</a
				>{/if}
		{/snippet}
	</PageHeader>
</div>

{#if plannedByMe && surprise}
	<div class="surprise-banner">
		<Icon name="gift" size={22} />
		<p class="banner-text">
			A surprise for {forWhom}
			<span class="banner-sub"
				>{surprise.revealAt
					? `Reveals itself ${describeReveal(surprise.revealAt, data.today)}`
					: 'Only you can see it'}</span
			>
		</p>
		<form method="POST" action="?/reveal" use:enhance={revealing.enhance}>
			<button class="reveal-now" disabled={revealing.busy}
				>{revealing.busy ? 'Revealing…' : 'Reveal now'}</button
			>
		</form>
	</div>
{/if}

{#if readyToUnwrap}
	<section
		class="mystery-card unwrap"
		class:opening={justUnwrapped}
		aria-labelledby="unwrap-heading"
	>
		<GlassSurface radius={28} lit />
		<div class="mystery-body">
			<span class="gift"><IconEtching icon="gift" /></span>
			<p class="from">A surprise from {planner?.displayName ?? 'someone'}</p>
			<h1 id="unwrap-heading">It’s time</h1>
			<p class="mystery-when">{formatLongDate(day, data.today)}, {describePlanTime(plan)}</p>
			<form method="POST" action="?/unwrap" use:enhance={unwrapping.enhance}>
				<button class="unwrap-button" disabled={unwrapping.busy}
					>{unwrapping.busy ? 'Unwrapping…' : 'Unwrap it'}</button
				>
			</form>
		</div>
	</section>
{:else if mystery && surprise}
	<article class="summary">
		<section class="mystery-card" aria-labelledby="mystery-heading">
			<GlassSurface radius={28} lit />
			<div class="mystery-body">
				<span class="gift"><IconEtching icon="gift" /></span>
				<p class="from">A surprise from {planner?.displayName ?? 'someone'}</p>
				<h1 id="mystery-heading">Something’s planned</h1>
				<p class="mystery-when">{formatLongDate(day, data.today)}<br />{describePlanTime(plan)}</p>
				{#if surprise.hint}
					<p class="hint"><span class="hint-label">The hint</span>{surprise.hint}</p>
				{/if}
			</div>
		</section>
		{#if surprise.revealAt}
			<p class="reveal-line">
				<Icon name="clock" size={20} />
				<span
					>All is revealed {describeReveal(
						surprise.revealAt,
						data.today
					)}{#if describeTimeLeft(surprise.revealAt, now)}<span class="time-left"
							>{describeTimeLeft(surprise.revealAt, now)}</span
						>{/if}</span
				>
			</p>
		{/if}
		{#if plan.calendar}
			<p class="calendar-note">
				<Icon name="calendar" size={18} /> Shows as “Surprise” in the calendar too
			</p>
		{/if}
	</article>
{:else}
	<article class="summary" class:arriving={justUnwrapped}>
		<header class="hero">
			<GlassSurface radius={28} lit />
			<div class="hero-body">
				{#if motif}<span class="motif"><IconEtching icon={motif} /></span>{/if}
				{#if vibe || daysAway}<p class="days-away" class:vibed={vibe}>
						{[vibe?.name, daysAway].filter(Boolean).join(' · ')}
					</p>{/if}
				<h1>{plan.title}</h1>
				<p class="when">
					<span>{formatLongDate(day, data.today)}</span>
					<span class="time">{describePlanTime(plan)}</span>
				</p>
				{#if weather}<p class="weather">
						<Icon name={weatherIcon} size={18} />{weather}
					</p>{/if}
			</div>
		</header>

		<PlanPlace
			{plan}
			{day}
			today={data.today}
			leaveByOn={data.leaveBy}
			{canEdit}
			ticketMessage={form && 'ticketMessage' in form ? form.ticketMessage : null}
		/>

		{#if data.tasks.length}
			<section class="plan-tasks" aria-labelledby="plan-tasks-heading">
				<h2 id="plan-tasks-heading" class="detail-label caption-label">To do</h2>
				{#if openTasks.length}
					<ul class="task-rows">
						{#each openTasks as task (task.id)}
							<TaskRow
								{task}
								people={data.household.members}
								today={data.today}
								action="?/taskDone"
								openHref="/lists/tasks/{task.id}"
							/>
						{/each}
					</ul>
				{/if}
				{#each doneTasks as task (task.id)}
					<p class="task-done">
						<Icon name="check" size={16} /><span>{task.title}</span>
						<span class="task-done-note">Done</span>
					</p>
				{/each}
			</section>
		{/if}

		{#if plan.link}
			<a class="link-card" href={plan.link.url} target="_blank" rel="noopener noreferrer">
				<span class="link-tile"><Icon name="link" size={20} /></span>
				<span class="link-text">
					<span class="link-title one-line">{plan.link.title ?? linkHost}</span>
					{#if plan.link.title}<span class="link-host one-line">{linkHost}</span>{/if}
				</span>
				<Icon name="chevron" size={16} />
			</a>
		{/if}

		{#if plan.calendar && !(plan.calendar.homeBase && !plan.calendar.repeats)}
			<p class="from-calendar">
				<span class="calendar-dot" style:--dot={plan.calendar.colour ?? 'var(--colour-text-faint)'}
				></span>
				<span
					>{plan.calendar.name}{plan.calendar.onlyYou ? ' · Only you' : ''}{plan.calendar.repeats
						? ' · Repeats, edit in Calendar'
						: ''}</span
				>
			</p>
		{/if}

		{#if plan.calendar?.replaced}
			<p class="calendar-note">
				<Icon name="calendar" size={18} />
				{CALENDAR_KEPT[plan.calendar.replaced]}
			</p>
		{/if}

		{#if plan.invitedBy}
			<p class="invited-by">
				<strong>{plan.invitedBy.name}</strong> invited your home{plan.invitedBy.home
					? ` to ${plan.invitedBy.home}’s plan`
					: ''}.
			</p>
		{/if}

		{#if hasGuests}
			<section class="guests" aria-labelledby="guests-heading">
				<h2 id="guests-heading" class="detail-label caption-label">Who’s going</h2>
				{#each summary as line (line)}<p class="summary-line">{line}</p>{/each}

				<form class="answer" method="POST" action="?/respond" use:enhance={saveForm}>
					<span class="answer-label">Are you going?</span>
					<div class="answer-buttons">
						<button
							class="answer-button"
							class:chosen={plan.myResponse === 'going'}
							name="answer"
							value="going"
							aria-pressed={plan.myResponse === 'going'}>Going</button
						>
						<button
							class="answer-button"
							class:chosen={plan.myResponse === 'not_going'}
							name="answer"
							value="not_going"
							aria-pressed={plan.myResponse === 'not_going'}>Not going</button
						>
					</div>
				</form>

				{#each homes as home (home.name)}
					<div class="home-row">
						<h3 class="group-title home-title">
							{home.name}{home.host ? (plan.invitedBy ? ' · their plan' : ' · your plan') : ''}
						</h3>
						{#if !plan.invitedBy && !home.host}
							<form method="POST" action="?/uninvite" use:enhance={saveForm}>
								<input
									type="hidden"
									name="home"
									value={plan.guestHomes?.find((each) => each.name === home.name)?.id}
								/>
								<button class="button-quiet uninvite">Uninvite</button>
							</form>
						{/if}
					</div>
					<ul class="grouped">
						{#each home.people as person (person.id)}
							<li class="grouped-row guest">
								<a class="guest-link" href={person.isYou ? '/profile' : `/people/${person.id}`}>
									<Avatar
										person={{
											displayName: person.name,
											initials: person.initials,
											accentColour: person.colour,
											avatarUrl: person.avatarUrl
										}}
										size={30}
									/>
									<span class="grouped-label">
										{person.isYou ? `${person.name} (you)` : person.name}
										<span class="grouped-sub" class:going={person.response === 'going'}
											>{status(person.response)}</span
										>
									</span>
								</a>
								{#if person.canAdd}
									<form method="POST" action="?/addFriend" use:enhance={saveForm}>
										<input type="hidden" name="person" value={person.id} />
										<button class="button-quiet add">Add friend</button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				{/each}
				{#if guests.some((guest) => guest.canAdd)}
					<p class="group-note">You went together, so you can add each other without a link.</p>
				{/if}
				{#if form?.added}<p class="added" role="status">Added. You’re friends now.</p>{/if}
			</section>
		{/if}

		{#if data.invitable.length}
			<section class="detail" aria-labelledby="invite-heading">
				<h2 id="invite-heading" class="detail-label caption-label">Invite friends</h2>
				<p class="invite-note">Their whole home gets the invite, and each person answers.</p>
				<ul class="grouped">
					{#each data.invitable as friend (friend.id)}
						<li class="grouped-row">
							<span class="grouped-label"
								>{friend.name}<span class="grouped-sub">{friend.homeName}</span></span
							>
							<form method="POST" action="?/invite" use:enhance={saveForm}>
								<input type="hidden" name="friend" value={friend.id} />
								<button class="button-quiet add">Invite</button>
							</form>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		{#if form?.message}<p class="field-error" role="alert">{form.message}</p>{/if}

		{#if showBring}
			<BringList
				items={data.bring}
				{people}
				meId={data.me.id}
				message={form && 'bringMessage' in form ? form.bringMessage : null}
			/>
		{/if}

		{#if plan.notes}
			<section class="detail" aria-labelledby="notes-heading">
				<h2 id="notes-heading" class="detail-label caption-label">
					{plannedByMe ? 'Notes, just for you' : 'Notes'}
				</h2>
				<p class="detail-text notes"><LinkedText text={plan.notes} /></p>
			</section>
		{/if}

		{#if plan.postId && !plan.invitedBy}
			<a class="from-post" href="/feed/{plan.postId}">
				<Icon name="compose" size={20} />
				<span class="from-post-text">
					<span class="from-post-title">From the home feed</span>
					<span class="from-post-sub">See the conversation</span>
				</span>
				<Icon name="chevron" size={16} />
			</a>
		{/if}
	</article>
{/if}

<style>
	/*
	 * With a photo, it fills the top of the screen behind the back link and melts into the
	 * backdrop, and the plan's card sits over its lower edge (as a recipe's does). It fades in
	 * as it arrives.
	 */
	.top {
		position: relative;
	}

	.photo {
		position: absolute;
		top: calc(-1 * (env(safe-area-inset-top) + 28px));
		left: calc(-1 * var(--page-gutter));
		right: calc(-1 * var(--page-gutter));
		height: calc(env(safe-area-inset-top) + 300px);
		overflow: hidden;
		-webkit-mask-image: linear-gradient(180deg, #000 50%, transparent);
		mask-image: linear-gradient(180deg, #000 50%, transparent);
		pointer-events: none;
		opacity: 0;
		transition: opacity 200ms var(--ease-out);
	}

	.photo.ready {
		opacity: 1;
	}

	.photo img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* A soft shade at the top keeps the status bar and the back link readable on a bright photo. */
	.photo::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(180deg, rgb(0 0 0 / 0.38), transparent 32%);
	}

	.has-photo :global(.page-header) {
		position: relative;
	}

	:global(.top.has-photo ~ .summary),
	:global(.top.has-photo ~ .surprise-banner) {
		margin-top: 150px;
	}

	/* The card's top edge lies over the photo: frosted, like the plan's card on Today, so its
	   words never sit on the picture's detail. */
	:global(.top.has-photo ~ .summary) .hero > :global(.glass-slot) {
		-webkit-backdrop-filter: blur(12px) saturate(1.4);
		backdrop-filter: blur(12px) saturate(1.4);
	}

	:global(.top.has-photo ~ .surprise-banner ~ .summary) {
		margin-top: 0;
	}

	.from-post {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 60px;
		padding: 10px 14px;
		border-radius: var(--radius-field);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: inherit;
		text-decoration: none;
	}

	.from-post:active {
		background: var(--colour-press);
	}

	.from-post > :global(svg:first-child) {
		color: var(--colour-accent);
	}

	.from-post > :global(svg:last-child) {
		color: var(--colour-text-faint);
	}

	.from-post-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		line-height: 1.3;
	}

	.from-post-title {
		font-weight: var(--weight-medium);
	}

	.from-post-sub {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.summary {
		display: flex;
		flex-direction: column;
		gap: var(--space-l);
	}

	.hero {
		position: relative;
		border-radius: var(--radius-card);
	}

	.hero-body {
		position: relative;
		z-index: 1;
		padding: 24px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	/* The plan's drawing, etched into the glass in the corner, clear of the edges. */
	.motif {
		position: absolute;
		right: 22px;
		bottom: 22px;
		z-index: -1;
		width: 104px;
		pointer-events: none;
	}

	.days-away.vibed {
		color: var(--colour-accent);
	}

	.weather {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 14px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.weather :global(svg) {
		flex: none;
	}

	.link-card {
		display: flex;
		align-items: center;
		gap: 14px;
		min-height: 68px;
		padding: 10px 14px 10px 10px;
		border-radius: var(--radius-field);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: inherit;
		text-decoration: none;
		transition: background-color var(--duration-quick) var(--ease-out);
	}

	.link-card:active {
		background: var(--colour-press);
	}

	.link-card > :global(svg) {
		flex: none;
		color: var(--colour-text-faint);
	}

	.link-tile {
		display: grid;
		flex: none;
		place-items: center;
		width: 46px;
		height: 46px;
		border-radius: 14px;
		background: var(--colour-accent-soft);
		color: var(--colour-accent);
	}

	.link-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}

	.link-title {
		font-weight: var(--weight-medium);
	}

	.link-host {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	/* The planner's view of a surprise: who it's for, when it reveals itself, and Reveal now. */
	.surprise-banner {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: var(--space-m);
		padding: 12px 12px 12px 16px;
		border-radius: var(--radius-field);
		background: var(--colour-accent-soft);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
	}

	.surprise-banner > :global(svg) {
		flex: none;
		color: var(--colour-accent);
	}

	.banner-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		font-size: var(--text-small);
		line-height: 1.35;
	}

	.banner-sub {
		color: var(--colour-text-muted);
	}

	.reveal-now {
		min-height: var(--tap-target);
		padding: 0 16px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		font: inherit;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		transition: transform 120ms var(--ease-out);
	}

	.reveal-now:active,
	.unwrap-button:active {
		transform: scale(0.97);
	}

	/* What whoever it's for sees: a gift, who it's from, the time and the hint. */
	.mystery-card {
		position: relative;
		border-radius: var(--radius-card);
	}

	.mystery-body {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 30px 24px 26px;
		border-radius: inherit;
		text-align: center;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	.gift {
		width: 112px;
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.5;
		transition:
			opacity 350ms var(--ease-out),
			transform 350ms var(--ease-out);
	}

	.from {
		margin-top: 12px;
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
		color: var(--colour-accent);
	}

	.mystery-when {
		margin-top: 12px;
		font-size: var(--text-body);
		line-height: 1.45;
	}

	.hint {
		display: flex;
		flex-direction: column;
		gap: 2px;
		max-width: 280px;
		margin-top: 18px;
		padding: 12px 18px;
		border-radius: var(--radius-field);
		background: var(--colour-accent-soft);
	}

	.hint-label {
		font-size: var(--text-micro);
		font-weight: var(--weight-medium);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
		color: var(--colour-accent);
	}

	.reveal-line,
	.calendar-note {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 0 4px;
	}

	.reveal-line > :global(svg),
	.calendar-note > :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--colour-accent);
	}

	.time-left {
		display: block;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.calendar-note {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.unwrap-button {
		min-height: 52px;
		margin-top: 22px;
		padding: 0 30px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		font: inherit;
		font-weight: var(--weight-medium);
		transition: transform 120ms var(--ease-out);
	}

	/* Unwrapping: the gift lifts away while the plan loads, then the plan rises in, a part at a time. */
	.opening .gift {
		opacity: 0;
		transform: translateY(-18px) scale(1.06);
	}

	.arriving > :global(*) {
		animation: rise 400ms var(--ease-out) both;
	}

	.arriving > :global(:nth-child(2)) {
		animation-delay: 60ms;
	}

	.arriving > :global(:nth-child(3)) {
		animation-delay: 120ms;
	}

	.arriving > :global(:nth-child(4)) {
		animation-delay: 170ms;
	}

	.arriving > :global(:nth-child(n + 5)) {
		animation-delay: 210ms;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}

	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.arriving > :global(*) {
			animation-name: fade-in;
		}

		.opening .gift {
			transform: none;
		}

		.reveal-now:active,
		.unwrap-button:active {
			transform: none;
		}
	}

	.days-away {
		font-size: var(--text-caption);
		font-weight: var(--weight-medium);
		letter-spacing: var(--tracking-label);
		color: var(--colour-text-muted);
	}

	h1 {
		margin-top: 8px;
		font-size: var(--text-event-title);
		line-height: 1.05;
		font-family: var(--font-display);
		font-weight: var(--weight-display-xl);
		letter-spacing: var(--tracking-display-xl);
		overflow-wrap: anywhere;
	}

	.when {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin-top: 14px;
		font-size: var(--text-body);
	}

	.when .time {
		color: var(--colour-text-muted);
	}

	.from-calendar {
		display: flex;
		align-items: baseline;
		gap: var(--space-s);
		margin: var(--space-l) 0 0;
		color: var(--colour-text-muted);
	}

	.calendar-dot {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--dot);
	}

	.invited-by {
		margin-top: var(--space-m);
		color: var(--colour-text-muted);
	}

	.invited-by strong {
		color: var(--colour-text);
		font-weight: var(--weight-medium);
	}

	.guests {
		margin-top: var(--space-l);
	}

	.summary-line {
		line-height: 1.45;
	}

	.answer {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: var(--space-m) 0;
	}

	.answer-label {
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.answer-buttons {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}

	.answer-button {
		min-height: var(--tap-target);
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-text);
		font: inherit;
		font-weight: var(--weight-medium);
		transition: background-color var(--duration-quick) var(--ease-out);
	}

	.answer-button.chosen {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
		box-shadow: none;
	}

	.home-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-top: var(--space-m);
	}

	.home-title {
		margin-bottom: 8px;
	}

	.guest {
		gap: 12px;
	}

	.guest-link {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 12px;
		min-width: 0;
		color: inherit;
		text-decoration: none;
	}

	.going {
		color: var(--colour-accent);
	}

	.add,
	.uninvite {
		flex: none;
	}

	.uninvite {
		color: var(--colour-text-faint);
		font-size: var(--text-caption);
	}

	.added {
		margin-top: var(--space-s);
		color: var(--colour-accent);
	}

	.invite-note {
		margin-bottom: var(--space-s);
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.detail {
		padding: 0 4px;
	}

	/* A list's own edges line up with the plan's card, not with the words. */
	.detail :global(.grouped) {
		margin-inline: -4px;
	}

	.detail-label {
		margin-bottom: 6px;
	}

	.detail-text {
		font-size: var(--text-body);
		overflow-wrap: anywhere;
	}

	.notes {
		white-space: pre-line;
	}

	.plan-tasks {
		padding: 0 4px;
	}

	.task-rows {
		margin: 0;
		padding: 0;
	}

	.task-done {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 36px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.task-done :global(svg) {
		flex: none;
		color: var(--colour-veg);
	}

	.task-done-note {
		margin-left: auto;
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
	}
</style>
