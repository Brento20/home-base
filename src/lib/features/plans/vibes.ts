/**
 * Vibes: one per plan, picked on the plan form (or suggested from its name). A vibe sets the
 * plan's colour, its etched drawing and the backdrop behind its page, and tints its card on
 * Today. Everyday is no vibe at all: the plan looks as plans always have.
 *
 * The colours are written once, here, as CSS (`vibeCss`), the same way theme.ts writes the time
 * of day's palettes: on <html data-vibe> they stand in for the palette's ground, accent and
 * glows (the plan page, the plan form); on an element with data-vibe they tint just that
 * element's accent (a card on Today). A surprise that hasn't been revealed wears its own
 * colours, so whoever it's for can't tell what's coming from them.
 */
import type { GlyphId } from '#lib/icons/glyphs.js';
import type { Mode, PaletteColours } from '#lib/ui/theme.js';

export const VIBE_IDS = ['date', 'party', 'celebrate', 'chill', 'adventure'] as const;
export type Vibe = (typeof VIBE_IDS)[number];

export interface VibeInfo {
	id: Vibe;
	name: string;
	/** What it's for, for the picker's accessible description. */
	about: string;
	icon: GlyphId;
	dark: PaletteColours;
	light: PaletteColours;
}

export const VIBES: VibeInfo[] = [
	{
		id: 'date',
		name: 'Date night',
		about: 'Dinners out, anniversaries, a night for two',
		icon: 'wine',
		dark: {
			ground: '#0d0809',
			accent: '#f4a9bb',
			glows: ['rgb(176 44 86 / 0.55)', 'rgb(96 22 54 / 0.5)', 'rgb(170 80 100 / 0.26)']
		},
		light: {
			ground: '#f9eff2',
			accent: '#a3345a',
			glows: ['rgb(246 150 184 / 0.5)', 'rgb(222 150 200 / 0.34)', 'rgb(252 190 176 / 0.4)']
		}
	},
	{
		id: 'party',
		name: 'Party',
		about: 'Barbecues, drinks, people over',
		icon: 'party',
		dark: {
			ground: '#0e0a07',
			accent: '#ffc670',
			glows: ['rgb(214 118 30 / 0.55)', 'rgb(150 62 22 / 0.42)', 'rgb(200 150 50 / 0.26)']
		},
		light: {
			ground: '#f9f1e7',
			accent: '#94540a',
			glows: ['rgb(255 186 100 / 0.52)', 'rgb(250 150 110 / 0.34)', 'rgb(250 214 140 / 0.42)']
		}
	},
	{
		id: 'celebrate',
		name: 'Celebrate',
		about: 'Birthdays, milestones, anything with a cake',
		icon: 'cake',
		dark: {
			ground: '#0c0a06',
			accent: '#f1d27c',
			glows: ['rgb(190 150 40 / 0.5)', 'rgb(124 82 30 / 0.42)', 'rgb(210 170 80 / 0.24)']
		},
		light: {
			ground: '#f9f5e8',
			accent: '#7d5f08',
			glows: ['rgb(248 214 120 / 0.5)', 'rgb(240 180 140 / 0.34)', 'rgb(236 222 160 / 0.44)']
		}
	},
	{
		id: 'chill',
		name: 'Chill',
		about: 'Beach days, lazy Sundays, a long lunch',
		icon: 'sun',
		dark: {
			ground: '#070b0b',
			accent: '#8fd6cf',
			glows: ['rgb(40 140 135 / 0.5)', 'rgb(30 90 110 / 0.46)', 'rgb(120 170 150 / 0.24)']
		},
		light: {
			ground: '#edf5f4',
			accent: '#1c6a63',
			glows: ['rgb(130 214 204 / 0.48)', 'rgb(140 190 230 / 0.34)', 'rgb(200 230 200 / 0.4)']
		}
	},
	{
		id: 'adventure',
		name: 'Adventure',
		about: 'Trips, hikes, weekends away',
		icon: 'compass',
		dark: {
			ground: '#070a08',
			accent: '#acd98e',
			glows: ['rgb(70 136 56 / 0.5)', 'rgb(30 82 66 / 0.48)', 'rgb(140 150 70 / 0.24)']
		},
		light: {
			ground: '#eff4ee',
			accent: '#3a6f22',
			glows: ['rgb(150 210 140 / 0.48)', 'rgb(120 200 190 / 0.34)', 'rgb(220 226 150 / 0.4)']
		}
	}
];

