<script lang="ts">
	/**
	 * Preferences › Apple Health. home base can't read Apple Health itself (it's a web app), so an
	 * iPhone Shortcut sends the readings after each workout. This page makes the Shortcut's key
	 * (shown once), says when it last sent anything, and walks through building it, a step a card.
	 */
	import { enhance } from '$app/forms';
	import { formatPostTime } from '#lib/time.js';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const making = save();
	const leaving = save();
	const forgetting = save();
	let copied = $state<string | null>(null);
	let showSteps = $state(false);
	let keyCard = $state<HTMLElement>();
	// A new key appears by the buttons: bring it into view.
	$effect(() => {
		if (form?.key && keyCard) keyCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
	});

	async function copy(what: string, text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copied = what;
			setTimeout(() => (copied = null), 2000);
		} catch {
			// Clipboard refused: the text is selectable.
		}
	}

	// The big two take two taps.
	let armed = $state<'disconnect' | 'forget' | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	function arm(event: MouseEvent, which: 'disconnect' | 'forget') {
		if (armed === which) return;
		event.preventDefault();
		armed = which;
		clearTimeout(timer);
		timer = setTimeout(() => (armed = null), 4000);
	}

	const key = $derived(form?.key ?? null);
	const header = $derived(key ? `Bearer ${key}` : 'Bearer <your key>');

	const STEPS = [
		{
			title: 'Start an automation',
			text: 'In Shortcuts, open Automation, tap +, choose Apple Watch Workout, then Ends. Pick Run Immediately and Create New Shortcut. (Not starting workouts on the Watch? Use Time of Day, 9 pm, daily.)'
		},
		{
			title: 'Find your heart rate',
			text: 'Add Find Health Samples: Type is Heart Rate, Start Date is in the last 3 hours. Add Repeat with Each over the Health Samples.'
		},
		{
			title: 'Turn each into a line',
			text: 'Inside the repeat, add a Text action: Repeat Item’s Start Date (tap it, Date Format: ISO 8601), then “ | ”, then Repeat Item’s Value. After End Repeat, add Combine Text (Repeat Results, New Lines).'
		},
		{
			title: 'Do the same for energy and resting heart rate',
			text: 'Repeat steps 2 and 3 for Active Energy (last 3 hours; add “ | ” and Repeat Item’s Unit to its line) and Resting Heart Rate (last 7 days).'
		},
		{
			title: 'Send it to home base',
			text: 'Add Get Contents of URL with the address below. Method POST. Add a header Authorization with the value below. Request Body JSON, with three Text fields: heart_rate, active_energy and resting_heart_rate, each its Combined Text.'
		}
	];
</script>

<svelte:head>
	<title>Apple Health · home base</title>
</svelte:head>

