import type { FoodId } from './food.js';

/**
 * Where the picnics are, in words: for the start screen, a postcard, the winner's choice, anywhere
 * that doesn't need the game itself. How each one looks and what goes wrong there is in
 * game/places/, one file each.
 */
export type Nuisance = 'sprinkler' | 'toddler' | 'magpie';

export interface PlaceFacts {
	name: string;
	/** After "Got away with the pavlova": "in Paris". */
	at: string;
	/** What goes wrong there, on the start screen and as the winner picks. */
	trouble: string;
	/** The extra nuisances that make sense there (all of them, unless it says). */
	extras?: Nuisance[];
	/** What only they've packed there. */
	food?: FoodId[];
	/** The big prize, where it isn't the pav or the chook. */
	prize?: FoodId;
	/** No trouble of its own, so there's always an extra nuisance. */
	quiet?: boolean;
	/** One night a year: never picked, and not one of the twelve. */
	once?: boolean;
}

const PLACE_LIST = {
	harbour: {
		name: 'The harbour',
		at: 'on the harbour',
		trouble: 'Nanna, a magpie and the bridge.',
		quiet: true
	},
	garden: {
		name: 'Botanic Garden',
		at: 'in the Botanic Garden',
		trouble: 'Sprinklers, and a gardener with a leaf blower.',
		extras: ['toddler', 'magpie'],
		food: ['cuke'],
		prize: 'sponge'
	},
	bondi: {
		name: 'Bondi Beach',
		at: 'at Bondi',
		trouble: 'Waves wash up the sand and take the food.',
		extras: ['toddler', 'magpie'],
		food: ['acai'],
		prize: 'seafood'
	},
	centennial: {
		name: 'Centennial Park',
		at: 'in Centennial Park',
		trouble: 'Kids on bikes, and nobody’s braking.',
		food: ['cupcake'],
		prize: 'candles'
	},
	sydneypark: {
		name: 'Sydney Park',
		at: 'in Sydney Park',
		trouble: 'Off-leash dogs. They want what’s on your back.',
		food: ['biscuit'],
		prize: 'lamb'
	},
	luna: {
		name: 'Luna Park',
		at: 'at Luna Park',
		trouble: 'Dodgem cars, two at a time.',
		extras: ['toddler', 'magpie'],
		food: ['floss'],
		prize: 'lolly'
	},
	stkilda: {
		name: 'St Kilda',
		at: 'in St Kilda',
		trouble: 'Melbourne. Four seasons in 30 seconds.',
		food: ['doughnut'],
		prize: 'forest'
	},
	mountains: {
		name: 'Blue Mountains',
		at: 'in the Blue Mountains',
		trouble: 'Fog rolls in and hides the food.',
		food: ['scone'],
		prize: 'tea'
	},
	outback: {
		name: 'The outback',
		at: 'in the outback',
		trouble: 'Roos coming through, and it’s blowing a gale.',
		extras: ['toddler', 'magpie'],
		food: ['damper'],
		prize: 'stew'
	},
	paris: {
		name: 'Paris',
		at: 'in Paris',
		trouble: 'Pigeons eat it before you do. Scare them off.',
		food: ['baguette', 'brie'],
		prize: 'choux'
	},
	tokyo: {
		name: 'Tokyo',
		at: 'in Tokyo',
		trouble: 'Blossom season. Petals bury the food.',
		food: ['bento', 'onigiri'],
		prize: 'boat'
	},
	newyork: {
		name: 'Central Park',
		at: 'in Central Park',
		trouble: 'Squirrels run off with it. Bump one and it lets go.',
		food: ['hotdog', 'pretzel'],
		prize: 'pizza'
	},
	eve: {
		name: 'New Year’s Eve',
		at: 'on New Year’s Eve',
		trouble: 'Fireworks. Every bang rattles your pile.',
		prize: 'choux',
		once: true
	}
} satisfies Record<string, PlaceFacts>;

export type PlaceId = keyof typeof PLACE_LIST;
export const PLACES: Record<PlaceId, PlaceFacts> = PLACE_LIST;
/** The twelve anyone can pick, in the order they're shown. */
export const PLACE_IDS = (Object.keys(PLACES) as PlaceId[]).filter((id) => !PLACES[id].once);
export const isPlace = (id: string): id is PlaceId => Object.hasOwn(PLACES, id);

export const NUISANCES: Record<Nuisance, string> = {
	sprinkler: 'The sprinkler’s on.',
	toddler: 'There’s a toddler, and he loves birds.',
	magpie: 'There are two magpies.'
};
