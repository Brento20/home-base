/**
 * What's at the picnic: what each thing's called, what it's worth in the bin, how heavy it is and
 * how much room it takes on his back. Plain facts, so the server and the rest of the app can use
 * them without the game. The pictures are in game/food-art.ts.
 */
export interface Food {
	/** As it reads after "Got away with". */
	name: string;
	dollars: number;
	weight: number;
	height: number;
	width: number;
	/** What the bird's told when he picks up something that isn't food. */
	dud?: string;
	/** The day's big prize, and what Nanna shouts when it goes. */
	shout?: string;
	/** Only one, and it isn't put out again. */
	once?: boolean;
}

export const FOOD = {
	chips: { name: 'some hot chips', dollars: 2, weight: 0.5, height: 13, width: 24 },
	prawn: { name: 'a prawn', dollars: 4, weight: 0.5, height: 10, width: 24 },
	fairy: { name: 'fairy bread', dollars: 3, weight: 0.4, height: 8, width: 26 },
	roll: { name: 'a sausage roll', dollars: 5, weight: 0.9, height: 12, width: 28 },
	snag: { name: 'a snag in bread', dollars: 4, weight: 0.7, height: 12, width: 28 },
	lam: { name: 'a lamington', dollars: 6, weight: 0.9, height: 16, width: 20 },
	melon: { name: 'a slab of watermelon', dollars: 5, weight: 1.3, height: 15, width: 32 },
	pie: { name: 'a meat pie', dollars: 5, weight: 0.9, height: 13, width: 28 },
	bun: { name: 'a finger bun', dollars: 4, weight: 0.5, height: 13, width: 30 },
	sushi: { name: 'some sushi', dollars: 4, weight: 0.5, height: 12, width: 36 },
	banh: { name: 'a bánh mì', dollars: 7, weight: 1, height: 14, width: 35 },
	mango: { name: 'a mango', dollars: 5, weight: 0.9, height: 14, width: 26 },
	pine: { name: 'a whole pineapple', dollars: 9, weight: 1.6, height: 27, width: 22 }, // tall, so everything above it swings
	icy: { name: 'an icy pole', dollars: 9, weight: 0.4, height: 12, width: 32 }, // melts on his back
	avo: { name: 'the $14 avo toast', dollars: 14, weight: 0.5, height: 10, width: 28, once: true },
	pav: {
		name: 'the pavlova',
		dollars: 25,
		weight: 3,
		height: 22,
		width: 46,
		shout: 'NOT THE PAV!'
	},
	chook: {
		name: 'the roast chook',
		dollars: 22,
		weight: 2.4,
		height: 18,
		width: 44,
		shout: 'MY CHOOK!'
	},
	baguette: { name: 'a baguette', dollars: 7, weight: 0.8, height: 10, width: 50 }, // long, and it knows it
	brie: { name: 'a wheel of brie', dollars: 8, weight: 1.1, height: 12, width: 32 },
	bento: { name: 'a bento box', dollars: 9, weight: 1.1, height: 13, width: 36 },
	onigiri: { name: 'an onigiri', dollars: 5, weight: 0.6, height: 16, width: 22 },
	hotdog: { name: 'a hot dog', dollars: 6, weight: 0.7, height: 12, width: 34 },
	pretzel: { name: 'a pretzel', dollars: 6, weight: 0.5, height: 16, width: 28 },
	cuke: { name: 'a cucumber sandwich', dollars: 6, weight: 0.4, height: 11, width: 26 },
	acai: { name: 'a $19 açaí bowl', dollars: 10, weight: 0.8, height: 15, width: 30 },
	cupcake: { name: 'a cupcake', dollars: 5, weight: 0.5, height: 18, width: 20 },
	floss: { name: 'fairy floss', dollars: 7, weight: 0.2, height: 24, width: 24 },
	doughnut: { name: 'a hot jam doughnut', dollars: 6, weight: 0.5, height: 14, width: 26 },
	scone: { name: 'a scone with jam and cream', dollars: 6, weight: 0.6, height: 16, width: 24 },
	damper: { name: 'some damper', dollars: 6, weight: 1, height: 15, width: 32 },
	biscuit: {
		name: 'a dog biscuit',
		dollars: 0,
		weight: 0.3,
		height: 9,
		width: 26,
		dud: 'That’s a dog biscuit'
	},
	sponge: {
		name: 'the prize sponge',
		dollars: 24,
		weight: 2.2,
		height: 22,
		width: 44,
		shout: 'MY SPONGE!'
	},
	seafood: {
		name: 'the seafood platter',
		dollars: 26,
		weight: 2.8,
		height: 20,
		width: 50,
		shout: 'NOT THE LOBSTER!'
	},
	candles: {
		name: 'somebody’s birthday cake',
		dollars: 24,
		weight: 2.4,
		height: 26,
		width: 42,
		shout: 'IT’S HIS BIRTHDAY!'
	},
	lamb: {
		name: 'the roast lamb',
		dollars: 23,
		weight: 2.6,
		height: 18,
		width: 48,
		shout: 'NOT THE LAMB!'
	},
	lolly: {
		name: 'the giant lollipop',
		dollars: 23,
		weight: 1.4,
		height: 33,
		width: 30,
		shout: 'I WON THAT!'
	},
	forest: {
		name: 'the black forest cake',
		dollars: 25,
		weight: 2.6,
		height: 23,
		width: 42,
		shout: 'NOT THE CAKE!'
	},
	tea: { name: 'the high tea', dollars: 24, weight: 2, height: 31, width: 36, shout: 'MY SCONES!' },
	stew: {
		name: 'the camp oven stew',
		dollars: 24,
		weight: 3.2,
		height: 22,
		width: 38,
		shout: 'THAT’S DINNER!'
	},
	choux: {
		name: 'the croquembouche',
		dollars: 27,
		weight: 1.9,
		height: 34,
		width: 28,
		shout: 'NON!'
	},
	boat: {
		name: 'the sushi boat',
		dollars: 27,
		weight: 2.4,
		height: 19,
		width: 56,
		shout: 'NOT THE BOAT!'
	},
	pizza: {
		name: 'the whole pizza',
		dollars: 24,
		weight: 1.8,
		height: 9,
		width: 56,
		shout: 'MY SLICE!'
	},
	thong: {
		name: 'somebody’s thong',
		dollars: 0,
		weight: 0.9,
		height: 7,
		width: 30,
		dud: 'That’s a thong'
	},
	keys: {
		name: 'somebody’s car keys',
		dollars: 0,
		weight: 0.4,
		height: 6,
		width: 26,
		dud: 'Those are car keys'
	},
	stick: {
		name: 'a bare stick',
		dollars: 0,
		weight: 0.1,
		height: 4,
		width: 24,
		dud: 'Just the stick'
	}
} satisfies Record<string, Food>;

export type FoodId = keyof typeof FOOD;
export const foodOf = (id: FoodId): Food => FOOD[id];

/** An icy pole loses a dollar a second once he's got it, down to one. */
export const ICY_LASTS = FOOD.icy.dollars - 1;
export const worth = (kind: FoodId, age = 0) =>
	kind === 'icy' ? Math.max(1, FOOD.icy.dollars - Math.floor(age)) : FOOD[kind].dollars;
/** A trip to the bin: a tenth extra for every thing after the first. */
export const tripWorth = (dollars: number, things: number) =>
	Math.round(dollars * (1 + 0.1 * (things - 1)));

/** "the pavlova and 11 more" */
export function haulWords(kinds: FoodId[]): string {
	const best = [...kinds].sort((a, b) => FOOD[b].dollars - FOOD[a].dollars)[0];
	if (!best) return 'nothing';
	return kinds.length > 1 ? `${FOOD[best].name} and ${kinds.length - 1} more` : FOOD[best].name;
}
