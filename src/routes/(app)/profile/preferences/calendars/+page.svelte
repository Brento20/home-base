<script lang="ts">
	/**
	 * Preferences › Calendars: home base and Apple Calendar, both ways. Connect an Apple Account
	 * with an app-specific password (step by step, since it's the fiddly part), choose which
	 * calendars come in and which of those only you see, and pick the home base calendar, where
	 * the home's plans go. Events show in Plans with their calendar's colour; a change on either
	 * side reaches the other within a few minutes.
	 */
	import { enhance } from '$app/forms';
	import ConfirmDelete from '#lib/ui/ConfirmDelete.svelte';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import PasswordField from '#lib/ui/PasswordField.svelte';
	import { save } from '#lib/ui/save.svelte.js';
	import { formatPostTime } from '#lib/time.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** Which account's "Put in a new password" form is open. */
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
	const checking = save();
	const picking = save();
	const refreshing = save();

	// Calendars home base can add to, for the home base calendar.
	const writable = $derived(
		data.accounts.flatMap((account) =>
			account.signedOut
				? []
				: account.calendars
						.filter((calendar) => calendar.writable !== false)
						.map((calendar) => ({ ...calendar, appleId: account.appleId }))
		)
	);
	const someoneElses = $derived(data.homeBase && !data.homeBase.mine ? data.homeBase : null);

	// Switches as they're being flipped, so "Only me" appears as soon as a calendar is on.
	let flipped = $state<Record<string, boolean>>({});
	const isChosen = (calendar: { id: string; chosen: boolean }) =>
		flipped[calendar.id] ?? calendar.chosen;

	function status(calendar: (typeof data.accounts)[number]['calendars'][number]) {
		if (calendar.problem) return calendar.problem;
		if (calendar.homeBase && calendar.syncedAt)
			return `The home base calendar · checked ${formatPostTime(new Date(calendar.syncedAt)).toLowerCase()}`;
		if (!calendar.syncedAt)
			return 'Bringing its events in. They’ll show in Plans in a few minutes.';
		return `Up to date · checked ${formatPostTime(new Date(calendar.syncedAt)).toLowerCase()}`;
	}

	const APPLE_ACCOUNT = 'https://account.apple.com/account/manage';
</script>

<svelte:head>
	<title>Calendars · home base</title>
</svelte:head>