<PageHeader title="Apple Health">
	{#snippet lead()}
		<a class="button-quiet" href="/profile/preferences"
			><Icon name="back" size={18} /> Preferences</a
		>
	{/snippet}
</PageHeader>

<div class="health">
	<p class="lead">
		Your heart rate and energy from your Apple Watch, on each workout in Training. An iPhone
		Shortcut sends them after you train. Only you see them.
	</p>

	{#if data.link && !key}
		<section aria-labelledby="status-heading">
			<h2 id="status-heading" class="group-title">
				Connected <span class="private"><Icon name="lock" size={13} /> Just you</span>
			</h2>
			<ul class="grouped">
				<li class="grouped-row">
					<span class="grouped-label">Last sent</span>
					<span class="grouped-value"
						>{data.link.lastPostAt
							? formatPostTime(new Date(data.link.lastPostAt))
							: 'Nothing yet'}</span
					>
				</li>
				<li class="grouped-row">
					<span class="grouped-label"
						>This week<span class="grouped-sub">Readings received</span></span
					>
					<span class="grouped-value"
						>{data.counts.heart} heart · {data.counts.energy} energy · {data.counts.resting} resting</span
					>
				</li>
			</ul>
			{#if data.link.lastNote}
				<p class="problem" role="status">
					<Icon name="info" size={16} />
					<span>{data.link.lastNote}</span>
				</p>
			{/if}
		</section>
	{/if}

	<section aria-labelledby="steps-heading">
		<h2 id="steps-heading" class="group-title">Build the Shortcut</h2>
		{#if data.link?.lastPostAt && !data.link.lastNote && !showSteps}
			<button type="button" class="button-quiet show-steps" onclick={() => (showSteps = true)}
				>Show the steps again</button
			>
		{:else}
			<ol class="steps">
				{#each STEPS as step, index (step.title)}
					<li class="step">
						<span class="number" aria-hidden="true">{index + 1}</span>
						<div>
							<p class="step-title">{step.title}</p>
							<p class="step-text">{step.text}</p>
						</div>
					</li>
				{/each}
			</ol>
			<div class="copy-row">
				<input
					class="field-input mono"
					readonly
					value={data.address}
					aria-label="Address for the Shortcut"
					onfocus={(event) => event.currentTarget.select()}
				/>
				<button class="button-secondary" type="button" onclick={() => copy('address', data.address)}
					>{copied === 'address' ? 'Copied' : 'Copy'}</button
				>
			</div>
			<p class="note">
				The first time it runs, your iPhone asks to let Shortcuts read Health: allow Heart Rate,
				Active Energy and Resting Heart Rate. Run it once by hand to check; Last sent above updates.
			</p>
		{/if}
	</section>

	{#if key}
		<div bind:this={keyCard}>
			<GlassCard glow>
				<p class="caption-label accent">Your key</p>
				<p class="key-line">Put this in the Shortcut. You won’t see it again.</p>
				<div class="copy-row">
					<input
						class="field-input mono"
						readonly
						value={header}
						aria-label="Authorization header value"
						onfocus={(event) => event.currentTarget.select()}
					/>
					<button class="button-secondary" type="button" onclick={() => copy('key', header)}
						>{copied === 'key' ? 'Copied' : 'Copy'}</button
					>
				</div>
			</GlassCard>
		</div>
	{/if}

	<div class="actions">
		<form method="POST" action="?/key" use:enhance={making.enhance}>
			<button class={data.link ? 'button-secondary' : 'button-primary'} disabled={making.busy}
				>{making.busy ? 'Making…' : data.link ? 'Make a new key' : 'Make my key'}</button
			>
		</form>
		{#if data.link}
			<form method="POST" action="?/disconnect" use:enhance={leaving.enhance}>
				<button
					class="button-quiet"
					class:armed={armed === 'disconnect'}
					onclick={(event) => arm(event, 'disconnect')}
					disabled={leaving.busy}
					>{armed === 'disconnect' ? 'Stop the Shortcut?' : 'Disconnect'}</button
				>
			</form>
		{/if}
		<form method="POST" action="?/forget" use:enhance={forgetting.enhance}>
			<button
				class="button-quiet"
				class:armed={armed === 'forget'}
				onclick={(event) => arm(event, 'forget')}
				disabled={forgetting.busy}
				>{armed === 'forget' ? 'Delete every reading?' : 'Delete my health readings'}</button
			>
		</form>
	</div>
	{#if data.link}
		<p class="footer-note">
			A new key stops the old one. Readings older than six months are let go.
		</p>
	{/if}
	{#if form?.forgotten}<p class="footer-note" role="status">Gone. Nothing’s kept now.</p>{/if}
</div>

<style>
	.health {
		display: flex;
		flex-direction: column;
		gap: var(--space-xl);
	}

	.lead {
		margin: calc(-1 * var(--space-m)) 0 0;
		color: var(--colour-text-muted);
	}

	.private {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-left: 8px;
		font-size: var(--text-micro);
		font-weight: var(--weight-strong);
		color: var(--colour-text-faint);
		text-transform: none;
		letter-spacing: 0;
	}

	.accent {
		margin: 0;
		color: var(--colour-accent);
	}

	.key-line {
		margin: 6px 0 var(--space-m);
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.copy-row {
		display: flex;
		gap: 8px;
	}

	.copy-row input {
		flex: 1;
		min-width: 0;
	}

	.mono {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: var(--text-small);
	}

	.steps {
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
		margin: 0 0 var(--space-l);
		padding: 0;
		list-style: none;
	}

	.step {
		display: flex;
		gap: 12px;
	}

	.number {
		display: grid;
		flex: none;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--colour-accent-soft);
		font-size: var(--text-caption);
		font-weight: var(--weight-strong);
		color: var(--colour-accent);
	}

	.step-title {
		margin: 2px 0 2px;
		font-weight: var(--weight-medium);
	}

	.step-text {
		margin: 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.problem {
		display: flex;
		gap: 8px;
		align-items: flex-start;
		margin: var(--space-m) 0 0;
		padding: 12px 14px;
		border-radius: 16px;
		background: var(--colour-fill);
		font-size: var(--text-small);
		color: var(--colour-text);
	}

	.problem :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--colour-accent);
	}

	.note {
		margin: var(--space-m) 0 0;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	.show-steps {
		align-self: flex-start;
		padding-left: 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-m);
	}

	.armed {
		color: var(--colour-danger);
	}

	.grouped-sub {
		display: block;
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}
</style>
