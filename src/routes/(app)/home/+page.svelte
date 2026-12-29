<script lang="ts">
	import { staleDomains } from '#lib/data/client.js';
	import YouSheet from '#lib/features/account/YouSheet.svelte';
	import NewButton from '#lib/ui/NewButton.svelte';
	import { pick } from '#lib/copy/pick.js';
	import { EMPTY } from '#lib/copy/voice.js';
	import { bestOf, yourPick, type Day } from '#lib/features/binchicken/day.js';
	import { GOES } from '#lib/features/binchicken/picnic.js';
	import { PLACES } from '#lib/features/binchicken/places.js';
	import HomeGoals from '#lib/features/goals/HomeGoals.svelte';
	import ChoreRoster from '#lib/features/home/ChoreRoster.svelte';
	import ContactList from '#lib/features/home/ContactList.svelte';
	import WifiCard from '#lib/features/home/WifiCard.svelte';
	import { contactsFrom, otherNotes, wifiFrom } from '#lib/features/home/house-info.js';
	import NoteCard from '#lib/features/notes/NoteCard.svelte';
	import type { BaoyuCardData } from '#lib/features/mahjong/card.js';
	import { TILE_COUNT } from '#lib/features/mahjong/tiles.js';
	import { describeNotification } from '#lib/features/notifications/describe.js';
	import { homeSettings } from '#lib/home.js';
	import { todayISO } from '#lib/time.js';
	import Avatar from '#lib/ui/Avatar.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { kept } from '#lib/ui/kept.svelte.js';
	import { arrive, changed, glide, leave } from '#lib/ui/motion.js';
	import Reveal from '#lib/ui/Reveal.svelte';
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The copy this phone kept until fresh data lands (src/lib/ui/kept.svelte.ts).
	const screen = kept(
		() => 'home',
		() => data.screen
	);

	// Said a little differently each visit (src/lib/copy/voice.ts).
	const emptyLine = pick(EMPTY.notes);

	// The Wi-Fi and phone numbers are read out of the notes (src/lib/features/home/house-info.ts).
	const allNotes = $derived(screen.current?.notes ?? []);
	const wifi = $derived(wifiFrom(allNotes));
	const contacts = $derived(contactsFrom(allNotes));
	const notes = $derived(otherNotes(allNotes, wifi, contacts));

	// You, for the account button (top right, as in the App Store and Photos).
	const me = $derived(
		data.household.members.find((member) => member.id === data.me.id) ?? data.household.members[0]
	);
	const requests = $derived(data.requestsWaiting ?? 0);

	// What's new, in one row: who it's from and the newest, then the lot on /notifications.
	const notifications = $derived(screen.current?.notifications ?? []);

	/** Baoyu's row says where today's game is, and how full the cabinet is. */
	function baoyuLine(game: BaoyuCardData | null | undefined) {
		if (!game) return 'Today’s game and your jade cabinet';
		const cabinet = `${game.collected} of ${TILE_COUNT} in your cabinet`;
		if (game.state === 'waiting') return `A treasure is waiting · ${cabinet}`;
		if (game.state === 'playing') return `Round ${game.game?.round ?? 1} of 3 · ${cabinet}`;
		if (game.state === 'revealed') return `Played today · ${cabinet}`;
		return `Today’s game is ready · ${cabinet}`;
	}
	/** Bin Chicken's row: where today's picnic is, and what's left to do about it. */
	function picnicLine(day: Day | null | undefined) {
		if (!day) return 'Today’s picnic';
		if (yourPick(day, data.me.id) && !day.tomorrow) return 'You’re in front. Pick tomorrow’s place';
		const { at } = PLACES[day.place];
		if (!day.goes.length) return `Today’s picnic is ${at}`;
		const left = GOES - day.goes.length;
		return `$${bestOf(day.goes)} ${at} · ${left ? `${left} ${left === 1 ? 'go' : 'goes'} left` : 'done for today'}`;
	}
	const newest = $derived(
		notifications[0] ? describeNotification(notifications[0], homeSettings().timeZone) : null
	);
	// Up to three faces, one each, newest first.
	const faces = $derived(
		[...new Map(notifications.map((item) => [item.actorId ?? item.id, item])).values()]
			.slice(0, 3)
			.map((item) => ({
				id: item.actorId ?? item.id,
				displayName: item.actorName,
				initials: item.actorInitials,
				accentColour: item.actorColour,
				avatarUrl: null
			}))
	);
	let youOpen = $state(false);

	// Once you've had a moment to look, they're seen: the Home tab's dot and the app icon's
	// count clear. The dots on the rows stay for this visit, so you can see what was new.
	onMount(() => {
		if (!data.unread) return;
		const timer = setTimeout(async () => {
			const response = await fetch('/notifications/seen', { method: 'POST' }).catch(() => null);
			if (response?.ok) {
				staleDomains(['notifications']);
				await invalidate('app:unread');
			}
		}, 1500);
		return () => clearTimeout(timer);
	});
