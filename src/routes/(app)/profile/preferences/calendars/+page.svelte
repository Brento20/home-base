<script lang="ts">
	/**
	 * Preferences › Calendars: home base and Apple Calendar, both ways. Pick the default calendar
	 * (where the home's plans go) and the alert they get, pick one for dinners, choose which of your
	 * calendars show in Plans and which only you see, and connect an Apple Account with an app-specific password. Laid out like iOS Settings:
	 * switches save as you flip them, labels are short, and a footer explains only what a label
	 * can't.
	 */
	import { enhance } from '$app/forms';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import PasswordField from '#lib/ui/PasswordField.svelte';
	import { ALERTS } from '#lib/features/calendar/alerts.js';
	import { save } from '#lib/ui/save.svelte.js';
	import { formatPostTime } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** Which account's "Enter password" form is open. */
	let reconnecting = $state<string | null>(null);
	let adding = $state(false);
	const showConnect = $derived(adding || data.accounts.length === 0);

	const connecting = save({
		answered: (result) => {
			if (result.type === 'success') {
				reconnecting = null;
				adding = false;
			}
		}
	});
	const choosing = save();
	const picking = save();
	const alerting = save();
	const dining = save();
	const syncing = save();

	/** Saves a switch or a choice the moment it changes. */
	const saveNow = (event: Event) =>
		(event.currentTarget as HTMLInputElement | HTMLSelectElement).form?.requestSubmit();

	// Switches as they're flipped, so "Only me" shows as soon as a calendar is on.
	let flipped = $state<Record<string, boolean>>({});
	const isChosen = (calendar: { id: string; chosen: boolean }) =>
		flipped[calendar.id] ?? calendar.chosen;

	// Calendars home base can add to, for the default calendar.
	const writable = $derived(
		data.accounts.flatMap((account) =>
			account.calendars
				.filter((calendar) => calendar.writable !== false)
				.map((calendar) => ({ ...calendar, appleId: account.appleId }))
		)
	);
	const someoneElses = $derived(data.homeBase && !data.homeBase.mine ? data.homeBase : null);

	// An Only me calendar can't take the home's dinners.
	const forDinners = $derived(
		writable.filter((calendar) => !(calendar.chosen && calendar.private))
	);

	type Calendar = (typeof data.accounts)[number]['calendars'][number];

	/** A calendar's line under its name: only when there's something to say. */
	function status(calendar: Calendar) {
		if (calendar.problem) return calendar.problem;
		if (calendar.chosen && !calendar.syncedAt) return 'Syncing…';
		return '';
	}

	/** When the account's calendars last synced: the oldest of them. */
	function updated(calendars: Calendar[]) {
		const times = calendars
			.filter((calendar) => calendar.chosen && calendar.syncedAt)
			.map((calendar) => Date.parse(calendar.syncedAt!));
		if (!times.length) return '';
		return `Updated ${formatPostTime(new Date(Math.min(...times))).toLowerCase()}`;
	}

	const APPLE_ACCOUNT = 'https://account.apple.com/account/manage';
</script>

<svelte:head>
	<title>Calendars · home base</title>
</svelte:head>

<PageHeader title="Calendars" back={{ href: '/profile/preferences', name: 'Preferences' }} />

