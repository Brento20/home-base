import type { FoodId } from '../food.js';
import type { PlaceId } from '../places.js';
import type { BinId } from './bins.js';
import type { PropId } from './props.js';
import type { LampId } from './scenery.js';
import type { OutfitId } from './suitcase.js';

/** The world is 390 × 720; y is depth (further down is nearer), and z is height off the ground. */
export interface Spot {
	x: number;
	y: number;
}
export type Point = [number, number];
export type Draw = () => void;

/** Colours: the hour's (DAY or DUSK in scissors.ts), with the place's laid over them. */
export interface Palette {
	night: boolean;
	sky: string[];
	sun: string;
	moon?: string;
	cloud: string;
	shore: string[];
	bridge: string;
	pylon: string;
	sea: string[];
	foam: string;
	wall: string[];
	grass: string[];
	tuft: string[];
	cast: string;
	drop: string;
	rim: string;
	ink: string;
	coal: string;
	coal2: string;
	rugs: string[][];
	bits: string[];
	// Only some places have these.
	leaf: string[];
	trunk?: string;
	bark?: string;
	bloom: string[];
	brick: string[];
	city: string[];
	fall: string[];
	floor: string[];
	fog: string;
	fuji: string[];
	iron: string[];
	pathc: string[];
	pink: string[];
	range: string[];
	rock: string[];
	/** Bondi's rocks, under the pool. */
	ledge: string;
	roof: string[];
	stone: string;
	van: string[];
}

/** Something on the ground, or in the air on its way there. */
export interface Loose extends Spot {
	kind: FoodId;
	z: number;
	vx: number;
	vy: number;
	vz: number;
	r: number;
	vr: number;
	/** Seconds before it can be picked up again. */
	wait: number;
	/** 0 to 1 as it's put out. */
	grow: number;
	/** Seconds an icy pole has been carried. */
	age?: number;
	gone?: boolean;
}

/** Something on his back; px, py are where it was last drawn. */
export interface Stacked {
	kind: FoodId;
	drop: number;
	age?: number;
	px?: number;
	py?: number;
}

export interface Bird extends Spot {
	vx: number;
	vy: number;
	face: number;
	walk: number;
	/** A chain of joints; the last is his head. */
	neck: (Spot & { px: number; py: number })[];
	look: number;
	tower: Stacked[];
	lean: number;
	leanV: number;
	held: { kind: FoodId; age?: number } | null;
	heldT: number;
	stun: number;
	honk: number;
	flap: number;
	hug: number;
	eye?: { x: number; y: number; vx: number; vy: number; hx?: number; hy?: number };
	/** Which way he's being sent. */
	go?: Spot;
}

export interface Nanna extends Spot {
	home: Spot;
	face: number;
	state: 'sit' | 'chase' | 'back';
	t: number;
	walk: number;
	swing: number;
	say: number;
	words: string;
}

export interface Magpie extends Spot {
	t: number;
	warn: number;
	dive: number;
	dir: number;
}
export interface Sprinkler extends Spot {
	a: number;
	w: number;
	wet?: number;
}
export interface Toddler extends Spot {
	face: number;
	walk: number;
	t: number;
	state: 'run' | 'hug' | 'rest';
	say: number;
}
/** A bike, a dodgem or a roo on its way across. */
export interface Crosser extends Spot {
	dir: number;
	t: number;
	n: number;
	z: number;
	hit: boolean;
}
/** A dog, a squirrel or a pigeon. */
export interface Crook extends Spot {
	face: number;
	state: 'away' | 'go' | 'run' | 'fly';
	t: number;
	walk: number;
	z: number;
	vx: number;
	eat: number;
	peck: boolean;
	/** The food it's after, or just somewhere to trot to. */
	to: Loose | null;
	stroll: Spot | null;
	exit: Spot;
	bag: { kind: FoodId } | null;
}
export interface Gardener extends Spot {
	i: number;
	walk: number;
	t: number;
	face: number;
	busy: boolean;
	say: number;
}