/** A surprise before it's revealed, to the people it's for: dusk, and a gift. */
export const SURPRISE_LOOK = {
	icon: 'gift' as GlyphId,
	dark: {
		ground: '#0a0910',
		accent: '#cdbcff',
		glows: ['rgb(120 82 200 / 0.5)', 'rgb(52 40 130 / 0.48)', 'rgb(150 100 170 / 0.24)']
	} satisfies PaletteColours,
	light: {
		ground: '#f3f0fa',
		accent: '#5b43b5',
		glows: ['rgb(180 160 246 / 0.48)', 'rgb(150 170 240 / 0.34)', 'rgb(236 180 214 / 0.4)']
	} satisfies PaletteColours
};

export const isVibe = (value: unknown): value is Vibe =>
	typeof value === 'string' && (VIBE_IDS as readonly string[]).includes(value);

export const vibeInfo = (vibe: Vibe | null | undefined) =>
	vibe ? (VIBES.find((entry) => entry.id === vibe) ?? null) : null;

/**
 * The vibe a plan's name suggests, and the word that gave it away, or null. First match wins,
 * in this order, so "Birthday drinks" is a celebration and "Anniversary dinner" a date night.
 */
const SUGGESTIONS: [Vibe, RegExp][] = [
	['date', /\b(anniversary|date night|date|valentine'?s?|romantic|dinner for two)\b/i],
	[
		'celebrate',
		/\b(birthday|bday|b'day|celebrat\w*|graduation|engagement|wedding|farewell|milestone|christmas|new year'?s?)\b/i
	],
	[
		'party',
		/\b(party|parties|bbq|barbecue|barbie|drinks|housewarming|get[- ]together|gathering|games night|trivia|pub)\b/i
	],
	[
		'adventure',
		/\b(trip|hike|hiking|camping|camp|road trip|weekend away|holiday|ski|skiing|travel|flight|getaway|surf trip|bushwalk)\b/i
	],
	[
		'chill',
		/\b(beach|picnic|brunch|long lunch|lunch|chill|lazy|spa|pool|swim|movie night|coffee)\b/i
	]
];

export function suggestVibe(title: string): { vibe: Vibe; word: string } | null {
	for (const [vibe, pattern] of SUGGESTIONS) {
		const match = title.match(pattern);
		if (match) return { vibe, word: match[0].toLowerCase() };
	}
	return null;
}

/** The colour declarations for one look. Derived accents are re-worked where it's set. */
function declarations(colours: PaletteColours, root: boolean) {
	const accent = `--colour-accent:${colours.accent};--colour-accent-soft:color-mix(in srgb,${colours.accent} 10%,transparent);--colour-accent-edge:color-mix(in srgb,${colours.accent} 28%,transparent);--colour-accent-separator:color-mix(in srgb,${colours.accent} 46%,transparent);--colour-accent-pressed:color-mix(in oklab,${colours.accent},#000 14%);--vibe-glow:${colours.glows[0]}`;
	return root
		? `--colour-ground:${colours.ground};--glow-one:${colours.glows[0]};--glow-two:${colours.glows[1]};--glow-three:${colours.glows[2]};${accent}`
		: accent;
}

/**
 * Every vibe in both modes, as CSS. `:root:root` outranks the time of day's palette blocks
 * (`:root[data-mode][data-palette]`), whichever order they land in.
 */
export function vibeCss() {
	const looks: [string, Record<Mode, PaletteColours>][] = [
		...VIBES.map((vibe) => [vibe.id, vibe] as [string, Record<Mode, PaletteColours>]),
		['surprise', SURPRISE_LOOK]
	];
	return looks
		.flatMap(([id, colours]) =>
			(['dark', 'light'] as const).map(
				(mode) =>
					`:root:root[data-mode='${mode}'][data-vibe='${id}']{${declarations(colours[mode], true)}}` +
					`:root[data-mode='${mode}'] [data-vibe='${id}']{${declarations(colours[mode], false)}}`
			)
		)
		.join('');
}
