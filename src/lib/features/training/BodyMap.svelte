<script lang="ts">
	/**
	 * A body split down the middle, front on the left and back on the right, with the muscles a
	 * plan or a session works lit up: the more sets, the brighter. Drawn like the rest of the
	 * glass: each muscle a panel of its own with an even groove round it, etched (a dark groove
	 * under a faint frosted line), a sheen on the worked ones and a soft glow behind the busiest.
	 *
	 * With `groups`, labels sit either side with a line to the muscle they mean: the number of
	 * sets and a short bar. `compact` drops them for a small figure in a card. Screen readers get
	 * the top muscles in words.
	 */
	import { BACK, BACK_LINES, FRONT, FRONT_LINES, SILHOUETTE } from './body-figure.js';
	import { BODY_GROUPS, type BodyGroup } from './program.js';

	interface Props {
		/** Hevy muscle → sets (helpers at half): how bright each muscle is. */
		load: Record<string, number>;
		/** The numbers either side; groups with no sets get no label. */
		groups?: { key: BodyGroup; label: string; sets: number }[];
		/** Small, without labels. */
		compact?: boolean;
	}

	let { load, groups = [], compact = false }: Props = $props();
	const uid = $props.id();

	// Drawn muscles that Hevy doesn't name, and Hevy's that share a drawn one.
	const ALIAS: Record<string, string> = {
		obliques: 'abdominals',
		serratus: 'abdominals',
		neck: 'traps'
	};

	const level = $derived.by(() => {
		const top = Math.max(1, ...Object.values(load));
		return (muscle: string) => {
			const sets = load[muscle] ?? load[ALIAS[muscle] ?? ''] ?? 0;
			// A little curve, so the busiest muscles stand out from the merely busy.
			return sets > 0 ? Math.min(1, sets / top) ** 1.2 : 0;
		};
	});

	const panels = (view: Record<string, string[]>) =>
		Object.entries(view).flatMap(([muscle, paths]) =>
			paths.map((d) => ({ d, muscle, level: level(muscle) }))
		);
	const sides = $derived([
		{ name: 'front', panels: panels(FRONT), lines: FRONT_LINES },
		{ name: 'back', panels: panels(BACK), lines: BACK_LINES }
	]);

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
			.filter((muscle) => (load[muscle] ?? 0) > 0)
			.sort((a, b) => (load[b] ?? 0) - (load[a] ?? 0))
			.slice(0, 4)
			.map((muscle) => NAMES[muscle])
	);

	const callouts = $derived.by(() => {
		if (compact) return [];
		const top = Math.max(1, ...groups.map((group) => group.sets));
		return groups
			.filter((group) => group.sets > 0)
			.map((group) => {
				const place = BODY_GROUPS.find((entry) => entry.key === group.key)!;
				const left = place.side === 'front';
				return {
					...group,
					left,
					x: left ? -12 : 212,
					elbow: left ? 14 : 186,
					y: place.y,
					at: place.at,
					share: group.sets / top,
					strong: group.sets / top >= 0.7
				};
			});
	});
</script>

