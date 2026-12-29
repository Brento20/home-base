<script lang="ts">
	/**
	 * Challenge a friend: the postcard as it'll look, who to, and a line with it. The game sends
	 * it (`onsend`, which throws with the words to show if it can't).
	 */
	import type { Snippet } from 'svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';

	interface Reachable {
		id: string;
		name: string;
		initials: string;
		colour: string;
		/** Whether they've had today's game, when the game says. */
		played?: boolean;
	}
	interface Props {
		open: boolean;
		friends: Reachable[];
		/** Who's picked as it opens, when they were asked for by name. */
		first?: string | null;
		/** The line to start with. */
		opener: string;
		postcard: Snippet<[line: string]>;
		onsend: (friend: Reachable, line: string) => Promise<void>;
		onclose: () => void;
	}
	let { open, friends, first = null, opener, postcard, onsend, onclose }: Props = $props();

	let picked = $state<string | null>(null);
	const to = $derived(
		friends.find((friend) => friend.id === (picked ?? first)) ?? friends[0] ?? null
	);
	$effect(() => {
		if (!open) return;
		picked = null;
		problem = null;
	});
	// svelte-ignore state_referenced_locally (it's only where the line starts)
	let line = $state(opener);
	let sending = $state(false);
	let problem = $state<string | null>(null);

	async function send(event: SubmitEvent) {
		event.preventDefault();
		if (!to || sending) return;
		sending = true;
		problem = null;
		try {
			await onsend(to, line);
			onclose();
		} catch (failure) {
			problem = (failure as Error).message || 'That didn’t send.';
		} finally {
			sending = false;
		}
	}
</script>

<Sheet {open} title="Challenge a friend" {onclose}>
	<form onsubmit={send}>
		<div class="preview">{@render postcard(line)}</div>
		<fieldset>
			<legend class="group-title">Send to</legend>
			<div class="people">
				{#each friends as friend (friend.id)}
					<label class="pick">
						<input
							class="hidden-input"
							type="radio"
							name="friend"
							value={friend.id}
							checked={to?.id === friend.id}
							onchange={() => (picked = friend.id)}
						/>
						<span class="face" style:--face={friend.colour} aria-hidden="true"
							>{friend.initials}</span
						>
						<span class="name">{friend.name}</span>
						{#if friend.played !== undefined}
							<span class="sub">{friend.played ? 'Played' : 'Not yet'}</span>
						{/if}
					</label>
				{/each}
			</div>
		</fieldset>
		<label class="field">
			<span class="field-label">A line with it</span>
			<input class="field-input" name="line" maxlength="200" bind:value={line} />
		</label>
		{#if problem}<p class="field-error" role="alert">{problem}</p>{/if}
		<button class="button-primary send" disabled={!to || sending}>
			<Icon name="send" size={18} />
			{sending ? 'Sending…' : `Send to ${to?.name ?? 'a friend'}`}
		</button>
	</form>
</Sheet>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-m);
		margin: 0;
	}

	.preview {
		display: flex;
		justify-content: center;
		padding: 6px 0 4px;
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	.group-title {
		margin-left: 0;
		padding: 0;
	}

	.people {
		display: flex;
		gap: 8px;
		padding: 5px 0 2px;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.pick {
		display: flex;
		flex: none;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		width: 72px;
		cursor: pointer;
	}

	.face {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: var(--face);
		color: #1d1606;
		font-weight: var(--weight-strong);
		transition: box-shadow var(--duration-quick) var(--ease-out);
	}

	.pick:has(input:checked) .face {
		box-shadow:
			0 0 0 2.5px var(--colour-ground),
			0 0 0 4.5px var(--colour-accent);
	}

	.pick:has(input:focus-visible) .face {
		outline: 2px solid var(--colour-accent);
		outline-offset: 4px;
	}

	.name {
		font-size: var(--text-small);
		font-weight: var(--weight-medium);
	}

	.sub {
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
	}

	.send {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}
</style>
