/**
 * The tiles' look: Brenton's tuned material settings from the prototype (prototypes/mahjong,
 * where the editor that made them lives), and the colours of the app's theme in force.
 * Lighting values here multiply what the theme asks for, so the table follows home base's
 * themes, light and dark, through the morning, the day and the evening.
 */

export const LOOK = {
	jade: {
		roughness: 0.15,
		clearcoat: 1,
		clearcoatRoughness: 0.06,
		ior: 2.06,
		env: 1.5,
		sss: 0.33,
		sssColor: '#3fbf86',
		wrap: 0.72,
		distortion: 0.3,
		power: 3,
		edgeLight: 0.35,
		depthDarken: 0.3,
		parallax: 0.06,
		deepMix: 0.63,
		mineralClouding: 0.32,
		milkyInclusions: 0.18,
		densityVariation: 0.28,
		internalVeining: 0.12,
		microRoughness: 0.06,
		inclusionDepth: 0.45,
		tileVariation: 0.15
	},
	bone: {
		roughness: 0.69,
		clearcoat: 0.14,
		clearcoatRoughness: 0.52,
		ior: 1,
		env: 1.15,
		grain: 0.47,
		sss: 0.2,
		sssColor: '#ffb27a',
		warmShadow: 0.08,
		edgeGlow: 0.22,
		ageing: 1.35,
		greenBounce: 0.47
	},
	carve: { depth: 2.5 },
	light: {
		exposure: 0.9,
		key: 2,
		keyAngle: -150,
		keyHeight: 10,
		fill: 1.15,
		fillColor: '#dce6ff',
		pool: 0.04,
		ambient: 0.4,
		rim: 0,
		environment: 0.4
	},
	shadow: { strength: 0.77, contact: 1.08, ao: 0.29, aoRadius: 0.52 },
	perf: { pixelRatio: 3, shadows: true }
};

export type Look = typeof LOOK;

/** The theme on the page now: its mode, ground, three glows and where on screen they sit. */
export interface Theme {
	dark: boolean;
	ground: [number, number, number];
	glows: [number, number, number][];
	/** Where each glow sits, 0..1 across and down the screen. */
	at: [number, number][];
}

/** "#0b0807", "rgb(218 100 36 / 0.6)" or "rgba(218, 100, 36, 0.6)" → [r, g, b]. */
export function rgb(colour: string): [number, number, number] {
	const value = colour.trim();
	if (value.startsWith('#')) {
		const hex = value.length === 4 ? value.replace(/\w/g, (c) => c + c).slice(1) : value.slice(1);
		const n = parseInt(hex.slice(0, 6), 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	const parts = value
		.match(/[\d.]+/g)
		?.slice(0, 3)
		.map(Number) ?? [0, 0, 0];
	return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/** A glow's shape ("46.4% 30% at 80% 18.6%"): where it sits on the screen, 0..1. */
export function glowAt(shape: string): [number, number] {
	const match = shape.match(/at ([\d.]+)% ([\d.]+)%/);
	if (!match) return [0.5, 0.3];
	// The glows are drawn on a layer 1.4 times the screen, centred.
	return [(Number(match[1]) / 100) * 1.4 - 0.2, (Number(match[2]) / 100) * 1.4 - 0.2];
}

/** Reads the theme the app has put on the page (theme.ts, tokens.css). */
export function readTheme(root = document.documentElement): Theme {
	const style = getComputedStyle(root);
	const read = (name: string) => style.getPropertyValue(name).trim();
	return {
		dark: root.dataset.mode !== 'light',
		ground: rgb(read('--colour-ground') || '#0b0807'),
		glows: ['--glow-one', '--glow-two', '--glow-three'].map((name) => rgb(read(name) || '#000')),
		at: ['--mesh-one-shape', '--mesh-two-shape', '--mesh-three-shape'].map((name) =>
			glowAt(read(name))
		)
	};
}