<figure class="body-map" class:compact>
	<svg
		viewBox={compact ? '0 0 200 430' : '-74 -4 348 432'}
		role="img"
		aria-label={described.length
			? `Works the ${described.join(', ')} most`
			: 'No muscles worked yet'}
	>
		<defs>
			<clipPath id="{uid}-body"><path d={SILHOUETTE} /></clipPath>
			<clipPath id="{uid}-front"><rect x="-10" y="-10" width="110" height="450" /></clipPath>
			<clipPath id="{uid}-back"><rect x="100" y="-10" width="110" height="450" /></clipPath>
			<!-- The glass: lit from the top left, a rim brightest where the light hits. -->
			<linearGradient
				id="{uid}-fill"
				gradientUnits="userSpaceOnUse"
				x1="40"
				y1="0"
				x2="170"
				y2="430"
			>
				<stop offset="0" class="stop" style:--stop="0.13" />
				<stop offset="0.45" class="stop" style:--stop="0.045" />
				<stop offset="1" class="stop" style:--stop="0.025" />
			</linearGradient>
			<linearGradient
				id="{uid}-rim"
				gradientUnits="userSpaceOnUse"
				x1="30"
				y1="0"
				x2="190"
				y2="430"
			>
				<stop offset="0" class="stop rim" style:--stop="0.62" />
				<stop offset="0.3" class="stop rim" style:--stop="0.16" />
				<stop offset="0.65" class="stop rim" style:--stop="0.06" />
				<stop offset="1" class="stop rim" style:--stop="0.26" />
			</linearGradient>
			<radialGradient id="{uid}-sheen" cx="0.3" cy="0.2" r="0.9">
				<stop offset="0" class="sheen-stop" style:--stop="0.34" />
				<stop offset="0.6" class="sheen-stop" style:--stop="0" />
			</radialGradient>
			<filter id="{uid}-glow" x="-40%" y="-40%" width="180%" height="180%">
				<feGaussianBlur stdDeviation="4" />
			</filter>
			<linearGradient id="{uid}-seam" x1="0" y1="0" x2="0" y2="1">
				<stop offset="0" class="stop" style:--stop="0" />
				<stop offset="0.2" class="stop" style:--stop="0.5" />
				<stop offset="0.8" class="stop" style:--stop="0.35" />
				<stop offset="1" class="stop" style:--stop="0" />
			</linearGradient>
		</defs>

		<path d={SILHOUETTE} fill="url(#{uid}-fill)" />
		{#each sides as side (side.name)}
			<g clip-path="url(#{uid}-{side.name})">
				<g clip-path="url(#{uid}-body)">
					<g class="glow" filter="url(#{uid}-glow)">
						{#each side.panels.filter((panel) => panel.level > 0.45) as panel, index (index)}
							<path d={panel.d} style:--level={panel.level} />
						{/each}
					</g>
					{#each side.panels as panel, index (index)}
						<path
							class="panel"
							class:on={panel.level > 0}
							d={panel.d}
							style:--level={panel.level}
						/>
						{#if panel.level > 0}
							<path
								class="sheen"
								d={panel.d}
								fill="url(#{uid}-sheen)"
								style:--level={panel.level}
							/>
						{/if}
					{/each}
					{#each side.panels as panel, index (index)}
						<path class="groove" d={panel.d} />
						<path
							class="frost"
							class:on={panel.level > 0}
							d={panel.d}
							style:--level={panel.level}
						/>
					{/each}
					{#each side.lines as d, index (index)}
						<path class="groove line" {d} />
						<path class="frost line" {d} />
					{/each}
				</g>
			</g>
		{/each}
		<rect x="99.6" y="0" width="0.8" height="430" fill="url(#{uid}-seam)" />
		<path class="rim" d={SILHOUETTE} stroke="url(#{uid}-rim)" />

		{#each callouts as callout (callout.key)}
			{@const end = callout.x + (callout.left ? 6 : -6)}
			{@const leader = `M${callout.at[0]} ${callout.at[1]} L${callout.elbow} ${callout.y} L${end} ${callout.y}`}
			<g class="callout" aria-hidden="true">
				<path class="leader-groove" d={leader} />
				<path class="leader" d={leader} />
				<circle class="marker" cx={callout.at[0]} cy={callout.at[1]} r="3.6" />
				<circle class="marker-dot" cx={callout.at[0]} cy={callout.at[1]} r="1.2" />
				<text
					class="name"
					x={callout.x}
					y={callout.y - 5}
					text-anchor={callout.left ? 'end' : 'start'}>{callout.label}</text
				>
				<text
					class="sets"
					class:strong={callout.strong}
					x={callout.x}
					y={callout.y + 14}
					text-anchor={callout.left ? 'end' : 'start'}>{callout.sets}</text
				>
				<rect
					class="track"
					x={callout.left ? callout.x - 44 : callout.x}
					y={callout.y + 20}
					width="44"
					height="3"
					rx="1.5"
				/>
				<rect
					class="bar"
					x={callout.left ? callout.x - 44 * callout.share : callout.x}
					y={callout.y + 20}
					width={44 * callout.share}
					height="3"
					rx="1.5"
				/>
			</g>
		{/each}
	</svg>
</figure>

<style>
	.body-map {
		margin: 0;
		/* How strongly the glass lines show: a touch softer on light, where they're dark ink. */
		--figure-rim: 1;
	}

	:global([data-mode='light']) .body-map {
		--figure-rim: 0.5;
	}

	svg {
		display: block;
		width: 100%;
		max-width: 340px;
		margin: 0 auto;
		overflow: visible;
	}

	.compact svg {
		max-width: 96px;
	}

	.stop {
		stop-color: var(--etch-line);
		stop-opacity: var(--stop);
	}

	.stop.rim {
		stop-opacity: calc(var(--stop) * var(--figure-rim));
	}

	.sheen-stop {
		stop-color: #fff;
		stop-opacity: var(--stop);
	}

	.glow {
		opacity: 0.55;
	}

	.glow path {
		fill: var(--colour-accent);
		fill-opacity: var(--level);
	}

	.panel {
		fill: var(--etch-line);
		fill-opacity: 0.035;
	}

	.panel.on {
		fill: var(--colour-accent);
		fill-opacity: calc(0.14 + var(--level) * 0.62);
	}

	.sheen {
		opacity: calc(0.4 + var(--level) * 0.6);
	}

	/* Etched, as IconEtching is: a dark groove a hair above, a faint frosted line on top. */
	.groove,
	.frost,
	.rim,
	.leader,
	.leader-groove {
		fill: none;
		stroke-linejoin: round;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}

	.groove {
		stroke: var(--etch-groove);
		stroke-opacity: min(1, calc(var(--etch-groove-opacity) * 1.9));
		stroke-width: 1.1px;
		transform: translateY(-0.5px);
	}

	.frost {
		stroke: var(--etch-line);
		stroke-opacity: 0.16;
		stroke-width: 0.8px;
	}

	.frost.on {
		stroke: var(--colour-accent);
		stroke-opacity: calc(0.45 + var(--level) * 0.5);
	}

	.frost.line {
		stroke-opacity: 0.2;
	}

	.rim {
		stroke-width: 1.25px;
	}

	.compact .groove,
	.compact .frost {
		stroke-width: 0.6px;
	}

	.leader-groove {
		stroke: var(--etch-groove);
		stroke-opacity: 0.5;
		stroke-width: 1.6px;
		transform: translateY(0.6px);
	}

	.leader {
		stroke: var(--etch-line);
		stroke-opacity: 0.38;
		stroke-width: 0.8px;
	}

	.marker {
		fill: var(--colour-ground);
		stroke: var(--colour-accent);
		stroke-width: 1.4;
	}

	.marker-dot,
	.bar {
		fill: var(--colour-accent);
	}

	.track {
		fill: var(--colour-fill-strong);
	}

	.name {
		font-size: 12.5px;
		fill: var(--colour-text-muted);
	}

	.sets {
		font-family: var(--font-display);
		font-size: 17px;
		font-weight: var(--weight-display-m);
		font-variant-numeric: tabular-nums;
		fill: var(--colour-text);
	}

	.sets.strong {
		font-size: 20px;
	}
</style>