export interface Trip {
	dollars: number;
	kinds: FoodId[];
}

/** One thirty-second go. */
export interface Go {
	rnd: () => number;
	t: number;
	left: number;
	cash: number;
	loose: Loose[];
	bits: (Spot & {
		vx: number;
		vy: number;
		life: number;
		c: string;
		s: number;
		r: number;
	})[];
	pops: (Spot & { words: string; c: string; s: number; t: number })[];
	shake: number;
	spawnIn: number;
	/** On its way into the bin. */
	bank: (Spot & { kind: FoodId; t: number; i: number })[];
	best: Trip | null;
	jolt: number;
	/** What gets put out again as things go. */
	again: FoodId[];
	b: Bird;
	n: Nanna;
	mags: Magpie[];
	magIn: number[];
	sps: Sprinkler[];
	tod: Toddler | null;
	/** How a place changes his walking: slower in the surf, less grip in the rain. */
	slow?: number;
	grip?: number;
	// Each place's own trouble.
	cross?: Crosser[];
	crossIn?: number;
	crooks?: Crook[];
	wind?: { t: number; dir: number; len: number; on?: boolean } | null;
	gard?: Gardener;
	surf?: { t: number; far: number; y: number; back: boolean };
	season?: number;
	mood?: number[];
	fog?: (Spot & { v: number; k: number; a: number })[];
	heaps?: { o: Loose; k: number; gone?: boolean }[];
	heapIn?: number;
	bangIn?: number;
}

export interface Rug extends Spot {
	w: number;
	h: number;
	r: number;
	nanna?: boolean;
}

/** What a place gets to draw its backdrop with. */
export interface Kit {
	x0: number;
	x1: number;
	y0: number;
	w: number;
	h: number;
	rnd: () => number;
	/** A strip of card with a cut top edge, down to `to`. */
	strip: (y: number, edge: (x: number) => number, colour: string, to: number) => void;
	/** Scallops: how far along, how wide, how deep. */
	wave: (along: number, wide: number, deep: number) => (x: number) => number;
}

/** A piece cut once and moved about: width, height, where its middle is, and how it's drawn. */
export type Cut = [w: number, h: number, ax: number, ay: number, draw: Draw];

/** What's drawn in order of depth: things further down the grass are in front. */
export type Standing = [y: number, draw: Draw][];

/** How a place looks, what goes wrong there, and what it sounds like. */
export interface Place {
	day: Partial<Palette>;
	dusk: Partial<Palette>;
	/** Always after dark. */
	night?: boolean;
	/** Which of the two ways the rugs are laid, and whether it's mirrored. */
	layout?: number;
	flip?: boolean;
	/** Plain tarps rather than woven rugs. */
	tarp?: boolean;
	lamps?: LampId;
	bin: BinId;
	pack: OutfitId;
	props: PropId[];
	/** Where the middle of its view is, for a stamp. */
	focus?: number;
	/** How far below the usual edge its front sheet comes (a path, a pond). */
	sill?: number;
	cuts?: Record<string, Cut>;
	// The backdrop, back to front. `live` and `near` move, so they're drawn every frame.
	back: (k: Kit) => void;
	live?: (t: number, s?: Go) => void;
	front?: (k: Kit) => void;
	near?: (t: number) => void;
	lip?: (k: Kit) => void;
	/** The edge of the ground, if it isn't grass, and what's lying on it. */
	shore?: (k: Kit) => void;
	decor?: (k: Kit) => void;
	// The game.
	start?: (s: Go) => void;
	step?: (s: Go, dt: number) => void;
	under?: (s: Go, t: number) => void;
	list?: (s: Go, t: number, list: Standing) => void;
	over?: (s: Go, t: number) => void;
	/** What's heard underneath, and what's heard every few seconds (sounds.ts). */
	bed: 'water' | 'sea' | 'birds' | 'wind' | 'crowd' | 'crickets';
	calls: [name: string, every: number][];
}

export type Art = Record<PlaceId, Place>;
