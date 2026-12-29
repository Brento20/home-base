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
	import Icon from '#lib/ui/Icon.svelte';
	import IconEtching from '#lib/icons/IconEtching.svelte';
	import { taskIcon } from '#lib/icons/meaning.js';
	import DoneButton from './DoneButton.svelte';
	import TodayCard from './TodayCard.svelte';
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
	const motif = $derived(taskIcon(task));
</script>

<TodayCard
	kind="task-card"
	href={taskHref(task)}
	label={label ?? task.title}
	late={due.late}
	{highlighted}
	{done}
>
	{#snippet corner()}
		{#if motif}<span class="motif"><IconEtching icon={motif} /></span>{/if}
	{/snippet}
	{#snippet eyebrow()}
		{KIND_LABEL[kind]} · {due.label}
		{#if task.repeat !== 'none'}<span class="repeat" title={repeatLabel(task.repeat)}
				><Icon name="repeat" size={13} /></span
			>{/if}
	{/snippet}
	{#snippet title()}{task.title}{/snippet}
	{#snippet footer()}
		<span class="who" class:done>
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
				<DoneButton
					{done}
					label={dinner
						? `Mark ${task.title} as cooked, earns a point`
						: `Tick off ${task.title}, earns a point`}
				/>
			</form>{/if}
	{/snippet}
</TodayCard>

<style>
	/* The chore's icon, etched into the glass up in the corner, clear of the Done button. */
	.motif {
		position: absolute;
		top: 18px;
		right: 20px;
		z-index: -1;
		width: 76px;
		pointer-events: none;
	}

	.repeat {
		display: grid;
		opacity: 0.8;
	}

	.who {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: var(--text-small);
		color: var(--colour-text-muted);
		transition: opacity var(--duration-settle) var(--ease-out);
	}

	.who.done {
		opacity: 0.45;
	}

	/* Anyone: an empty dashed dot. */
	.dot.anyone {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		border: 1.5px dashed var(--colour-text-faint);
	}
</style>
