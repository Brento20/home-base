<script lang="ts">
	/** How everyone at home is going today, and tomorrow's place: yours to pick if you're in front. */
	import Avatar from '#lib/ui/Avatar.svelte';
	import type { Profile } from '#lib/types.js';
	import { eveTomorrow, leaderOf, yourPick, type Day } from './day.js';
	import { GOES } from './picnic.js';
	import PlacePicture from './PlacePicture.svelte';
	import { PLACE_IDS, PLACES, type PlaceId } from './places.js';

	interface Props {
		day: Day;
		me: string;
		people: Profile[];
		/** Being saved. */
		picking: PlaceId | null;
		trouble: string | null;
		onpick: (place: PlaceId) => void;
	}
	let { day, me, people, picking, trouble, onpick }: Props = $props();

	const leader = $derived(leaderOf(day));
	const nameOf = (id: string | null) =>
		people.find((person) => person.id === id)?.displayName ?? 'Someone';
	/** Whoever's had a go, then whoever hasn't. */
	const rows = $derived([
		...day.standings.flatMap((standing) => {
			const person = people.find((one) => one.id === standing.id);
			return person ? [{ person, ...standing }] : [];
		}),
		...people
			.filter((person) => !day.standings.some((one) => one.id === person.id))
			.map((person) => ({ person, id: person.id, best: 0, goes: 0 }))
	]);
	const goesLeft = (goes: number) =>
		goes >= GOES ? 'Had all three' : goes ? `${GOES - goes} to go` : 'Not yet';

	const mine = $derived(yourPick(day, me));
	/** Somebody could still beat you. */
	const open = $derived(rows.some((row) => row.id !== me && row.goes < GOES));
	const chosen = $derived(picking ?? day.tomorrow?.place ?? null);
	const places = $derived(PLACE_IDS.filter((place) => place !== day.place));
</script>

{#if people.length > 1}
	<section aria-labelledby="board-heading">
		<h2 id="board-heading">Today at your place</h2>
		<ol class="board">
			{#each rows as { person, id, best, goes } (id)}
				<li class:front={id === leader}>
					<Avatar {person} size={34} />
					<span class="who"
						>{id === me ? 'You' : person.displayName}<span class="sub">{goesLeft(goes)}</span></span
					>
					<span class="dollars">{goes ? `$${best}` : ''}</span>
				</li>
			{/each}
		</ol>
	</section>
{/if}

{#if eveTomorrow(day)}
	<section>
		<h2>New Year’s Eve tomorrow</h2>
		<p>So everyone’s at the harbour, whoever wins.</p>
	</section>
{:else if mine}
	<section aria-labelledby="pick-heading">
		<h2 id="pick-heading">
			{people.length === 1
				? 'Pick tomorrow’s place'
				: open
					? 'You’re in front, so pick tomorrow’s place'
					: 'You won. Pick where everyone goes tomorrow'}
		</h2>
		<div class="places" role="group" aria-labelledby="pick-heading">
			{#each places as place (place)}
				<button
					type="button"
					class="place"
					aria-pressed={place === chosen}
					disabled={picking !== null}
					data-haptic
					onclick={() => onpick(place)}
				>
					<PlacePicture {place} />
					<span>{PLACES[place].name}</span>
				</button>
			{/each}
		</div>
		<p aria-live="polite">
			{#if trouble}
				{trouble}
			{:else if chosen}
				{PLACES[chosen].name} it is. {PLACES[chosen].trouble}
			{:else}
				Every place has its own trouble.
			{/if}
			{#if open && !trouble}If you’re beaten before 2am, they pick instead.{/if}
		</p>
	</section>
{:else if day.tomorrow}
	<section>
		<h2>{nameOf(day.tomorrow.by)} picked {PLACES[day.tomorrow.place].name} for tomorrow</h2>
		<div class="tomorrow"><PlacePicture place={day.tomorrow.place} /></div>
		<p>{PLACES[day.tomorrow.place].trouble}</p>
	</section>
{:else if day.home && leader && day.goes.length}
	<p>
		{leader === me
			? 'Have all three goes and, if you’re still in front, you pick tomorrow’s place.'
			: `${nameOf(leader)}’s in front. Whoever is at the end of the day picks tomorrow’s place.`}
	</p>
{/if}

<style>
	section + :global(section),
	section + p {
		margin-top: 24px;
	}

	h2 {
		margin: 0 0 10px;
		font-family: var(--font-display);
		font-size: var(--text-headline);
		line-height: 1.15;
		font-weight: var(--weight-display-m);
		text-wrap: balance;
	}

	p {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.board {
		margin: 0;
		padding: 0 16px;
		border-radius: var(--radius-field);
		background: var(--colour-fill);
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-separator);
		list-style: none;
	}

	.board li {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 12px;
		min-height: 60px;
	}

	.board li + li {
		border-top: var(--hairline) solid var(--colour-separator);
	}

	.sub {
		display: block;
		font-size: var(--text-caption);
		font-weight: var(--weight-regular);
		color: var(--colour-text-muted);
	}

	.dollars {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-weight: var(--weight-display-m);
		font-variant-numeric: tabular-nums;
	}

	.front .who {
		font-weight: var(--weight-strong);
	}

	.front .dollars {
		color: var(--colour-accent);
	}

	/* Sideways, out to both edges of whatever it's in. */
	.places {
		display: flex;
		gap: 10px;
		margin: 0 -22px 12px;
		padding: 3px 22px;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x proximity;
		scroll-padding: 22px;
		scrollbar-width: none;
	}

	.places::-webkit-scrollbar {
		display: none;
	}

	.place {
		flex: none;
		display: grid;
		gap: 7px;
		width: 158px;
		padding: 0;
		border: 0;
		border-radius: var(--radius-field);
		background: none;
		color: var(--colour-text);
		font-size: var(--text-small);
		text-align: left;
		scroll-snap-align: start;
	}

	.place[aria-pressed='true'] {
		color: var(--colour-accent);
		font-weight: var(--weight-strong);
	}

	.place[aria-pressed='true'] :global(img) {
		outline: 3px solid var(--colour-accent);
		outline-offset: -3px;
	}

	.tomorrow {
		margin-bottom: 10px;
	}
</style>
