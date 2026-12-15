<script lang="ts">
	/**
	 * A measurement's trend as one thin line, the newest point marked. Small and quiet: it shows
	 * the direction, the number beside it says the rest. Hover or tap a point for its date and
	 * value on larger versions (`points`).
	 */
	interface Props {
		values: { date: string; value: number }[];
		unit: string;
		height?: number;
		/** Show a dot and a readout on hover (for the full-size chart). */
		points?: boolean;
		label: string;
	}

	let { values, unit, height = 36, points = false, label }: Props = $props();

	const WIDTH = 120;
	const PAD = 4;
	const shape = $derived.by(() => {
		if (values.length < 2) return null;
		const low = Math.min(...values.map((entry) => entry.value));
		const high = Math.max(...values.map((entry) => entry.value));
		const span = high - low || 1;
		const first = Date.parse(values[0].date);
		const days = Date.parse(values.at(-1)!.date) - first || 1;
		return values.map((entry) => ({
			...entry,
			x: PAD + ((Date.parse(entry.date) - first) / days) * (WIDTH - PAD * 2),
			y: PAD + (1 - (entry.value - low) / span) * (height - PAD * 2)
		}));
	});
	const path = $derived(
		shape
			?.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
			.join(' ')
	);
	let hover = $state<number | null>(null);
	const shown = $derived(shape && hover !== null ? shape[hover] : null);
	const dateLabel = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-AU', {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
</script>

{#if shape}
	<figure class="spark" class:points>
		<svg
			viewBox="0 0 {WIDTH} {height}"
			preserveAspectRatio="none"
			role="img"
			aria-label="{label}: {shape[0].value} {unit} on {dateLabel(shape[0].date)}, {shape.at(-1)!
				.value} {unit} on {dateLabel(shape.at(-1)!.date)}"
		>
			<path d={path} vector-effect="non-scaling-stroke" />
		</svg>
		<span
			class="last"
			style:left="{(shape.at(-1)!.x / WIDTH) * 100}%"
			style:top="{(shape.at(-1)!.y / height) * 100}%"
		></span>
		{#if points}
			{#each shape as point, index (point.date)}
				<button
					type="button"
					class="hit"
					style:left="{(point.x / WIDTH) * 100}%"
					aria-label="{dateLabel(point.date)}: {point.value} {unit}"
					onpointerenter={() => (hover = index)}
					onpointerleave={() => (hover = null)}
					onfocus={() => (hover = index)}
					onblur={() => (hover = null)}
				></button>
			{/each}
			{#if shown}
				<span
					class="dot"
					style:left="{(shown.x / WIDTH) * 100}%"
					style:top="{(shown.y / height) * 100}%"
				></span>
				<span class="readout" style:left="{(shown.x / WIDTH) * 100}%"
					><strong>{shown.value} {unit}</strong> {dateLabel(shown.date)}</span
				>
			{/if}
		{/if}
	</figure>
{/if}

<style>
	.spark {
		position: relative;
		height: 100%;
		margin: 0;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	path {
		fill: none;
		stroke: var(--colour-accent);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.last,
	.dot {
		position: absolute;
		width: 8px;
		height: 8px;
		margin: -4px 0 0 -4px;
		border-radius: 50%;
		background: var(--colour-accent);
		box-shadow: 0 0 0 2px var(--colour-ground);
		pointer-events: none;
	}

	.hit {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 24px;
		margin-left: -12px;
		padding: 0;
		border: 0;
		background: none;
		cursor: default;
	}

	.readout {
		position: absolute;
		bottom: calc(100% + 6px);
		translate: -50% 0;
		padding: 4px 8px;
		border-radius: 8px;
		background: var(--colour-fill-strong);
		font-size: var(--text-caption);
		color: var(--colour-text-muted);
		white-space: nowrap;
		pointer-events: none;
	}

	.readout strong {
		color: var(--colour-text);
		font-variant-numeric: tabular-nums;
	}
</style>