<PageHeader title="Calendars">
	{#snippet lead()}
		<a class="button-quiet" href="/profile/preferences"
			><Icon name="back" size={18} /> Preferences</a
		>
	{/snippet}
</PageHeader>

<p class="explain">
	Bring in events from your Apple calendars, and send the home’s plans to one of them. A change on
	either side shows on the other within a few minutes.
</p>

{#if data.sampleMode}
	<p class="notice">Connecting calendars needs home base’s database, so it’s off on sample data.</p>
{:else if !data.ready}
	<p class="notice">
		Calendar sync isn’t set up on this server yet: it needs SUPABASE_SECRET_KEY and NOTES_KEY.
	</p>
{:else}
	{#if someoneElses}
		<section class="home-base" aria-labelledby="home-base-heading">
			<h2 id="home-base-heading" class="group-title">Where home base plans go</h2>
			<p class="explain">
				<span class="dot inline" style:--dot={someoneElses.colour ?? 'var(--colour-fill-strong)'}
				></span>
				{someoneElses.owner}’s “{someoneElses.name}” calendar. Plans made in home base go there, and
				changes go both ways. {someoneElses.owner} can change which calendar it is.
			</p>
		</section>
	{:else if data.accounts.length}
		<section class="home-base" aria-labelledby="home-base-heading">
			<h2 id="home-base-heading" class="group-title">Where home base plans go</h2>
			{#if data.homeBase}
				<p class="explain">
					Every plan made in home base goes to “{data.homeBase.name}”, and changes go both ways.
				</p>
			{:else}
				<p class="explain">
					Pick a calendar for the home’s plans: every plan made in home base goes there, and changes
					go both ways. Best is one just for it: in the Calendar app, add an iCloud calendar called
					“home base” and share it with everyone in your home. Then tap Look for new calendars below
					and pick it here.
				</p>
			{/if}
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
								/>
							</label>
						</li>
					{/each}
					<li>
						<label class="grouped-row pick">
							<span class="grouped-label"
								>Nowhere yet<span class="grouped-sub">Plans stay in home base</span></span
							>
							<input type="radio" name="calendar" value="" checked={!data.homeBase} />
						</label>
					</li>
				</ul>
				{#if form?.homeBase?.message}<p class="field-error" role="alert">
						{form.homeBase.message}
					</p>{/if}
				<div class="actions">
					<button class="button-primary" disabled={picking.busy}
						>{picking.busy ? 'Saving…' : 'Save'}</button
					>
					{#if form?.homeBaseSaved && !picking.busy}<span class="saved" role="status"
							>{data.homeBase ? 'Saved. The home’s plans are on their way to it.' : 'Saved.'}</span
						>{/if}
				</div>
			</form>
		</section>
	{/if}

	{#each data.accounts as account (account.id)}
		<section class="account" aria-labelledby="account-{account.id}">
			<h2 id="account-{account.id}" class="group-title">iCloud · {account.appleId}</h2>

			{#if account.signedOut}
				<div class="signed-out" role="status">
					<p>
						<strong>Sync has stopped.</strong> iCloud stopped accepting the password (it was revoked,
						or your Apple Account password changed). Make a new app-specific password and put it in to
						carry on; anything missed comes in then.
					</p>
					{#if reconnecting !== account.id}
						<button class="button-secondary" onclick={() => (reconnecting = account.id)}
							>Put in a new password</button
						>
					{/if}
				</div>
			{/if}

			{#if reconnecting === account.id}
				<GlassCard>
					<form
						method="POST"
						action="?/connect"
						class="form-stack"
						use:enhance={connecting.enhance}
					>
						<input type="hidden" name="appleId" value={account.appleId} />
						<p class="step">
							Make one at <a href={APPLE_ACCOUNT} target="_blank" rel="noreferrer"
								>account.apple.com</a
							> › Sign-In and Security › App-Specific Passwords.
						</p>
						<PasswordField
							label="New app-specific password"
							autocomplete="off"
							error={form?.connect?.appleId === account.appleId ? form.connect.message : undefined}
						/>
						<button class="button-primary" disabled={connecting.busy}
							>{connecting.busy ? 'Checking with iCloud…' : 'Reconnect'}</button
						>
					</form>
				</GlassCard>
			{/if}

			{#if account.calendars.length}
				<form method="POST" action="?/choose" use:enhance={choosing.enhance}>
					<input type="hidden" name="account" value={account.id} />
					<ul class="grouped">
						{#each account.calendars as calendar (calendar.id)}
							<li>
								<input type="hidden" name="calendar" value={calendar.id} />
								<label class="grouped-row switch-row">
									<span class="dot" style:--dot={calendar.colour ?? 'var(--colour-fill-strong)'}
									></span>
									<span class="grouped-label"
										>{calendar.name}{#if calendar.chosen}<span
												class="grouped-sub"
												class:problem={calendar.problem}>{status(calendar)}</span
											>{/if}</span
									>
									<input
										class="hidden-input"
										type="checkbox"
										role="switch"
										name="chosen-{calendar.id}"
										checked={isChosen(calendar)}
										onchange={(event) => (flipped[calendar.id] = event.currentTarget.checked)}
									/>
									<span class="switch" aria-hidden="true"></span>
								</label>
								{#if isChosen(calendar) && !calendar.homeBase}
									<label class="grouped-row switch-row only-me">
										<span class="grouped-label"
											>Only me<span class="grouped-sub"
												>Its events show for you and nobody else in the home</span
											></span
										>
										<input
											class="hidden-input"
											type="checkbox"
											role="switch"
											name="private-{calendar.id}"
											checked={calendar.private}
										/>
										<span class="switch" aria-hidden="true"></span>
									</label>
								{/if}
							</li>
						{/each}
					</ul>
					<div class="actions">
						<button class="button-primary" disabled={choosing.busy}
							>{choosing.busy ? 'Saving…' : 'Save'}</button
						>
						{#if form?.chosen === account.id && !choosing.busy}<span class="saved" role="status"
								>Saved.</span
							>{/if}
					</div>
				</form>
			{:else}
				<p class="explain">This Apple Account has no calendars with events.</p>
			{/if}

			{#if !account.signedOut}
				<div class="quiet-actions">
					{#if account.calendars.some((calendar) => calendar.chosen)}
						<form method="POST" action="?/check" use:enhance={checking.enhance}>
							<button class="button-quiet" disabled={checking.busy}
								>{checking.busy ? 'Checking…' : 'Check for changes now'}</button
							>
						</form>
					{/if}
					<form
						method="POST"
						action="?/refresh&account={account.id}"
						use:enhance={refreshing.enhance}
					>
						<button class="button-quiet" disabled={refreshing.busy}
							>{refreshing.busy ? 'Looking…' : 'Look for new calendars'}</button
						>
					</form>
				</div>
				{#if form?.refresh?.message}<p class="field-error" role="alert">
						{form.refresh.message}
					</p>{/if}
			{/if}

			<ConfirmDelete
				action="?/disconnect&account={account.id}"
				label="Disconnect {account.appleId}"
				confirmLabel="Tap again: its events leave home base"
			/>
		</section>
	{/each}

	{#if showConnect}
		<section class="connect" aria-labelledby="connect-heading">
			<h2 id="connect-heading" class="group-title">
				{data.accounts.length ? 'Connect another Apple Account' : 'Connect your Apple Account'}
			</h2>
			<GlassCard>
				<ol class="steps">
					<li>
						Open <a href={APPLE_ACCOUNT} target="_blank" rel="noreferrer">account.apple.com</a> and sign
						in.
					</li>
					<li>Go to Sign-In and Security, then App-Specific Passwords.</li>
					<li>Make one called “home base” and copy it. It looks like abcd-efgh-ijkl-mnop.</li>
					<li>Put it in here with your Apple Account’s email.</li>
				</ol>
				<form method="POST" action="?/connect" class="form-stack" use:enhance={connecting.enhance}>
					<label class="field">
						<span class="field-label">Apple Account email</span>
						<input
							class="field-input"
							name="appleId"
							type="email"
							autocomplete="email"
							autocapitalize="off"
							spellcheck="false"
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
						>{connecting.busy ? 'Checking with iCloud…' : 'Connect'}</button
					>
				</form>
			</GlassCard>
			<p class="privacy">
				home base keeps the password locked and uses it only to read the calendars you choose. You
				can revoke it at account.apple.com whenever you like, and nobody else in your home sees it.
			</p>
		</section>
	{:else}
		<button class="button-quiet another" onclick={() => (adding = true)}
			>Connect another Apple Account</button
		>
	{/if}
{/if}

<style>
	.explain,
	.notice {
		margin: 0 0 var(--space-l);
		color: var(--colour-text-muted);
	}

	.account,
	.connect {
		margin-bottom: var(--space-2xl);
	}

	.signed-out {
		margin-bottom: var(--space-m);
		padding: var(--space-m);
		border-radius: var(--radius-card, 16px);
		background: color-mix(in srgb, var(--colour-danger) 12%, transparent);
	}

	.signed-out p {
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

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-m);
		margin-top: var(--space-m);
	}

	.saved {
		color: var(--colour-text-muted);
		font-size: var(--text-caption);
	}

	.quiet-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-s) var(--space-l);
		margin-top: var(--space-s);
	}

	.home-base {
		margin-bottom: var(--space-2xl);
	}

	.dot.inline {
		display: inline-block;
		margin-right: 4px;
		vertical-align: 1px;
	}

	.pick input {
		flex: none;
		width: 22px;
		height: 22px;
		margin: 0 4px 0 0;
		accent-color: var(--colour-accent);
	}

	.steps {
		margin: 0 0 var(--space-l);
		padding-left: 1.3em;
		line-height: 1.5;
	}

	.steps li + li {
		margin-top: var(--space-xs);
	}

	.step {
		margin: 0;
		color: var(--colour-text-muted);
	}

	.privacy {
		margin: var(--space-m) 0 0;
		color: var(--colour-text-muted);
		font-size: var(--text-caption);
	}

	.another {
		display: block;
		margin: 0 auto;
	}
</style>