{#if data.sampleMode}
	<p class="footer-note">Calendar sync is off on sample data.</p>
{:else if !data.ready}
	<p class="footer-note">Calendar sync isn’t set up on this server yet.</p>
{:else}
	{#if someoneElses}
		<section aria-labelledby="default-heading">
			<h2 id="default-heading" class="group-title">Default calendar</h2>
			<ul class="grouped">
				<li class="grouped-row">
					<span class="dot" style:--dot={someoneElses.colour ?? 'var(--colour-fill-strong)'}></span>
					<span class="grouped-label">{someoneElses.name}</span>
					<span class="grouped-value">{someoneElses.owner}</span>
				</li>
			</ul>
			<p class="footer-note">New plans are added here. {someoneElses.owner} can change it.</p>
		</section>
	{:else if data.accounts.length}
		<section aria-labelledby="default-heading">
			<h2 id="default-heading" class="group-title">Default calendar</h2>
			<form method="POST" action="?/homeBase" use:enhance={picking.enhance}>
				<ul class="grouped">
					{#each writable as calendar (calendar.id)}
						<li>
							<label class="grouped-row pick">
								<span class="dot" style:--dot={calendar.colour ?? 'var(--colour-fill-strong)'}
								></span>
								<span class="grouped-label"
									>{calendar.name}{#if data.accounts.length > 1}<span class="grouped-sub"
											>{calendar.appleId}</span
										>{/if}</span
								>
								<input
									type="radio"
									name="calendar"
									value={calendar.id}
									checked={calendar.homeBase}
									onchange={saveNow}
								/>
							</label>
						</li>
					{/each}
					<li>
						<label class="grouped-row pick">
							<span class="grouped-label">None</span>
							<input
								type="radio"
								name="calendar"
								value=""
								checked={!data.homeBase}
								onchange={saveNow}
							/>
						</label>
					</li>
				</ul>
				<noscript><button class="button-secondary">Save</button></noscript>
			</form>
			{#if form?.homeBase?.message}<p class="field-error" role="alert">
					{form.homeBase.message}
				</p>{/if}
			<p class="footer-note">
				{#if data.homeBase}
					New plans are added here.
				{:else}
					New plans are added here. Tip: make a “home base” calendar in the Calendar app and share
					it with your home.
				{/if}
			</p>
		</section>

		{#if data.homeBase}
			<section aria-label="Default alert">
				<form method="POST" action="?/alert" use:enhance={alerting.enhance}>
					<ul class="grouped">
						<li>
							<label class="grouped-row select-row">
								<span class="grouped-label">Default alert</span>
								<select name="alert" value={data.homeBase.alertMinutes ?? ''} onchange={saveNow}>
									<option value="">None</option>
									{#each ALERTS as alert (alert.minutes)}
										<option value={alert.minutes}>{alert.label}</option>
									{/each}
								</select>
							</label>
						</li>
					</ul>
					<noscript><button class="button-secondary">Save</button></noscript>
				</form>
				{#if form?.alert?.message}<p class="field-error" role="alert">{form.alert.message}</p>{/if}
				<p class="footer-note">
					{data.homeBase.alertMinutes === null
						? 'For plans added from now on.'
						: `For plans added from now on. All-day plans alert at 9 am ${data.homeBase.alertMinutes >= 1440 ? 'the day before' : 'on the day'}.`}
				</p>
			</section>
		{/if}
	{/if}

	{#if data.dinners && !data.dinners.mine}
		<section aria-label="Dinners calendar">
			<ul class="grouped">
				<li class="grouped-row">
					<span class="grouped-label">Dinners calendar</span>
					<span class="grouped-value">{data.dinners.name}</span>
				</li>
			</ul>
			<p class="footer-note">Planned dinners are added here. {data.dinners.owner} can change it.</p>
		</section>
	{:else if data.accounts.length}
		<section aria-label="Dinners calendar">
			<form method="POST" action="?/dinners" use:enhance={dining.enhance}>
				<ul class="grouped">
					<li>
						<label class="grouped-row select-row">
							<span class="grouped-label">Dinners calendar</span>
							<select name="dinners" value={data.dinners?.id ?? ''} onchange={saveNow}>
								<option value="">None</option>
								{#each forDinners as calendar (calendar.id)}
									<option value={calendar.id}
										>{calendar.name}{data.accounts.length > 1
											? ` (${calendar.appleId})`
											: ''}</option
									>
								{/each}
							</select>
						</label>
					</li>
				</ul>
				<noscript><button class="button-secondary">Save</button></noscript>
			</form>
			{#if form?.dinners?.message}<p class="field-error" role="alert">
					{form.dinners.message}
				</p>{/if}
			<p class="footer-note">
				Planned dinners are added here with who’s cooking, at 7 pm if there’s no time set. Change
				them in home base: changes made in Calendar don’t come back.
			</p>
		</section>
	{/if}

	{#each data.accounts as account (account.id)}
		{@const footer = updated(account.calendars)}
		<section aria-labelledby="account-{account.id}">
			<h2 id="account-{account.id}" class="group-title">{account.appleId}</h2>

			{#if account.signedOut}
				<div class="paused" role="status">
					<p><strong>Sync paused.</strong> Enter a new app-specific password to resume.</p>
					{#if reconnecting !== account.id}
						<button class="button-secondary" onclick={() => (reconnecting = account.id)}
							>Enter password</button
						>
					{:else}
						<form
							method="POST"
							action="?/connect"
							class="form-stack"
							use:enhance={connecting.enhance}
						>
							<input type="hidden" name="appleId" value={account.appleId} />
							<PasswordField
								label="App-specific password"
								autocomplete="off"
								error={form?.connect?.appleId === account.appleId
									? form.connect.message
									: undefined}
							/>
							<button class="button-primary" disabled={connecting.busy}
								>{connecting.busy ? 'Connecting…' : 'Resume sync'}</button
							>
						</form>
					{/if}
				</div>
			{/if}

			{#if account.calendars.length}
				<form method="POST" action="?/choose" use:enhance={choosing.enhance}>
					<input type="hidden" name="account" value={account.id} />
					<ul class="grouped">
						{#each account.calendars as calendar (calendar.id)}
							{@const line = status(calendar)}
							<li>
								<input type="hidden" name="calendar" value={calendar.id} />
								<label class="grouped-row switch-row">
									<span class="dot" style:--dot={calendar.colour ?? 'var(--colour-fill-strong)'}
									></span>
									<span class="grouped-label"
										>{calendar.name}{#if line}<span
												class="grouped-sub"
												class:problem={calendar.problem}>{line}</span
											>{/if}</span
									>
									<input
										class="hidden-input"
										type="checkbox"
										role="switch"
										name="chosen-{calendar.id}"
										checked={isChosen(calendar)}
										onchange={(event) => {
											flipped[calendar.id] = event.currentTarget.checked;
											saveNow(event);
										}}
									/>
									<span class="switch" aria-hidden="true"></span>
								</label>
								{#if isChosen(calendar) && !calendar.homeBase && !calendar.dinners}
									<label class="grouped-row switch-row only-me">
										<span class="grouped-label">Only me</span>
										<input
											class="hidden-input"
											type="checkbox"
											role="switch"
											name="private-{calendar.id}"
											checked={calendar.private}
											onchange={saveNow}
										/>
										<span class="switch" aria-hidden="true"></span>
									</label>
								{/if}
							</li>
						{/each}
					</ul>
					<noscript><button class="button-secondary">Save</button></noscript>
				</form>
				<div class="footer-row">
					<p class="footer-note">
						Events from calendars set to Only me are hidden from others in your home.{footer
							? ` ${footer}.`
							: ''}
					</p>
					{#if !account.signedOut}
						<form method="POST" action="?/sync&account={account.id}" use:enhance={syncing.enhance}>
							<button class="button-quiet" disabled={syncing.busy}
								>{syncing.busy ? 'Syncing…' : 'Sync now'}</button
							>
						</form>
					{/if}
				</div>
			{:else}
				<p class="footer-note">No calendars with events.</p>
			{/if}

			<ConfirmDelete
				action="?/disconnect&account={account.id}"
				label="Disconnect"
				confirmLabel="Tap again to disconnect"
			/>
			{#if form?.sync?.message}<p class="field-error" role="alert">{form.sync.message}</p>{/if}
		</section>
	{/each}

	{#if showConnect}
		<section aria-labelledby="connect-heading">
			<h2 id="connect-heading" class="group-title">Connect iCloud</h2>
			<GlassCard>
				<ol class="steps">
					<li>
						At <a href={APPLE_ACCOUNT} target="_blank" rel="noreferrer">account.apple.com</a>, go to
						Sign-In and Security › App-Specific Passwords.
					</li>
					<li>Create one named “home base”.</li>
					<li>Enter it below.</li>
				</ol>
				<form method="POST" action="?/connect" class="form-stack" use:enhance={connecting.enhance}>
					<label class="field">
						<span class="field-label">Apple Account</span>
						<input
							class="field-input"
							name="appleId"
							type="email"
							autocomplete="email"
							autocapitalize="off"
							spellcheck="false"
							placeholder="name@icloud.com"
							required
							value={form?.connect?.appleId ?? ''}
							aria-invalid={form?.connect?.field === 'appleId' ? 'true' : undefined}
						/>
						{#if form?.connect?.field === 'appleId'}<span class="field-error"
								>{form.connect.message}</span
							>{/if}
					</label>
					<PasswordField
						label="App-specific password"
						autocomplete="off"
						error={form?.connect?.field === 'password' ? form.connect.message : undefined}
					/>
					{#if form?.connect?.message && !form.connect.field && !data.accounts.some((account) => account.appleId === form?.connect?.appleId)}<p
							class="field-error"
							role="alert"
						>
							{form.connect.message}
						</p>{/if}
					<button class="button-primary" disabled={connecting.busy}
						>{connecting.busy ? 'Connecting…' : 'Connect'}</button
					>
				</form>
			</GlassCard>
			<p class="footer-note">
				Your password is encrypted and only used to sync the calendars you choose.
			</p>
		</section>
	{:else}
		<button class="button-quiet another" onclick={() => (adding = true)}
			>Add another Apple Account</button
		>
	{/if}

	<p class="file"><a class="button-quiet" href="/plans/import">Import from a calendar file</a></p>
{/if}

<style>
	section {
		margin-bottom: var(--space-2xl);
	}

	.footer-note {
		margin: var(--space-s) var(--space-m) 0;
		color: var(--colour-text-muted);
		font-size: var(--text-caption);
		line-height: 1.4;
	}

	.paused {
		margin-bottom: var(--space-m);
		padding: var(--space-m);
		border-radius: var(--radius-card);
		background: color-mix(in srgb, var(--colour-danger) 12%, transparent);
	}

	.paused p {
		margin: 0 0 var(--space-s);
	}

	.dot {
		flex: none;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--dot);
	}

	/* Lined up with the calendar's name: the row's inset, the dot and the gap after it. */
	.only-me {
		padding-left: calc(16px + 12px + 12px);
	}

	.problem {
		color: var(--colour-danger);
	}

	.footer-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-m);
	}

	.footer-row form {
		flex: none;
	}

	.steps {
		margin: 0 0 var(--space-l);
		padding-left: 1.3em;
		line-height: 1.5;
	}

	.steps li + li {
		margin-top: var(--space-xs);
	}

	.pick input {
		flex: none;
		width: 22px;
		height: 22px;
		margin: 0 4px 0 0;
		accent-color: var(--colour-accent);
	}

	/* At Larger Text the choice goes under the label, rather than squeezing it. */
	.select-row {
		flex-wrap: wrap;
	}

	.select-row .grouped-label {
		flex: 1 0 auto;
	}

	.select-row select {
		margin-left: auto;
		min-width: 0;
		min-height: var(--tap-target);
		border: 0;
		background: transparent;
		color: var(--colour-accent);
		font: inherit;
		text-align: right;
		text-align-last: right;
	}

	.another {
		display: block;
		margin: 0 auto var(--space-xl);
	}

	.file {
		margin: 0;
		text-align: center;
	}
</style>
