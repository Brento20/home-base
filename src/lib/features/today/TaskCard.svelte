<script lang="ts">
	/**
	 * A chore card in Today's row, with a Done button that earns a point, and the chore's icon
	 * etched faintly into the glass (meaning.ts picks it from what the chore says).
	 */
	import { KIND_LABEL, kindOf, taskHref } from '#lib/features/tasks/kind.js';
	import { repeatLabel } from '#lib/features/tasks/repeat.js';
	import Avatar from '#lib/ui/Avatar.svelte';
	import { enhance } from '$app/forms';
	import { pause, save } from '#lib/ui/save.svelte.js';
	import PointPop from '#lib/features/points/PointPop.svelte';
	import GlassSurface from '#lib/ui/GlassSurface.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import { taskIcon } from '#lib/icons/meaning.js';
	import { canFinish as finishable, taskWhen } from './coming-up.js';
	import type { Profile, Task } from '#lib/types.js';

	interface Props {
		task: Task;
		people: Profile[];
		today: string;
		highlighted?: boolean;
		label?: string;
		/** Called once the chore is ticked off, so the row can take the card out. */
		ondone?: (id: string) => void;
	}

	let { task, people, today, highlighted = false, label, ondone }: Props = $props();

	let pops = $state(0);
	// Done straight away; the card leaves once the point has landed.
	const finishing = save({
		optimistic: () => true,
		answered: async (result) => {
			if (result.type !== 'success') return;
			pops += 1;
			await pause(700);
			ondone?.(task.id);
		}
	});
	const done = $derived(finishing.pending === true);

	const assignee = $derived(people.find((person) => person.id === task.assigneeId));
	const dinner = $derived(Boolean(task.recipe));
	const kind = $derived(kindOf(task));
	const canFinish = $derived(finishable(task, today));
	const due = $derived(taskWhen(task, today));
	const when = $derived(due.label);
	const motif = $derived(taskIcon(task));
</script>

<div class="task-card" class:highlighted class:done>
	<GlassSurface radius={28} squish lit />
	<a class="cover" href={taskHref(task)} aria-label={label ?? task.title}></a>
	<div class="body">
		{#if motif}<span class="motif"><IconEtching icon={motif} /></span>{/if}
		<span class="when caption-label" class:late={due.late}>
			{KIND_LABEL[kind]} · {when}
			{#if task.repeat !== 'none'}<span class="repeat" title={repeatLabel(task.repeat)}
					><Icon name="repeat" size={13} /></span
				>{/if}
		</span>
		<span class="title">{task.title}</span>
		<span class="footer">
			<span class="who">
				{#if assignee}
					<Avatar person={assignee} size={20} dot />
				{:else}
					<span class="dot anyone"></span>
				{/if}
				{assignee ? assignee.displayName : 'Anyone'}{dinner ? ' cooking' : ''}
			</span>
			{#if canFinish}<form method="POST" action="?/completeTask" use:enhance={finishing.enhance}>
					<input type="hidden" name="taskId" value={task.id} />
					<input type="hidden" name="title" value={task.title} />
					<PointPop count={pops} />
					<button
						class="done-button"
						data-haptic
						aria-label={dinner
							? `Mark ${task.title} as cooked, earns a point`
							: `Tick off ${task.title}, earns a point`}
						disabled={done}
					>
						<Icon name="check" size={18} />
					</button>
				</form>{/if}
		</span>
	</div>
</div>

<style>
	.task-card {
		--highlight-speed: 450ms;
		position: relative;
		height: 100%;
		border-radius: var(--radius-card);
		-webkit-touch-callout: none;
	}

	.when,
	.title,
	.who {
		transition: opacity var(--duration-settle) var(--ease-out);
	}

	/* Ticked: the words fade, the button and its +1 stay bright. */
	.done .when,
	.done .title,
	.done .who {
		opacity: 0.45;
	}

	/*
	 * The whole card opens the chore. The text layer sits above this link but lets taps
	 * through to it; only the Done button inside takes taps itself.
	 */
	.cover {
		position: absolute;
		inset: 0;
		z-index: 1;
		border-radius: inherit;
	}

	.body {
		position: relative;
		z-index: 2;
		pointer-events: none;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 18px 22px 16px;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 var(--hairline) var(--colour-separator),
			var(--glass-highlight);
	}

	/* The chore's icon, etched into the glass up in the corner, clear of the Done button. */
	.motif {
		position: absolute;
		top: 18px;
		right: 20px;
		z-index: -1;
		width: 76px;
		pointer-events: none;
	}

	.highlighted .motif {
		--motif-colour: var(--colour-accent);
		--motif-opacity: 0.12;
	}

	.body::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: linear-gradient(180deg, var(--colour-accent-soft), transparent 70%);
		/* The highlighted edge comes with the tint, on this one layer that fades: animating the
		   card's own shadow would redraw the whole lit card every frame. */
		box-shadow: inset 0 0 0 var(--hairline) var(--colour-accent-separator);
		opacity: 0;
		transition: opacity var(--highlight-speed) var(--ease-out);
		pointer-events: none;
	}

	.highlighted .body::before {
		opacity: 1;
	}

	.when {
		display: flex;
		align-items: center;
		gap: 6px;
		transition: color var(--highlight-speed) var(--ease-out);
	}

	.highlighted .when,
	.when.late {
		color: var(--colour-accent);
	}

	.repeat {
		display: grid;
		opacity: 0.8;
	}

	.title {
		margin-top: 10px;
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: 1.1;
		font-weight: var(--weight-display-l);
		letter-spacing: var(--tracking-display-l);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.done .title {
		text-decoration: line-through;
		text-decoration-color: var(--colour-strike);
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-m);
		margin-top: auto;
		padding-top: 12px;
	}

	.who {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
	}

	/* Anyone: an empty dashed dot. */
	.dot.anyone {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		border: 1.5px dashed var(--colour-text-faint);
	}

	form {
		position: relative;
		margin: 0;
		pointer-events: auto;
	}

	.done-button {
		display: grid;
		place-items: center;
		width: var(--tap-target);
		height: var(--tap-target);
		border: 1.5px solid var(--colour-accent-edge);
		border-radius: 50%;
		background: var(--colour-well);
		color: var(--colour-accent);
		transition:
			background-color var(--duration-quick) var(--ease-out),
			transform var(--duration-release) var(--spring-gentle);
	}

	.done-button:global([data-pressed]) {
		transform: scale(0.88);
		background-color: var(--colour-accent-soft);
		transition-duration: var(--duration-press);
		transition-timing-function: var(--ease-out);
	}

	.done .done-button {
		background: var(--colour-accent);
		color: var(--colour-on-accent);
	}
</style>
