<script lang="ts">
	import { page } from '$app/state';
	import { pick } from '#lib/copy/pick.js';
	import { HEADINGS } from '#lib/copy/voice.js';
	import PlanForm from '#lib/features/plans/PlanForm.svelte';
	import { listNames } from '#lib/features/plans/plan-guests.js';
	import { PLAN_TITLE_MAX } from '#lib/features/plans/plan-input.js';
	import AssistBox from '#lib/ui/AssistBox.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// A fresh way of asking each visit (src/lib/copy/voice.ts).
	const heading = pick(HEADINGS.newPlan);

	/** "Put a time in Plans" on a goal: back there when it's done. */
	const fromGoal = $derived(page.url.searchParams.get('from') === 'goal');
	const postId = $derived(form?.postId ?? data.fromPost?.id ?? null);
	// Who a surprise would be for: everyone else in the home.
	const others = $derived(data.household.members.filter((person) => person.id !== data.me.id));
	const surpriseFor = $derived(listNames(others.map((person) => person.displayName)));
	const values = $derived(
		(form && 'values' in form ? form.values : null) ?? {
			title: data.fromPost?.title ?? data.text.slice(0, PLAN_TITLE_MAX),
			notes: data.fromPost?.notes ?? '',
			location: '',
			date: data.date,
			allDay: false,
			startTime: '19:00',
			endTime: '',
			vibe: '',
			link: '',
			surprise: false,
			revealWhen: 'start' as const,
			hint: '',
			place: ''
		}
	);
	// After "Fill it in": the rest of what the invite said, the ticket, a link's picture.
	const read = $derived(form && 'read' in form ? (form.read ?? null) : null);
	const linkPhoto = $derived(form && 'photo' in form ? (form.photo ?? null) : null);
</script>

<svelte:head>
	<title>New plan · home base</title>
</svelte:head>

<PageHeader
	title={heading}
	back={postId
		? { href: `/feed/${postId}`, name: 'Post' }
		: fromGoal
			? { href: '/goal', name: 'Your goal' }
			: { href: '/plans', name: 'Plans' }}
/>

{#if postId}
	<p class="from-post">From the home feed. Pick a time and it’ll show on the post too.</p>
{/if}

{#if data.ai && !postId}
	<AssistBox
		action="?/describe"
		target=".plan-form"
		label="Say it how you’d text it, paste an event’s link, or add a screenshot of a ticket, invite or booking. The day, time and place fill themselves in."
		placeholder="Dinner with Sam at Fratelli, Saturday 7"
		photo="optional"
		photoLabel="Screenshot"
		submitLabel="Fill it in"
		busyLabel="Working out when and where…"
		photoBusyLabel="Reading the screenshot…"
		linkBusyLabel="Reading the event’s page…"
		outcome={form && 'assist' in form ? form.assist : null}
		focusOnFail="#plan-title"
		initial={data.text}
		autostart={Boolean(data.text) && !form}
	/>
{/if}

{#key form}
	<PlanForm
		{values}
		errors={form && 'errors' in form ? form.errors : undefined}
		action="?/create{fromGoal ? '&from=goal' : ''}"
		submitLabel="Lock it in"
		{postId}
		canSurprise={others.length > 0 && !postId}
		{surpriseFor}
		lookUp={data.lookUp}
		{read}
		ticket={form && 'ticket' in form ? (form.ticket ?? null) : null}
		photo={linkPhoto}
		adoptPhoto={Boolean(linkPhoto)}
	/>
{/key}

<style>
	.from-post {
		margin: calc(-1 * var(--space-s)) 0 var(--space-l);
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}
</style>
