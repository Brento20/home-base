/**
 * The tiles' look: Brenton's material settings, tuned in prototypes/mahjong and then relit for the
 * mahogany tray (December 2026), and the colours of the app's theme in force.
 * Lighting values here multiply what the theme asks for, so the table follows home base's
 * themes, light and dark, through the morning, the day and the evening.
 */

export const LOOK = {
	jade: {
		// Polished by hands, not glazed: any glossier and a tile flashes white as it turns.
		roughness: 0.26,
		clearcoat: 0.5,
		clearcoatRoughness: 0.26,
		ior: 1.66,
		env: 1.7,
		sss: 0.2,
		sssColor: '#2fae78',
		wrap: 0.5,
		distortion: 0.3,
		power: 3,
		edgeLight: 0.55,
		depthDarken: 0.25,
		parallax: 0.12,
		deepMix: 0.5,
		mineralClouding: 0.4,
		milkyInclusions: 0.12,
		densityVariation: 0.28,
		internalVeining: 0.14,
		microRoughness: 0.03,
		inclusionDepth: 0.45,
		tileVariation: 0.1
	},
	bone: {
		roughness: 0.42,
		clearcoat: 0.25,
		clearcoatRoughness: 0.36,
		ior: 1.5,
		env: 1.5,
		grain: 0.3,
		sss: 0.13,
		sssColor: '#ffc79a',
		warmShadow: 0.05,
		edgeGlow: 0.22,
		ageing: 0.8,
		greenBounce: 0.6
	},
	carve: { depth: 3.6 },
	light: {
		exposure: 0.9,
		key: 2.1,
		keyAngle: -128,
		keyHeight: 8.5,
		fill: 1.3,
		fillColor: '#dce6ff',
		pool: 0.04,
		ambient: 0.55,
		rim: 0,
		environment: 0.4
	},
	shadow: { strength: 0.95, contact: 1.15, ao: 0.42, aoRadius: 0.45 },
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