</script>

<svelte:head>
	<title>{data.household.name} · home base</title>
</svelte:head>

<!--
	Home is the house: what's new in a row, this week's jobs, house info and notes. The bell, top
	right, opens every notification (a dot while some are unseen); your face opens the You sheet
	(your profile and friends, preferences, home settings, help and your data), with a dot while a
	friend request waits: the iOS account button.
-->
<PageHeader title="Home">
	{#snippet action()}
		<div class="tools">
			<NewButton
				label="New note, contact or task"
				choices={[
					{
						label: 'Note',
						sub: 'For the house: codes, how-tos',
						icon: 'note',
						href: '/home/notes/new'
					},
					{
						label: 'Contact',
						sub: 'A plumber, the agent',
						icon: 'call',
						href: '/home/notes/new?template=contact'
					},
					{
						label: 'Wi-Fi',
						sub: 'Shared as a QR code',
						icon: 'wifi',
						href: '/home/notes/new?template=wifi'
					},
					{
						label: 'Task',
						sub: 'A job for anyone, or someone',
						icon: 'task',
						href: '/lists/tasks/new'
					}
				]}
			/>
			<a
				class="tool"
				href="/notifications"
				aria-label={data.unread ? `Notifications: ${data.unread} new` : 'Notifications'}
			>
				<Icon name="notification" size={22} />
				{#if data.unread}<span class="dot" aria-hidden="true"></span>{/if}
			</a>
			<button
				type="button"
				class="me"
				aria-haspopup="dialog"
				aria-label={requests
					? `You: ${requests} friend ${requests === 1 ? 'request' : 'requests'} waiting`
					: 'You'}
				onclick={() => (youOpen = true)}
			>
				<Avatar person={me} size={36} ring />
				{#if requests}<span class="dot" aria-hidden="true"></span>{/if}
			</button>
		</div>
	{/snippet}
</PageHeader>
<p class="household">{data.household.name}</p>

<YouSheet
	open={youOpen}
	onclose={() => (youOpen = false)}
	{me}
	{requests}
	sampleMode={data.sampleMode}
/>

<Reveal
	of={screen}
	placeholder={[
		{ height: 374, heading: true },
		{ height: 282, heading: true },
		{ height: 184, heading: true }
	]}
	gap={40}
	label="Loading home"
>
	{#snippet children(home)}
		{#if newest}
			<a class="news" href="/notifications" aria-label="What’s new: {newest.title}. See all">
				{#if faces.length}
					<span class="faces" aria-hidden="true">
						{#each faces as face (face.id)}<Avatar person={face} size={30} />{/each}
					</span>
				{/if}
				<span class="news-text">
					{#if data.unread}<strong>{data.unread} new</strong>&nbsp;·&#32;{/if}{newest.title}
				</span>
				<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
			</a>
		{/if}

		<section aria-labelledby="jobs-heading">
			<div class="section-heading-row">
				<h2 id="jobs-heading" class="section-label section-heading">This week’s jobs</h2>
				<a class="section-heading-link" href="/lists/tasks">All tasks</a>
			</div>
			{#if home.chores.length === 0}
				<p class="empty">Nothing due this week. Enjoy it.</p>
			{:else}
				<ChoreRoster
					chores={home.chores}
					people={data.household.members}
					scores={home.scores}
					meId={data.me.id}
				/>
			{/if}
		</section>

		<HomeGoals
			goals={home.goals}
			people={data.household.members}
			me={data.me.id}
			year={Number(todayISO().slice(0, 4))}
		/>

		<section aria-labelledby="info-heading">
			<h2 id="info-heading" class="section-label section-heading">House info</h2>
			<div class="info">
				{#if wifi}
					<WifiCard {wifi} />
				{/if}
				{#if contacts.length}
					<ContactList {contacts} />
				{/if}
				{#if !wifi || !contacts.length}
					<div class="starters">
						{#if !wifi}
							<a class="starter" href="/home/notes/new?template=wifi"
								><Icon name="wifi" size={18} /> Add the Wi-Fi</a
							>
						{/if}
						<a class="starter" href="/home/notes/new?template=contact"
							><Icon name="phone" size={18} /> Add a contact</a
						>
					</div>
				{:else}
					<a class="add-contact" href="/home/notes/new?template=contact">Add a contact</a>
				{/if}
			</div>
		</section>

		<section aria-labelledby="games-heading">
			<h2 id="games-heading" class="section-label section-heading">Games</h2>
			<ul class="grouped">
				<li>
					<a class="grouped-row" href="/games/letterbox/stats">
						<span class="grouped-icon" style:--icon-colour="var(--colour-accent)"
							><Icon name="mailbox" size={18} /></span
						>
						<span class="grouped-label"
							>Letterbox<span class="grouped-sub">Your days in a row, tries and this week</span
							></span
						>
						<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
					</a>
				</li>
				<li>
					<a class="grouped-row" href="/games/baoyu">
						<span class="grouped-icon" style:--icon-colour="var(--colour-accent)"
							><Icon name="tiles" size={18} /></span
						>
						<span class="grouped-label"
							>Baoyu<span class="grouped-sub">{baoyuLine(home.baoyu)}</span></span
						>
						<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
					</a>
				</li>
				<li>
					<a class="grouped-row" href="/games/bin-chicken">
						<span class="grouped-icon" style:--icon-colour="var(--colour-accent)"
							><Icon name="ibis" size={18} /></span
						>
						<span class="grouped-label"
							>Bin Chicken<span class="grouped-sub">{picnicLine(home.binchicken)}</span></span
						>
						<span class="grouped-chevron"><Icon name="chevron" size={16} /></span>
					</a>
				</li>
			</ul>
		</section>
		<section aria-labelledby="notes-heading">
			<div class="section-heading-row">
				<h2 id="notes-heading" class="section-label section-heading">Notes</h2>
				{#if notes.length}<a class="section-heading-link" href="/home/notes/new">New note</a>{/if}
			</div>
			{#if notes.length === 0}
				<p class="empty">{emptyLine}</p>
				<a class="button-secondary" href="/home/notes/new">Add a note</a>
			{:else}
				<div class="note-list">
					{#each notes as note (note.id)}
						<div in:arrive out:leave animate:glide use:changed={`${note.title}|${note.updatedAt}`}>
							<NoteCard {note} />
						</div>
					{/each}
				</div>
			{/if}
		</section>
	{/snippet}
</Reveal>

<style>
	.tools {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.household {
		margin: -6px 0 0;
		color: var(--colour-text-muted);
	}

	/* The bell: a glass circle the size of a tap. */
	.tool {
		position: relative;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border-radius: 50%;
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: var(--colour-text);
	}

	/* What's new: one row, the faces it's from and the newest line. */
	.news {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		margin-top: var(--space-l);
		padding: 10px 14px;
		border-radius: var(--radius-tile);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		color: inherit;
		text-decoration: none;
	}

	.faces {
		display: flex;
		flex: none;
	}

	.faces > :global(*:not(:first-child)) {
		margin-left: -8px;
	}

	.news-text {
		flex: 1;
		min-width: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.news-text strong {
		color: var(--colour-text);
	}

	/* The account button: a 44px target around your 36px face, with the request dot. */
	.me {
		padding: 0;
		border: 0;
		background: none;
		position: relative;
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		margin-right: -4px;
		border-radius: 50%;
		transition: transform var(--duration-release) var(--spring-gentle);
	}

	.me:global([data-pressed]) {
		transform: scale(0.92);
		transition-duration: var(--duration-press);
	}

	.dot {
		position: absolute;
		top: 2px;
		right: 2px;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--colour-accent);
		box-shadow: 0 0 0 2px var(--colour-ground);
	}

	section {
		margin-top: var(--space-xl);
	}

	/* A bold heading with a tinted link beside it, as in Health's Summary. */
	.section-label {
		margin-bottom: var(--space-s);
	}

	.empty {
		max-width: 32ch;
		margin-bottom: var(--space-m);
		color: var(--colour-text-muted);
	}

	.info {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.starters {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 10px;
	}

	.starter {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 52px;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		font-size: var(--text-small);
		color: var(--colour-text);
		text-decoration: none;
	}

	.starter :global(.icon) {
		color: var(--colour-accent);
	}

	.add-contact {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		font-size: var(--text-small);
		color: var(--colour-accent);
		text-decoration: none;
	}

	.note-list {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
</style>
