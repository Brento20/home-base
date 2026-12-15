<script lang="ts">
	/**
	 * Preferences › Apple Health. home base can't read Apple Health itself (it's a web app), so an
	 * iPhone Shortcut sends the readings after each workout. This page makes the Shortcut's key
	 * (shown once), hands over a prompt for the Shortcuts app's AI with the key and address in it
	 * (copy, paste, done; the manual steps are a tap away), and says when it last sent anything
	 * and what, if anything, it couldn't read.
	 */
	import { enhance } from '$app/forms';
	import { HEART_LIMIT, shortcutPrompt } from '#lib/features/training/shortcut-prompt.js';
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

	const prompt = $derived(key ? shortcutPrompt(data.address, header) : null);
	let byHand = $state(false);

	/** Building it without the AI: the same recipe, a step at a time. */
	const STEPS = [
		{
			title: 'Find a day of heart rate',
			text: `New shortcut. Add Find Health Samples: Type is Heart Rate, Start Date is in the last 1 day, sorted latest first, Limit ${HEART_LIMIT}. Add Repeat with Each over the Health Samples.`
		},
		{
			title: 'Turn each into a line',
			text: 'Inside the repeat, add Text: Repeat Item’s Start Date (tap it: Date Format ISO 8601, Include ISO 8601 Time on), then “ | ”, then Repeat Item’s Value. After End Repeat, add Combine Text (Repeat Results, New Lines).'
		},
		{
			title: 'Energy and resting heart rate',
			text: 'Do the same for Active Energy (last 1 day, Group by Hour; add “ | ” and Repeat Item’s Unit to its line) and Resting Heart Rate (last 7 days).'
		},
		{
			title: 'Send it to home base',
			text: 'Add Get Contents of URL with the address below, Method POST, a header Authorization with your key, Request Body JSON with Text fields heart_rate, active_energy and resting_heart_rate, each its own Combined Text.'
		}
	];
</script>

<svelte:head>
	<title>Apple Health · home base</title>
</svelte:head>

<PageHeader title="Apple Health">
	{#snippet lead()}
		<a class="button-quiet" href="/profile/preferences">
			<Icon name="back" size={18} /> Preferences
		</a>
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
					<span class="grouped-value">
						{data.link.lastPostAt ? formatPostTime(new Date(data.link.lastPostAt)) : 'Nothing yet'}
					</span>
				</li>
				<li class="grouped-row">
					<span class="grouped-label">
						This week<span class="grouped-sub">Readings received</span>
					</span>
					<span class="grouped-value">
						{data.counts.heart} heart · {data.counts.energy} energy · {data.counts.resting} resting
					</span>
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
		<h2 id="steps-heading" class="group-title">Set it up</h2>
		{#if data.link?.lastPostAt && !data.link.lastNote && !showSteps && !key}
			<button type="button" class="button-quiet show-steps" onclick={() => (showSteps = true)}>
				Set it up again
			</button>
		{:else}
			<ol class="steps">
				<li class="step">
					<span class="number" aria-hidden="true">1</span>
					<div class="step-body">
						<p class="step-title">Make your key</p>
						<p class="step-text">
							{data.link
								? 'A new key goes in the prompt and stops the old one.'
								: 'It goes in the prompt, so only your phone can send.'}
						</p>
						<form method="POST" action="?/key" use:enhance={making.enhance}>
							<button class={key ? 'button-secondary' : 'button-primary'} disabled={making.busy}>
								{making.busy ? 'Making…' : data.link || key ? 'Make a new key' : 'Make my key'}
							</button>
						</form>
					</div>
				</li>
				<li class="step">
					<span class="number" aria-hidden="true">2</span>
					<div class="step-body" bind:this={keyCard}>
						<p class="step-title">Copy the prompt</p>
						{#if prompt}
							<GlassCard glow padding="14px 16px">
								<p class="prompt" aria-label="Prompt for the Shortcuts app">{prompt}</p>
							</GlassCard>
							<button
								class="button-primary copy-prompt"
								type="button"
								onclick={() => copy('prompt', prompt)}
							>
								<Icon name="share" size={17} />
								{copied === 'prompt' ? 'Copied' : 'Copy the prompt'}
							</button>
							<p class="step-text">It has your key in it, and you won’t see it again.</p>
						{:else}
							<p class="step-text">It shows here, with your key in it, once you’ve made one.</p>
						{/if}
					</div>
				</li>
				<li class="step">
					<span class="number" aria-hidden="true">3</span>
					<div class="step-body">
						<p class="step-title">Paste it into Shortcuts</p>
						<p class="step-text">
							In the Shortcuts app, tap +, then paste the prompt where it asks you to describe the
							shortcut. Run it once with ▶ and allow Heart Rate, Active Energy and Resting Heart
							Rate.
						</p>
					</div>
				</li>
				<li class="step">
					<span class="number" aria-hidden="true">4</span>
					<div class="step-body">
						<p class="step-title">Run it after you train</p>
						<p class="step-text">
							Automation › + › Apple Watch Workout › Ends, Run Immediately, and pick Send Health to
							home base. Add a second one at 9 pm daily for days you train without the Watch.
						</p>
					</div>
				</li>
			</ol>

			{#if byHand}
				<ol class="steps by-hand">
					{#each STEPS as step, index (step.title)}
						<li class="step">
							<span class="number quiet" aria-hidden="true">{index + 1}</span>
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
					<button
						class="button-secondary"
						type="button"
						onclick={() => copy('address', data.address)}
					>
						{copied === 'address' ? 'Copied' : 'Copy'}
					</button>
				</div>
				{#if key}
					<div class="copy-row">
						<input
							class="field-input mono"
							readonly
							value={header}
							aria-label="Authorization header value"
							onfocus={(event) => event.currentTarget.select()}
						/>
						<button class="button-secondary" type="button" onclick={() => copy('key', header)}>
							{copied === 'key' ? 'Copied' : 'Copy key'}
						</button>
					</div>
				{/if}
			{:else}
				<button type="button" class="button-quiet show-steps" onclick={() => (byHand = true)}>
					No Shortcuts AI? Build it by hand
				</button>
			{/if}
		{/if}
	</section>

	<div class="actions">
		{#if data.link}
			<form method="POST" action="?/disconnect" use:enhance={leaving.enhance}>
				<button
					class="button-quiet"
					class:armed={armed === 'disconnect'}
					onclick={(event) => arm(event, 'disconnect')}
					disabled={leaving.busy}
				>
					{armed === 'disconnect' ? 'Stop the Shortcut?' : 'Disconnect'}
				</button>
			</form>
		{/if}
		<form method="POST" action="?/forget" use:enhance={forgetting.enhance}>
			<button
				class="button-quiet"
				class:armed={armed === 'forget'}
				onclick={(event) => arm(event, 'forget')}
				disabled={forgetting.busy}
			>
				{armed === 'forget' ? 'Delete every reading?' : 'Delete my health readings'}
			</button>
		</form>
	</div>
	{#if data.link}
		<p class="footer-note">Readings older than six months are let go.</p>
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

	.step-body {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
		min-width: 0;
	}

	.step-body form {
		margin-top: 2px;
	}

	.prompt {
		max-height: 168px;
		margin: 0;
		overflow-y: auto;
		font-size: var(--text-caption);
		line-height: 1.45;
		white-space: pre-wrap;
		color: var(--colour-text-muted);
		user-select: text;
	}

	.copy-prompt {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.by-hand {
		margin-top: var(--space-m);
	}

	.number.quiet {
		background: var(--colour-fill);
		color: var(--colour-text-muted);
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
