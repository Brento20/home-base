<script lang="ts">
	/**
	 * A body, front and back, with the muscles a plan (or a session) works lit up: the more
	 * hard sets a week, the brighter. A drawing of our own, simple shapes on a soft silhouette,
	 * so it reads at a glance on a phone. Screen readers get the top muscles in words instead.
	 */
	interface Props {
		/** Hevy muscle name → weekly working sets (others count half). */
		load: Record<string, number>;
		/** Smaller, for a session's header. */
		compact?: boolean;
	}

	let { load, compact = false }: Props = $props();

	// Hevy's muscle names that share a drawn region.
	const ALIAS: Record<string, string> = {
		adductors: 'quadriceps',
		abductors: 'glutes',
		neck: 'traps'
	};

	const level = $derived.by(() => {
		const merged: Record<string, number> = {};
		for (const [muscle, sets] of Object.entries(load)) {
			const region = ALIAS[muscle] ?? muscle;
			merged[region] = (merged[region] ?? 0) + sets;
		}
		const top = Math.max(1, ...Object.values(merged));
		return (region: string) => Math.min(1, (merged[region] ?? 0) / top);
	});

	const NAMES: Record<string, string> = {
		chest: 'chest',
		shoulders: 'shoulders',
		biceps: 'biceps',
		triceps: 'triceps',
		forearms: 'forearms',
		abdominals: 'core',
		quadriceps: 'quads',
		hamstrings: 'hamstrings',
		glutes: 'glutes',
		calves: 'calves',
		lats: 'lats',
		upper_back: 'upper back',
		traps: 'traps',
		lower_back: 'lower back'
	};
	const described = $derived(
		Object.keys(NAMES)
			.filter((region) => level(region) > 0)
			.sort((a, b) => level(b) - level(a))
			.slice(0, 4)
			.map((region) => NAMES[region])
	);

	/** Each region: Hevy's muscle, and its shapes (ellipses as [cx, cy, rx, ry], or rounded rects). */
	type Shape =
		{ e: [number, number, number, number] } | { r: [number, number, number, number, number] };
	const sides = (cx: number, cy: number, rx: number, ry: number, mid: number): Shape[] => [
		{ e: [cx, cy, rx, ry] },
		{ e: [2 * mid - cx, cy, rx, ry] }
	];

	const FRONT = 55;
	const BACK = 165;
	const regions: [string, Shape[]][] = [
		// Front
		['shoulders', sides(34, 41, 8, 7, FRONT)],
		['chest', sides(46, 51, 10, 8, FRONT)],
		['biceps', sides(27, 64, 5, 12, FRONT)],
		['forearms', [...sides(24, 97, 4.5, 13, FRONT), ...sides(134, 97, 4.5, 13, BACK)]],
		['abdominals', [{ r: [47, 61, 16, 36, 6] }]],
		['quadriceps', sides(46, 139, 8.5, 22, FRONT)],
		// Back
		['traps', [{ e: [BACK, 38, 13, 6.5] }]],
		['shoulders', sides(144, 42, 8, 7, BACK)],
		['upper_back', [{ e: [BACK, 54, 10, 7] }]],
		['lats', sides(153, 69, 8.5, 15, BACK)],
		['triceps', sides(137, 64, 5, 12, BACK)],
		['lower_back', [{ r: [159, 84, 12, 15, 5] }]],
		['glutes', sides(156, 113, 10, 10, BACK)],
		['hamstrings', sides(156, 146, 8.5, 20, BACK)],
		['calves', sides(156, 196, 7, 16, BACK)]
	];

	/** The silhouette both figures stand in. */
	const body = (mid: number) =>
		[
			{ e: [mid, 16, 10, 11] },
			{ r: [mid - 5, 25, 10, 9, 3] },
			{ r: [mid - 22, 32, 44, 72, 14] },
			...sides(mid - 28, 64, 6.5, 19, mid),
			...sides(mid - 31, 98, 5.5, 17, mid),
			{ r: [mid - 20, 100, 40, 24, 10] },
			...sides(mid - 9, 142, 10.5, 28, mid),
			...sides(mid - 9, 197, 7.5, 24, mid)
		] as Shape[];
</script>

<figure class="body-map" class:compact>
	<svg
		viewBox="0 0 220 236"
		role="img"
		aria-label={described.length
			? `Works the ${described.join(', ')} most`
			: 'No muscles worked yet'}
	>
		{#each [FRONT, BACK] as mid (mid)}
			<g class="silhouette">
				{#each body(mid) as shape, index (index)}
					{#if 'e' in shape}
						<ellipse cx={shape.e[0]} cy={shape.e[1]} rx={shape.e[2]} ry={shape.e[3]} />
					{:else}
						<rect
							x={shape.r[0]}
							y={shape.r[1]}
							width={shape.r[2]}
							height={shape.r[3]}
							rx={shape.r[4]}
						/>
					{/if}
				{/each}
			</g>
		{/each}
		{#each regions as [region, shapes], index (index)}
			<g class="muscle" style:--level={level(region)} class:on={level(region) > 0}>
				{#each shapes as shape, part (part)}
					{#if 'e' in shape}
						<ellipse cx={shape.e[0]} cy={shape.e[1]} rx={shape.e[2]} ry={shape.e[3]} />
					{:else}
						<rect
							x={shape.r[0]}
							y={shape.r[1]}
							width={shape.r[2]}
							height={shape.r[3]}
							rx={shape.r[4]}
						/>
					{/if}
				{/each}
			</g>
		{/each}
		<text x={FRONT} y="232" class="side">Front</text>
		<text x={BACK} y="232" class="side">Back</text>
	</svg>
</figure>

<style>
	.body-map {
		margin: 0;
	}

	svg {
		display: block;
		width: 100%;
		max-width: 300px;
		margin: 0 auto;
		overflow: visible;
	}

	.compact svg {
		max-width: 180px;
	}

	.silhouette {
		fill: var(--colour-fill);
	}

	.muscle {
		fill: var(--colour-fill-strong);
		opacity: 0.6;
		transition:
			opacity var(--duration-settle) var(--ease-out),
			fill var(--duration-settle) var(--ease-out);
	}

	/* Lit by how much it's worked: a glow of the accent, brightest for the most sets. */
	.muscle.on {
		fill: var(--colour-accent);
		opacity: calc(0.22 + var(--level) * 0.78);
		filter: drop-shadow(
			0 0 calc(var(--level) * 6px) color-mix(in srgb, var(--colour-accent) 60%, transparent)
		);
	}

	.side {
		font-size: 9px;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-anchor: middle;
		text-transform: uppercase;
		fill: var(--colour-text-faint);
	}
</style>
