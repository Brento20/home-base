<script lang="ts">
	/**
	 * The slow requests this phone has noted (connection-log.ts), newest first, with where the time
	 * went. Not linked from anywhere: it's at /profile/preferences/connection, for working out why
	 * something took a while. Copy puts it all on the clipboard to send on.
	 */
	import { onMount } from 'svelte';
	import { clearSlowRequests, slowRequests, type SlowRequest } from '#lib/ui/connection-log.js';

	let entries = $state<SlowRequest[]>([]);
	let copied = $state(false);
	onMount(() => (entries = slowRequests()));

	const seconds = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`);

	/** What the time was mostly spent on, in a few words. */
	function where(entry: SlowRequest) {
		const reason = explain(entry);
		return entry.background ? `in the background (a saved copy showed) · ${reason}` : reason;
	}

	function explain(entry: SlowRequest) {
		const server = entry.server?.totalMs;
		if (server !== null && server !== undefined) {
			const connection = Math.max(0, entry.totalMs - server);
			const retry = entry.retried === 'second' ? ' · a second try got through' : '';
			return `server ${seconds(server)}, connection ${seconds(connection)}${retry}`;
		}
		if (entry.retried)
			return entry.retried === 'second'
				? 'stalled; a second try got through'
				: 'slow; the first try got there in the end';
		const parts: [number | null, string][] = [
			[entry.workerMs, 'starting the app’s helper'],
			[entry.waitMs, 'waiting for an answer'],
			[entry.downloadMs, 'downloading']
		];
		const [ms, words] = parts.reduce((best, part) =>
			(part[0] ?? 0) > (best[0] ?? 0) ? part : best
		);
		return ms ? `${words}, ${seconds(ms)}` : 'no breakdown from the phone';
	}

	async function copy() {
		await navigator.clipboard.writeText(JSON.stringify(entries, null, 1));
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	function clear() {
		clearSlowRequests();
		entries = [];
	}
</script>

<section aria-labelledby="connection-heading">
	<h2 id="connection-heading" class="section-label caption-label">Connection</h2>
	{#if entries.length === 0}
		<p class="quiet">Nothing slow on this phone lately. Anything over 1.5 seconds shows up here.</p>
	{:else}
		<ul class="grouped">
			{#each entries as entry, index (index)}
				<li class="grouped-row">
					<span class="grouped-label"
						>{entry.path}<span class="grouped-sub"
							>{entry.at} · {where(entry)}{entry.protocol
								? ` · ${entry.protocol}`
								: ''}{entry.sinceShownMs !== null
								? ` · ${seconds(entry.sinceShownMs)} after opening`
								: ''}</span
						></span
					>
					<span class="grouped-value">{seconds(entry.totalMs)}</span>
				</li>
			{/each}
		</ul>
		<div class="actions">
			<button type="button" class="button-secondary" onclick={copy}
				>{copied ? 'Copied' : 'Copy'}</button
			>
			<button type="button" class="button-quiet" onclick={clear}>Clear</button>
		</div>
	{/if}
</section>

<style>
	section {
		margin-top: var(--space-xl);
	}

	.quiet {
		color: var(--colour-text-muted);
		font-size: var(--text-small);
	}

	.actions {
		display: flex;
		gap: 12px;
		margin-top: var(--space-m);
	}
</style>
