/**
 * The mahjong table: twelve ivory-and-jade tiles on felt, in three.js with Rapier physics. Grown
 * from prototypes/mahjong (where the look was tuned), as a module the game page starts and stops.
 *
 * A game is three rounds of six pairs. Each round the tiles fall face down and you wash them by
 * drawing circles (only your finger moves them: a still finger means still tiles, and a quick
 * flick glides for a third of a second), or tap Shuffle. How they land is in landings.ts, the
 * timber tray they wash in is tray.ts, and what you hear is sounds.ts. Deal lines them up, and you flip two at
 * a time to find the pairs. The page keeps the score and talks to the server; this draws, moves
 * and tells the page what happened (events), and can lay out a saved board exactly as it was.
 *
 * It only draws while something moves, so a table left alone costs nothing.
 */

import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import FACE_LIST from './faces.json';
import { landingsFor, land, type Drop, type Landing } from './landings.js';
import { LOOK, readTheme, type Look, type Theme } from './look.js';
import { newDeck, type SavedBoard } from './saved.js';
import { createSounds, type Knock } from './sounds.js';
import { rackX, TRAY } from './tray-size.js';
import { createTray } from './tray.js';

export type { SavedBoard } from './saved.js';

export interface Face {
	name: string;
	group: string;
	svg: string;
}

const FACES = FACE_LIST as Face[];
const FACE_BY_NAME = new Map(FACES.map((face) => [face.name, face]));

export type Phase = 'loading' | 'drop' | 'wash' | 'settle' | 'play' | 'finished' | 'treasure';

export interface SlotState {
	/** The face, only while it's turned up. */
	face: string | null;
	up: boolean;
	gone: boolean;
}

export interface TableState {
	phase: Phase;
	round: number;
	flips: number;
	/** How washed the tiles are, 0..1: Deal appears at 1. */
	washed: number;
	hint: string;
	slots: SlotState[];
}

export interface TableEvents {
	change: (state: TableState) => void;
	/** The first touch of a game (the page starts it on the server then, not on opening). */
	touched: () => void;
	/** Something worth keeping happened: dealt, a turn played, a round finished. */
	save: (board: SavedBoard, flips: number) => void;
	/** The last pair of the third round. */
	finished: (flips: number) => void;
	/** A short line for screen readers. */
	announce: (text: string) => void;
	/** The treasure tile was tapped (not dragged). */
	treasureTap: () => void;
}

export interface Table {
	/** Lays out a saved game (or a new one, with null), round and table as they were. */
	/**
	 * Lays out a saved game (or a new one, with null), round and table as they were. With
	 * `reward: false` (a game just for fun) the last pair simply clears: no treasure.
	 */
	load: (board: SavedBoard | null, flips: number, options?: { reward?: boolean }) => Promise<void>;
	shuffle: () => void;
	deal: () => void;
	/** Sound on or off. */
	sound: (on: boolean) => void;
	/** Turns over the tile in a slot (the buttons for keyboards and screen readers). */
	pickSlot: (slot: number) => void;
	/** The table dims and one face-down tile, twice the size, settles in the middle. */
	presentTreasure: (options?: { instant?: boolean }) => Promise<void>;
	/** What's under it (known once the server has drawn it). */
	setTreasureFace: (face: string) => Promise<void>;
	/** Turns it over (about 420 ms). Resolves as it lands. */
	turnTreasure: () => Promise<void>;
	/** A treasure already turned over, face up in the middle at once. */
	showTreasure: (face: string) => Promise<void>;
	/** Turns the tile on show to its back, or back to its face (the reader's button). */
	turnOver: () => Promise<void>;
	/** The tile on show, as an image. */
	snapshot: (type?: string, quality?: number) => string;
	pause: () => void;
	resume: () => void;
	/** Room the page keeps for its bar and footer, in pixels, so no tile hides under them. */
	setInsets: (top: number, bottom: number) => void;
	destroy: () => void;
	/** The look, and a way to apply changes to it (the development editor). */
	look: Look;
	applyLook: (look?: Look) => void;
	bench: (ms?: number) => Promise<Record<string, unknown>>;
}

/** A face by name, for drawings outside the table (the cabinet). */
export const faceSvg = (name: string) => FACE_BY_NAME.get(name)?.svg;

export async function createTable(
	host: HTMLElement,
	events: TableEvents,
	options: {
		reduceMotion?: boolean;
		/** One tile on its own, no table, on a see-through background (the reader). */
		showcase?: boolean;
	} = {}
): Promise<Table> {
	const REDUCE = Boolean(options.reduceMotion);
	const SHOWCASE = Boolean(options.showcase);
	const sounds = createSounds();
	const P: Look = structuredClone(LOOK);
	// What the theme asks of the lights, before the look scales it.
	const TH = {
		key: 1.2,
		shadow: 0.85,
		fill: 0.3,
		pool: 2.1,
		hemi: 0.3,
		rim: 0.5,
		exposure: 1.02,
		blob: 0.78
	};
	const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));
	const timers = new Set<ReturnType<typeof setTimeout>>();
	const later = (fn: () => void, ms: number) => {
		const id = setTimeout(() => {
			timers.delete(id);
			if (!destroyed) fn();
		}, ms);
		timers.add(id);
	};
	const wait = (ms: number) => new Promise<void>((resolve) => later(resolve, ms));
	let destroyed = false;

	// Renderer ------------------------------------------------------------------------------------
	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		alpha: true,
		powerPreference: 'high-performance'
	});
	let pixelRatio = Math.min(devicePixelRatio, 2);
	renderer.setPixelRatio(pixelRatio);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.NeutralToneMapping;
	renderer.toneMappingExposure = 1.02;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	const canvas = renderer.domElement;
	canvas.className = 'mahjong-canvas';
	canvas.setAttribute('aria-hidden', 'true');
	// On a page that scrolls, vertical swipes stay the page's; sideways ones turn the tile.
	if (SHOWCASE) canvas.style.touchAction = 'pan-y';
	host.prepend(canvas);
	const scene = new THREE.Scene();
	scene.background = new THREE.Color('#0b0807');

	// Lighting: a soft studio -----------------------------------------------------------------------
	// The environment is what the polished surfaces reflect: a soft dome, a tall window, light from
	// behind you, a warm lamp to one side and the felt below. Too even a light made jade plastic.
	function studio(th: {
		felt: THREE.Color;
		sky: THREE.Color;
		softbox: THREE.Color;
		side: THREE.Color;
		sideX: number;
	}) {
		const env = new THREE.Scene();
		const dome = new THREE.Mesh(
			new THREE.SphereGeometry(30, 32, 16),
			new THREE.ShaderMaterial({
				side: THREE.BackSide,
				depthWrite: false,
				uniforms: { lo: { value: th.felt }, hi: { value: th.sky } },
				vertexShader:
					'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
				fragmentShader:
					'uniform vec3 lo, hi; varying vec3 p; void main(){ float t = smoothstep(-0.2, 1.0, p.y); gl_FragColor = vec4(mix(lo * 0.6, hi, t), 1.0); }'
			})
		);
		env.add(dome);
		const panel = (
			w: number,
			h: number,
			colour: THREE.Color,
			k: number,
			pos: THREE.Vector3,
			feather = 0.45
		) => {
			const mesh = new THREE.Mesh(
				new THREE.PlaneGeometry(w, h),
				new THREE.ShaderMaterial({
					side: THREE.DoubleSide,
					uniforms: { c: { value: colour.clone().multiplyScalar(k) } },
					vertexShader:
						'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
					fragmentShader: `uniform vec3 c; varying vec2 vUv; void main(){
						vec2 e = min(vUv, 1.0 - vUv); float a = smoothstep(0.0, ${feather.toFixed(3)}, min(e.x, e.y));
						gl_FragColor = vec4(c * a, 1.0); }`
				})
			);
			mesh.position.copy(pos);
			mesh.lookAt(0, 0, 0);
			env.add(mesh);
		};
		// One tall soft window for the polish to bend, light from behind you, and a low warm lamp.
		panel(2.6, 10, th.softbox, 1.9, new THREE.Vector3(-3.6, 9, -4.6), 0.4);
		panel(9, 3, th.softbox, 1.6, new THREE.Vector3(0, 6, 9), 0.4);
		panel(5, 5, th.side, 1.3, new THREE.Vector3(th.sideX * 9, 3, -3));
		panel(30, 30, th.felt, 0.6, new THREE.Vector3(0, -6, 0), 0.02);
		return env;
	}
	const pmrem = new THREE.PMREMGenerator(renderer);
	let envTex: THREE.Texture | null = null;

	const key = new THREE.DirectionalLight('#fff3e2', 1.2);
	key.position.set(-6.5, 10, 2.5);
	key.castShadow = true;
	key.shadow.mapSize.set(1024, 1024);
	key.shadow.radius = 5;
	key.shadow.bias = -0.0003;
	key.shadow.normalBias = 0.02;
	Object.assign(key.shadow.camera, {
		left: -4.4,
		right: 4.4,
		top: 5.4,
		bottom: -5.4,
		near: 4,
		far: 21
	});
	key.shadow.intensity = 0.85;
	scene.add(key);
	const pool = new THREE.SpotLight('#ffeed6', 2.1, 0, 0.46, 1, 0);
	pool.position.set(0, 13, 1);
	scene.add(pool, pool.target);
	const fill = new THREE.DirectionalLight('#f2f5ff', 0.3);
	fill.position.set(6, 5, 7);
	scene.add(fill);
	const side = new THREE.DirectionalLight('#ffffff', 0.3);
	scene.add(side);
	const hemi = new THREE.HemisphereLight('#fff6ea', '#1d5a3e', 0.3);
	scene.add(hemi);
	const rimLight = new THREE.DirectionalLight('#d2e2ff', 0.5);
	rimLight.position.set(5, 3.2, -8);
	scene.add(rimLight);
	// The treasure's own light: a soft pool on the middle of the table as the rest dims.
	const stage = new THREE.SpotLight('#fff4e4', 0, 0, 0.32, 1, 0);
	stage.position.set(-0.6, 11, 2.6);
	stage.target.position.set(0, 0, 0);
	scene.add(stage, stage.target);

	// Textures --------------------------------------------------------------------------------------
	function rng(seed: number) {
		let s = seed >>> 0;
		return () => {
			s = (s + 0x6d2b79f5) >>> 0;
			let t = s;
			t = Math.imul(t ^ (t >>> 15), t | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}
	function hash(x: number, y: number, s: number) {
		let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
		h = Math.imul(h ^ (h >>> 13), 1274126177);
		return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
	}
	function vnoise(x: number, y: number, s: number, per: number) {
		const ix = Math.floor(x);
		const iy = Math.floor(y);
		let tx = x - ix;
		let ty = y - iy;
		tx = tx * tx * (3 - 2 * tx);
		ty = ty * ty * (3 - 2 * ty);
		const m = (v: number) => ((v % per) + per) % per;
		const a = hash(m(ix), m(iy), s);
		const b = hash(m(ix + 1), m(iy), s);
		const c = hash(m(ix), m(iy + 1), s);
		const d = hash(m(ix + 1), m(iy + 1), s);
		return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
	}
	function fbm(x: number, y: number, s: number, per: number, octaves: number) {
		let v = 0;
		let a = 0.5;
		let f = 1;
		let total = 0;
		for (let o = 0; o < octaves; o++) {
			v += vnoise(x * f, y * f, s + o, per * f) * a;
			total += a;
			a *= 0.5;
			f *= 2;
		}
		return v / total;
	}
	const sstep = (e0: number, e1: number, x: number) => {
		const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
		return t * t * (3 - 2 * t);
	};
	function paintCanvas(w: number, h: number, paint: (x: number, y: number) => number[]) {
		const c = document.createElement('canvas');
		c.width = w;
		c.height = h;
		const context = c.getContext('2d')!;
		const img = context.createImageData(w, h);
		for (let i = 0; i < w * h; i++) {
			const [r, g, b] = paint(i % w, Math.floor(i / w));
			img.data[i * 4] = r;
			img.data[i * 4 + 1] = g;
			img.data[i * 4 + 2] = b;
			img.data[i * 4 + 3] = 255;
		}
		context.putImageData(img, 0, 0);
		return c;
	}
	function tex(source: HTMLCanvasElement, colour = true, wrap = true) {
		const t = new THREE.CanvasTexture(source);
		if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
		if (colour) t.colorSpace = THREE.SRGBColorSpace;
		t.anisotropy = 8;
		return t;
	}
	// Surface wear lives in the gloss, not the colour: broad soft smudges and a very fine grain.
	function wearRoughness(size: number, base: number, spread: number, seed: number) {
		return tex(
			paintCanvas(size, size, (x, y) => {
				const u = (x / size) * 4;
				const v = (y / size) * 4;
				const smudge = fbm(u, v, seed, 4, 4);
				const fine = vnoise(u * 48, v * 48, seed + 9, 192) - 0.5;
				const r = (base + (smudge - 0.5) * spread * 0.7 + fine * spread * 0.35) * 255;
				return [r, r, r];
			}),
			false
		);
	}
	// Warm ivory: soft tonal drift, the faintest growth lines, honey drifts in the cream.
	const IS = 256;
	const ivoryCanvas = paintCanvas(IS, IS, (x, y) => {
		const drift = fbm((x / IS) * 3, (y / IS) * 3, 3, 3, 4);
		const lines = Math.sin((y + drift * 50) * 0.3) * 0.5 + 0.5;
		const honey = sstep(0.5, 0.85, fbm((x / IS) * 2 + 7, (y / IS) * 2, 5, 2, 3)) * 0.55;
		const v = 0.975 + (drift - 0.5) * 0.05 + lines * 0.008;
		const cream = [250, 245, 232];
		const warm = [240, 221, 184];
		return cream.map((c, k) => (c + (warm[k] - c) * honey) * v);
	});
	const ivoryMap = tex(ivoryCanvas);
	const ivoryRough = wearRoughness(256, 0.38, 0.1, 21);
	await breathe();
	// Fine directional grain and pores, as a height field (normal map, and baked into the faces).
	const GS = 256;
	const grainH = new Float32Array(GS * GS);
	for (let y = 0; y < GS; y++)
		for (let x = 0; x < GS; x++) {
			const wob = vnoise((x / GS) * 6, (y / GS) * 6, 91, 6) * 6;
			const grain =
				vnoise((x / GS) * 4, ((y + wob) / GS) * 40, 93, 4) * 0.75 +
				vnoise((x / GS) * 10, ((y + wob) / GS) * 72, 95, 10) * 0.25;
			grainH[y * GS + x] = grain + (hash(x, y, 97) > 0.996 ? -0.9 : 0);
		}
	const grainNormal = tex(
		paintCanvas(GS, GS, (x, y) => {
			const hx = grainH[y * GS + ((x + 1) % GS)] - grainH[y * GS + ((x + GS - 1) % GS)];
			const hy = grainH[((y + 1) % GS) * GS + x] - grainH[((y + GS - 1) % GS) * GS + x];
			const nx = -hx * 1.2;
			const ny = hy * 1.2;
			const l = Math.hypot(nx, ny, 1);
			return [
				((nx / l) * 0.5 + 0.5) * 255,
				((ny / l) * 0.5 + 0.5) * 255,
				((1 / l) * 0.5 + 0.5) * 255
			];
		}),
		false
	);
	grainNormal.repeat.set(1.5, 1.5);
	const jadeRough = wearRoughness(256, 0.2, 0.05, 41);
	await breathe();
	// Jade: soft cloudy marbling inside, sparse mineral flecks, a little drift in saturation. One
	// large field; each tile shows its own patch of it. The greens sit close together on purpose:
	// wider apart, twelve tiles at once were too busy.
	const JS = 512;
	const JP = 4;
	const jadeMap = tex(
		paintCanvas(JS, JS, (x, y) => {
			const u = (x / JS) * JP;
			const v = (y / JS) * JP;
			const q1 = fbm(u, v, 11, JP, 4);
			const q2 = fbm(u + 5.2, v + 1.3, 23, JP, 4);
			const n = fbm(u + 1.2 * q1, v + 1.2 * q2, 37, JP, 5);
			const cloud = sstep(0.58, 0.88, fbm(u + 2 * q2, v + 2 * q1, 61, JP, 4)) * 0.1;
			const ridge =
				1 - Math.abs(fbm(u * 0.5 + 1.6 * q1, v * 0.5 + 1.6 * q2, 131, JP / 2, 5) * 2 - 1);
			const wisp = sstep(0.8, 1, ridge) ** 2 * 0.17 + cloud;
			const fleck = hash(x, y, 81) > 0.99945;
			const dark = [6, 74, 54];
			const mid = [9, 92, 67];
			const light = [20, 112, 82];
			const pale = [120, 180, 150];
			const t = sstep(0.3, 0.72, n);
			return dark.map((c, k) => {
				let col = t < 0.5 ? c + (mid[k] - c) * t * 2 : mid[k] + (light[k] - mid[k]) * (t - 0.5) * 2;
				col += (pale[k] - col) * wisp;
				if (fleck) col += (pale[k] - col) * 0.4;
				return col;
			});
		})
	);
	await breathe();
	const jadeDetail = tex(
		paintCanvas(JS, JS, (x, y) => {
			const u = (x / JS) * JP;
			const v = (y / JS) * JP;
			const milky = sstep(0.56, 0.86, fbm(u * 1.4 + 9, v * 1.4, 103, JP * 1.4, 4));
			const ridge = 1 - Math.abs(fbm(u * 0.8, v * 0.8, 107, JP * 0.8, 4) * 2 - 1);
			const vein =
				sstep(0.9, 0.985, ridge) * sstep(0.35, 0.65, fbm(u * 0.6 + 2, v * 0.6, 109, JP * 0.6, 2));
			const dens = fbm(u * 0.6 + 5, v * 0.6 + 1, 113, JP * 0.6, 3);
			return [milky * 255, vein * 255, dens * 255];
		}),
		false
	);
	await breathe();
	// Around the tray the table is just the app's own ground, there to catch the shadows.
	const table = new THREE.Mesh(
		new THREE.PlaneGeometry(60, 60),
		new THREE.MeshPhysicalMaterial({
			roughness: 1,
			metalness: 0,
			sheen: 1,
			sheenRoughness: 0.85,
			sheenColor: new THREE.Color('#ffffff')
		})
	);
	table.position.y = -0.01;
	table.rotation.x = -Math.PI / 2;
	table.visible = !SHOWCASE;
	table.receiveShadow = true;
	scene.add(table);
	const tray = SHOWCASE ? null : createTray(scene, rng(4242), renderer);
	await breathe();

	// The tile: 38 × 28 × 20 mm, a quarter of it green ---------------------------------------------
	// Corners rounded 2.5 mm in plan, edges softened with a 1.1 mm rounded bevel.
	const MM = 1 / 28;
	const W = 28 * MM;
	const L = 38 * MM;
	const T = 20 * MM;
	const JDT = T * 0.25;
	const IVT = T - JDT;
	const GAP = 0.22;
	const CORNER = 2.5 * MM;
	const BEV = 1.1 * MM;
	const REST = T / 2;
	const SEAM = -T / 2 + JDT;
	// Tops and bottoms take 0..1 across the whole tile, so the face lines up; sides their own lengths.
	const tileUV = {
		generateTopUV(_g: THREE.ExtrudeGeometry, v: number[], a: number, b: number, c: number) {
			return [a, b, c].map(
				(k) => new THREE.Vector2((v[k * 3] + W / 2) / W, (v[k * 3 + 1] + L / 2) / L)
			);
		},
		generateSideWallUV(
			_g: THREE.ExtrudeGeometry,
			v: number[],
			a: number,
			b: number,
			c: number,
			d: number
		) {
			const at = (k: number) => [v[k * 3], v[k * 3 + 1], v[k * 3 + 2]];
			const [A, B, C, D] = [a, b, c, d].map(at);
			const alongX = Math.abs(A[1] - B[1]) < Math.abs(A[0] - B[0]);
			return [A, B, C, D].map((p) => new THREE.Vector2(alongX ? p[0] : p[1], p[2]));
		}
	};
	function slab(bottom: number, top: number) {
		const w = W / 2 - BEV;
		const l = L / 2 - BEV;
		const r = CORNER - BEV;
		const sh = new THREE.Shape();
		sh.moveTo(-w + r, -l);
		sh.lineTo(w - r, -l);
		sh.quadraticCurveTo(w, -l, w, -l + r);
		sh.lineTo(w, l - r);
		sh.quadraticCurveTo(w, l, w - r, l);
		sh.lineTo(-w + r, l);
		sh.quadraticCurveTo(-w, l, -w, l - r);
		sh.lineTo(-w, -l + r);
		sh.quadraticCurveTo(-w, -l, -w + r, -l);
		const g = new THREE.ExtrudeGeometry(sh, {
			depth: top - bottom - 2 * BEV,
			bevelEnabled: true,
			bevelThickness: BEV,
			bevelSize: BEV,
			bevelSegments: 4,
			curveSegments: 6,
			UVGenerator: tileUV
		});
		g.rotateX(-Math.PI / 2);
		g.translate(0, bottom + BEV, 0);
		g.computeVertexNormals();
		return g;
	}
	// The two layers overlap by most of a bevel, so they meet in a fine line rather than a groove.
	const BURY = BEV * 0.8;
	const ivoryGeo = slab(SEAM - BURY, T / 2);
	const jadeGeo = slab(-T / 2, SEAM + BURY);
	// Each tile darkens a little near its neighbours and near the felt: one shared list of tiles.
	const AO = {
		tiles: { value: Array.from({ length: 20 }, () => new THREE.Vector4(0, 0, 0, -9)) },
		count: { value: 0 }
	};
	// One set of uniforms for every tile material, so a change of look reaches every tile at once.
	const U = {
		uKeyDir: { value: new THREE.Vector3(-0.5, 0.8, 0.2) },
		uKeyColor: { value: new THREE.Color(1, 1, 1) },
		uAoStrength: { value: 0.6 },
		uAoRadius: { value: 0.34 },
		uJadeSss: { value: 0.55 },
		uJadeSssColor: { value: new THREE.Color('#3fbf86') },
		uJadeWrap: { value: 0.5 },
		uJadeDistort: { value: 0.35 },
		uJadePower: { value: 3 },
		uJadeEdge: { value: 0.35 },
		uJadeDepth: { value: 0.25 },
		uJadeParallax: { value: 0.035 },
		uJadeDeepMix: { value: 0.45 },
		uJadeDetail: { value: jadeDetail },
		uJadeCloud: { value: 0.32 },
		uJadeMilky: { value: 0.18 },
		uJadeDensity: { value: 0.28 },
		uJadeVeins: { value: 0.12 },
		uJadeMicro: { value: 0.06 },
		uJadeIncDepth: { value: 0.45 },
		uJadeTileVar: { value: 0.15 },
		uBoneSss: { value: 0.25 },
		uBoneSssColor: { value: new THREE.Color('#ffb27a') },
		uBoneWarmShadow: { value: 0.08 },
		uBoneEdge: { value: 0.35 },
		uBoneAge: { value: 1 },
		uBoneGreen: { value: 0.12 },
		uJadeTint: { value: new THREE.Color('#0d6b47') }
	};
	const f4 = (n: number) => n.toFixed(4);
	function tileShader<M extends THREE.MeshPhysicalMaterial>(mat: M, ivory: boolean): M {
		mat.onBeforeCompile = (sh) => {
			sh.uniforms.uTiles = AO.tiles;
			sh.uniforms.uTileCount = AO.count;
			Object.assign(sh.uniforms, U);
			sh.uniforms.uTileVar = {
				value: (mat.userData.tileVar as THREE.Vector3) || new THREE.Vector3()
			};
			sh.vertexShader = sh.vertexShader
				.replace(
					'#include <common>',
					'#include <common>\nvarying vec3 vAoWorld;\nvarying vec3 vLocal;\nvarying vec3 vViewObj;\nvarying vec3 vObjN;\nvarying vec3 vAxisX;\nvarying vec3 vAxisZ;'
				)
				.replace(
					'#include <project_vertex>',
					`#include <project_vertex>
					vAoWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vLocal = transformed; vObjN = objectNormal;
					vAxisX = normalMatrix * vec3(1.0, 0.0, 0.0); vAxisZ = normalMatrix * vec3(0.0, 0.0, 1.0);
					vViewObj = transformed - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;`
				);
			let f = sh.fragmentShader.replace(
				'#include <common>',
				`#include <common>
				${ivory ? '#define TILE_BONE' : '#define TILE_JADE'}
				varying vec3 vAoWorld; varying vec3 vLocal; varying vec3 vViewObj; varying vec3 vObjN; varying vec3 vAxisX; varying vec3 vAxisZ;
				uniform vec4 uTiles[20]; uniform int uTileCount; uniform float uAoStrength, uAoRadius;
				uniform vec3 uKeyDir, uKeyColor;
				uniform float uJadeSss, uJadeWrap, uJadeDistort, uJadePower, uJadeEdge, uJadeDepth, uJadeParallax, uJadeDeepMix; uniform vec3 uJadeSssColor;
				uniform sampler2D uJadeDetail; uniform float uJadeCloud, uJadeMilky, uJadeDensity, uJadeVeins, uJadeMicro, uJadeIncDepth, uJadeTileVar; uniform vec3 uTileVar;
				uniform float uBoneSss, uBoneWarmShadow, uBoneEdge, uBoneAge, uBoneGreen; uniform vec3 uBoneSssColor, uJadeTint;
				#ifdef USE_MAP
				uniform mat3 mapTransform;
				#endif
				float tileThin() {
					vec3 la = abs(vLocal);
					float nx = smoothstep(${f4(W / 2 - 0.08)}, ${f4(W / 2)}, la.x), nz = smoothstep(${f4(L / 2 - 0.08)}, ${f4(L / 2)}, la.z);
					float ny = smoothstep(${f4(T / 2 - 0.07)}, ${f4(T / 2)}, la.y);
					return max(max(nx * nz, nx * ny), nz * ny);
				}`
			);
			// Jade: a polished surface over a few millimetres of cloudy stone, seen at two depths.
			f = f.replace(
				'#include <map_fragment>',
				`float jadeDensity = 0.5;
				#ifdef TILE_JADE
					#ifdef USE_MAP
						vec4 shallowC = texture2D(map, vMapUv);
						vec3 vo = normalize(vViewObj);
						float onBroad = smoothstep(0.6, 0.95, abs(vObjN.y));
						vec2 offDir = vec2(vo.x, -vo.z) / max(abs(vo.y), 0.3) * onBroad;
						vec4 deepC = texture2D(map, vMapUv + mat2(mapTransform) * offDir * uJadeParallax, 1.5);
						vec3 jadeC = mix(shallowC.rgb, deepC.rgb * 0.78, uJadeDeepMix);
						vec3 flatC = texture2D(map, vMapUv, 7.0).rgb;
						jadeC = mix(flatC * mix(0.78, 1.0, 1.0 - uJadeDeepMix), jadeC, clamp(uJadeCloud / 0.32, 0.0, 3.0));
						vec3 det = texture2D(uJadeDetail, vMapUv + mat2(mapTransform) * offDir * uJadeIncDepth * 0.1).rgb;
						jadeC *= 1.0 - (det.b - 0.5) * uJadeDensity * 1.2;
						jadeC = mix(jadeC, jadeC * 1.55 + vec3(0.04, 0.08, 0.06), det.r * uJadeMilky);
						jadeC += vec3(0.035, 0.085, 0.06) * det.g * uJadeVeins * 3.0;
						jadeC *= 1.0 + uTileVar * uJadeTileVar;
						jadeDensity = det.b;
						float thinJ = tileThin();
						jadeC = mix(jadeC * (1.0 - uJadeDepth * 0.5), jadeC * 1.35 + vec3(0.01, 0.03, 0.02), thinJ * uJadeEdge);
						diffuseColor.rgb *= jadeC;
					#endif
				#else
					#include <map_fragment>
				#endif`
			);
			f = f.replace(
				'#include <roughnessmap_fragment>',
				`#ifdef TILE_JADE
					float roughnessFactor = roughness * 0.2 + (texture2D(roughnessMap, vRoughnessMapUv).g - 0.2) * (uJadeMicro / 0.05);
					roughnessFactor = clamp(roughnessFactor, 0.02, 1.0);
				#else
					#include <roughnessmap_fragment>
				#endif`
			);
			// Bone ages warmer toward its base, where it meets the jade.
			f = f.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				#ifdef TILE_BONE
					float hB = smoothstep(${f4(SEAM)}, ${f4(SEAM + IVT * 0.9)}, vLocal.y);
					diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.94, 0.88, 0.76), vec3(1.0), hB), uBoneAge);
				#endif`
			);
			// A polished tile is never dead flat: a slight crown, so its reflections curve.
			f = f.replace(
				'#include <clearcoat_normal_fragment_maps>',
				`#include <clearcoat_normal_fragment_maps>
				vec2 crown = vec2(vLocal.x, vLocal.z * 0.8) * ${ivory ? '0.05' : '0.12'} * smoothstep(0.8, 1.0, abs(vObjN.y));
				${ivory ? '' : 'crown += uTileVar.xy * 0.035 * step(0.8, abs(vObjN.y));'}
				vec3 crowned = normalize(vAxisX) * crown.x + normalize(vAxisZ) * crown.y;
				normal = normalize(normal + crowned);
				clearcoatNormal = normalize(clearcoatNormal + crowned);`
			);
			f = f.replace(
				'#include <aomap_fragment>',
				`#include <aomap_fragment>
				float aoN = 1.0;
				for (int i = 0; i < 20; i++) {
					if (i >= uTileCount) break;
					vec4 c = uTiles[i]; vec2 d2 = vAoWorld.xz - c.xy; float cs = cos(c.z), sn = sin(c.z);
					vec2 l = vec2(cs * d2.x - sn * d2.y, sn * d2.x + cs * d2.y);
					vec2 q = abs(l) - vec2(${f4(W / 2)}, ${f4(L / 2)});
					float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
					if (vAoWorld.y < c.w + 0.02) { float o = clamp(1.0 - dist / uAoRadius, 0.0, 1.0) * smoothstep(0.004, 0.05, dist); aoN *= 1.0 - o * o * uAoStrength; }
				}
				aoN *= mix(1.0 - uAoStrength * 0.5, 1.0, smoothstep(0.0, 0.24, vAoWorld.y));
				reflectedLight.indirectDiffuse *= aoN; reflectedLight.indirectSpecular *= aoN; reflectedLight.directDiffuse *= mix(1.0, aoN, 0.45);
				vec3 Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz), Vw = normalize(cameraPosition - vAoWorld), Lw = normalize(uKeyDir);
				float thinT = tileThin();
				#ifdef TILE_JADE
					float wrapJ = saturate((dot(Nw, Lw) + uJadeWrap) / (1.0 + uJadeWrap)) - saturate(dot(Nw, Lw));
					float backJ = pow(saturate(dot(Vw, -normalize(Lw + Nw * uJadeDistort))), uJadePower);
					float dens = (0.65 + 0.7 * dot(diffuseColor.rgb, vec3(2.2, 1.0, 1.6))) * (1.0 - (jadeDensity - 0.5) * uJadeDensity * 1.5);
					vec3 sss = uJadeSssColor * uKeyColor * (wrapJ * 0.6 + 0.2 + backJ * (0.5 + thinT * 1.8)) * dens;
					reflectedLight.indirectDiffuse += sss * uJadeSss * aoN;
					// Light goes in on the bright side and glows out on the far one, and round the edge.
					float away = smoothstep(-0.15, 0.75, dot(vLocal.xz, -normalize(uKeyDir.xz)));
					float sideJ = 1.0 - smoothstep(0.6, 1.0, abs(vObjN.y));
					reflectedLight.indirectDiffuse += vec3(0.10, 0.62, 0.36) * uKeyColor * (away * away * 0.10 + sideJ * 0.16) * (0.5 + jadeDensity);
				#endif
				#ifdef TILE_BONE
					float wrapB = saturate((dot(Nw, Lw) + 0.6) / 1.6) - saturate(dot(Nw, Lw));
					reflectedLight.indirectDiffuse += uBoneSssColor * uKeyColor * wrapB * uBoneSss * diffuseColor.rgb;
					reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.82, 0.6) * uBoneWarmShadow * aoN;
					float rimB = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
					reflectedLight.indirectDiffuse += vec3(1.0, 0.85, 0.64) * rimB * thinT * uBoneEdge * diffuseColor.rgb;
					float nearJade = 1.0 - smoothstep(${f4(SEAM)}, ${f4(SEAM + 0.16)}, vLocal.y);
					reflectedLight.indirectDiffuse += uJadeTint * nearJade * uBoneGreen * diffuseColor.rgb;
				#endif`
			);
			sh.fragmentShader = f;
		};
		mat.customProgramCacheKey = () => 'tile-v3-' + (ivory ? 'bone' : 'jade');
		return mat;
	}

	const ivoryMat = tileShader(
		new THREE.MeshPhysicalMaterial({
			map: ivoryMap,
			roughnessMap: ivoryRough,
			roughness: 1,
			metalness: 0,
			normalMap: grainNormal,
			normalScale: new THREE.Vector2(0.12, 0.12),
			clearcoat: 0.14,
			clearcoatRoughness: 0.28,
			ior: 1.54
		}),
		true
	);
	ivoryMap.repeat.set(1.2, 1.2);
	const jadeBase = new THREE.MeshPhysicalMaterial({
		map: jadeMap,
		roughnessMap: jadeRough,
		roughness: 1,
		metalness: 0,
		clearcoat: 0.5,
		clearcoatRoughness: 0.26,
		// A leaning tile caught the whole lamp and went grey.
		specularIntensity: 0.5,
		ior: 1.65
	});

	// Carved faces: the drawing cut into the bone and filled with paint, polished over.
	const FW = 440;
	const FH = Math.round((FW * L) / W);
	const faceMats = new Map<string, THREE.MeshPhysicalMaterial>();
	const faceLoads = new Map<string, Promise<THREE.MeshPhysicalMaterial>>();
	function blur(src: Float32Array, w: number, h: number, r: number) {
		const tmp = new Float32Array(w * h);
		const out = new Float32Array(w * h);
		const k = 2 * r + 1;
		for (let y = 0; y < h; y++) {
			let acc = 0;
			for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
			for (let x = 0; x < w; x++) {
				tmp[y * w + x] = acc / k;
				acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
			}
		}
		for (let x = 0; x < w; x++) {
			let acc = 0;
			for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
			for (let y = 0; y < h; y++) {
				out[y * w + x] = acc / k;
				acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
			}
		}
		return out;
	}
	const ivoryRoughCanvas = ivoryRough.image as HTMLCanvasElement;
	function loadFace(name: string): Promise<THREE.MeshPhysicalMaterial> {
		const known = faceLoads.get(name);
		if (known) return known;
		const face = FACE_BY_NAME.get(name);
		const promise = new Promise<THREE.MeshPhysicalMaterial>((resolve, reject) => {
			if (!face) return reject(new Error(`No tile face called ${name}`));
			const img = new Image();
			img.onerror = () => reject(new Error(`The ${name} face didn't load`));
			img.onload = () => {
				const ink = document.createElement('canvas');
				ink.width = FW;
				ink.height = FH;
				const ix = ink.getContext('2d', { willReadFrequently: true })!;
				const iw = FW * 0.93;
				const ih = (iw * 4) / 3;
				ix.drawImage(img, (FW - iw) / 2, (FH - ih) / 2, iw, ih);
				const id = ix.getImageData(0, 0, FW, FH).data;
				const a = new Float32Array(FW * FH);
				for (let i = 0; i < a.length; i++) a[i] = id[i * 4 + 3] / 255;
				const wall = blur(blur(a, FW, FH, 1), FW, FH, 1);
				const core = blur(a, FW, FH, 2);
				const halo = blur(a, FW, FH, 3);
				const col = document.createElement('canvas');
				col.width = FW;
				col.height = FH;
				const cx = col.getContext('2d', { willReadFrequently: true })!;
				cx.drawImage(ivoryCanvas, 0, 0, FW, FH);
				const rc = document.createElement('canvas');
				rc.width = FW;
				rc.height = FH;
				const rx = rc.getContext('2d', { willReadFrequently: true })!;
				rx.drawImage(ivoryRoughCanvas, 0, 0, FW, FH);
				const cd = cx.getImageData(0, 0, FW, FH);
				const c = cd.data;
				const rd = rx.getImageData(0, 0, FW, FH);
				const rr = rd.data;
				const nrm = new Uint8ClampedArray(FW * FH * 4);
				for (let i = 0; i < a.length; i++) {
					const p = a[i];
					const shade = 1 - Math.min(1, halo[i] * 1.5) * 0.1 * (1 - p);
					const deep = 0.66 + 0.34 * Math.min(1, Math.max(0, (core[i] - 0.45) / 0.5));
					const lum = id[i * 4] * 0.3 + id[i * 4 + 1] * 0.59 + id[i * 4 + 2] * 0.11;
					for (let k = 0; k < 3; k++)
						c[i * 4 + k] =
							c[i * 4 + k] * shade * (1 - p) +
							(lum + (id[i * 4 + k] - lum) * 1.08) * 0.95 * deep * p;
					const base = rr[i * 4 + 1];
					rr[i * 4] = 255; // R: clearcoat, over the paint too
					rr[i * 4 + 1] = base * (1 - p) + 90 * p; // G: roughness, glossy paint
				}
				cx.putImageData(cd, 0, 0);
				rx.putImageData(rd, 0, 0);
				const k = 7.5;
				for (let y = 0; y < FH; y++)
					for (let x = 0; x < FW; x++) {
						const i = y * FW + x;
						const hx = wall[y * FW + Math.min(FW - 1, x + 1)] - wall[y * FW + Math.max(0, x - 1)];
						const hy = wall[Math.min(FH - 1, y + 1) * FW + x] - wall[Math.max(0, y - 1) * FW + x];
						const gx = ((x * 1.6) % GS) | 0;
						const gy = ((y * 1.6) % GS) | 0;
						const ghx =
							(grainH[gy * GS + ((gx + 1) % GS)] - grainH[gy * GS + ((gx + GS - 1) % GS)]) *
							0.12 *
							(1 - a[i]);
						const ghy =
							(grainH[((gy + 1) % GS) * GS + gx] - grainH[((gy + GS - 1) % GS) * GS + gx]) *
							0.12 *
							(1 - a[i]);
						const nx = hx * k - ghx;
						const ny = -hy * k + ghy;
						const l = Math.hypot(nx, ny, 1);
						nrm[i * 4] = ((nx / l) * 0.5 + 0.5) * 255;
						nrm[i * 4 + 1] = ((ny / l) * 0.5 + 0.5) * 255;
						nrm[i * 4 + 2] = ((1 / l) * 0.5 + 0.5) * 255;
						nrm[i * 4 + 3] = 255;
					}
				const nc = document.createElement('canvas');
				nc.width = FW;
				nc.height = FH;
				nc.getContext('2d')!.putImageData(new ImageData(nrm, FW, FH), 0, 0);
				const nTex = tex(nc, false, false);
				const rTex = tex(rc, false, false);
				const cTex = tex(col, true, false);
				const m = tileShader(
					new THREE.MeshPhysicalMaterial({
						map: cTex,
						normalMap: nTex,
						normalScale: new THREE.Vector2(P.carve.depth, P.carve.depth),
						roughnessMap: rTex,
						roughness: P.bone.roughness / 0.38,
						metalness: 0,
						clearcoat: P.bone.clearcoat,
						clearcoatMap: rTex,
						clearcoatRoughness: P.bone.clearcoatRoughness,
						clearcoatNormalMap: nTex,
						ior: P.bone.ior,
						envMap: envTex,
						envMapIntensity: P.bone.env * P.light.environment
					}),
					true
				);
				faceMats.set(name, m);
				resolve(m);
			};
			img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(face.svg);
		});
		faceLoads.set(name, promise);
		return promise;
	}

	// A soft contact shadow under each tile.
	const BW = W + 0.4;
	const BH = L + 0.4;
	const blobTex = (() => {
		const w = 128;
		const h = Math.round((128 * BH) / BW);
		const c = document.createElement('canvas');
		c.width = w;
		c.height = h;
		const x = c.getContext('2d')!;
		const img = x.createImageData(w, h);
		const r = CORNER;
		for (let j = 0; j < h; j++)
			for (let i = 0; i < w; i++) {
				const px = (i / w - 0.5) * BW;
				const pz = (j / h - 0.5) * BH;
				const qx = Math.abs(px) - (W / 2 - r);
				const qz = Math.abs(pz) - (L / 2 - r);
				const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
				const v = Math.max(0, Math.min(1, 1 - (d + 0.015) / 0.14));
				img.data[(j * w + i) * 4 + 3] = 255 * Math.pow(v, 1.8);
			}
		x.putImageData(img, 0, 0);
		return new THREE.CanvasTexture(c);
	})();
	const blobGeo = new THREE.PlaneGeometry(BW, BH);
	blobGeo.rotateX(-Math.PI / 2);
	let blobStrength = 0.78;
	const blobBase = new THREE.MeshBasicMaterial({
		color: '#000',
		map: blobTex,
		transparent: true,
		depthWrite: false,
		opacity: 0.78
	});

	interface Tile {
		g: THREE.Group;
		iv: THREE.Mesh;
		blob: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
		jade: THREE.MeshPhysicalMaterial;
		body: RAPIER.RigidBody | null;
		/** Where the physics had it a step ago. */
		was?: { p: RAPIER.Vector; q: RAPIER.Rotation };
		face: string | null;
		slot: number;
		up: boolean;
		busy: boolean;
		gone: boolean;
		x: number;
		z: number;
		y: number;
		rot: number;
		flip: number;
		/** Tipped toward or away from you (inspecting the treasure). */
		tilt: number;
		s: number;
		r0: number;
	}
	let tileSeed = 1;
	const jadeMats = new Set<THREE.MeshPhysicalMaterial>();
	function makeTile(): Tile {
		const g = new THREE.Group();
		const r = rng(tileSeed++ * 7919);
		const iv = new THREE.Mesh(ivoryGeo, [ivoryMat, ivoryMat]);
		iv.castShadow = iv.receiveShadow = true;
		// Each tile shows its own patch of the jade, turned its own way.
		const jm = jadeBase.clone();
		const jt = jadeMap.clone();
		jt.repeat.set(0.45, 0.45);
		jt.center.set(0.5, 0.5);
		jt.offset.set(r(), r());
		jt.rotation = r() * Math.PI * 2;
		jm.map = jt;
		jm.envMap = envTex;
		jm.userData.tileVar = new THREE.Vector3((r() - 0.5) * 2, (r() - 0.5) * 2, (r() - 0.5) * 2)
			.multiplyScalar(0.5)
			.addScalar((r() - 0.5) * 1.2);
		tileShader(jm, false);
		applyJade(jm);
		jadeMats.add(jm);
		const jd = new THREE.Mesh(jadeGeo, jm);
		jd.castShadow = jd.receiveShadow = true;
		g.add(iv, jd);
		scene.add(g);
		const blob = new THREE.Mesh(blobGeo, blobBase.clone());
		blob.renderOrder = 1;
		scene.add(blob);
		const tile: Tile = {
			g,
			iv,
			blob,
			jade: jm,
			body: null,
			face: null,
			slot: -1,
			up: false,
			busy: false,
			gone: false,
			x: 0,
			z: 0,
			y: REST,
			rot: 0,
			flip: Math.PI,
			tilt: 0,
			s: 1,
			r0: 1
		};
		iv.userData.tile = jd.userData.tile = tile;
		return tile;
	}
	const UP = new THREE.Vector3();
	const EUL = new THREE.Euler();
	function shadowFor(t: Tile) {
		const lift = Math.max(0, t.g.position.y - REST * t.g.scale.y);
		UP.set(0, 1, 0).applyQuaternion(t.g.quaternion);
		const flat = Math.abs(UP.y);
		EUL.setFromQuaternion(t.g.quaternion, 'YXZ');
		t.blob.position.set(t.g.position.x, 0.003, t.g.position.z);
		t.blob.rotation.y = EUL.y;
		t.blob.scale.setScalar(t.g.scale.x * (1 + lift * 0.35));
		t.blob.material.opacity = blobStrength * Math.max(0, 1 - lift * 1.1) * Math.pow(flat, 4);
		t.blob.visible = t.g.visible && t.blob.material.opacity > 0.01;
	}
	function sync(t: Tile) {
		t.g.position.set(t.x, t.y, t.z);
		t.g.rotation.set(t.tilt, t.rot, t.flip);
		t.g.scale.setScalar(t.s);
		shadowFor(t);
	}
	function setFace(t: Tile, name: string) {
		t.face = name;
		t.iv.material = [faceMats.get(name) ?? ivoryMat, ivoryMat];
	}
	function removeTile(t: Tile) {
		scene.remove(t.g, t.blob);
		dropBody(t);
		jadeMats.delete(t.jade);
		t.jade.map?.dispose();
		t.jade.dispose();
		t.blob.material.dispose();
	}

	// Physics: Rapier -------------------------------------------------------------------------------
	// Each tile is a solid block with the tile's own rounded edges, sliding on felt. In the wash
	// they're pushed only while you swirl. They can lean and ride up over each other, but never far
	// enough to go over: a blank tile lying face up gave the game away. (Kept dead flat they jammed;
	// free to roll and pushed upright again, they twitched.)
	await RAPIER.init();
	if (destroyed) throw new Error('closed');
	const world = new RAPIER.World({ x: 0, y: -130, z: 0 });
	world.timestep = 1 / 120;
	world.numSolverIterations = 8;
	/** What each collider is, for the sound it makes. */
	const made = new Map<number, Knock>();
	const heard = new RAPIER.EventQueue(true);
	made.set(
		world.createCollider(
			RAPIER.ColliderDesc.cuboid(30, 0.5, 30).setTranslation(0, -0.5, 0).setFriction(0.55)
		).handle,
		'felt'
	);
	// The timber: four walls at its inner edge, and a block across each far corner for the curve.
	const BX = TRAY.halfWidth;
	const BZ = TRAY.halfLength;
	const wall = (desc: RAPIER.ColliderDesc) =>
		made.set(world.createCollider(desc.setFriction(0.1)).handle, 'wood');
	for (const [x, z, hx, hz] of [
		[-BX - 0.5, 0, 0.5, 10],
		[BX + 0.5, 0, 0.5, 10],
		[0, TRAY.z - BZ - 0.5, 10, 0.5],
		[0, TRAY.z + BZ + 0.5, 10, 0.5]
	])
		wall(RAPIER.ColliderDesc.cuboid(hx, 3, hz).setTranslation(x, 3, z));
	for (const sx of [-1, 1]) {
		const inset = 0.076;
		const half = 0.5 * Math.SQRT1_2;
		wall(
			RAPIER.ColliderDesc.cuboid(0.5, 3, 0.5)
				.setTranslation(sx * (BX - inset + half), 3, TRAY.z - BZ + inset - half)
				.setRotation({ x: 0, y: Math.sin(Math.PI / 8), z: 0, w: Math.cos(Math.PI / 8) })
		);
	}
	const tileCollider = () =>
		RAPIER.ColliderDesc.roundCuboid(W / 2 - BEV, T / 2 - BEV, L / 2 - BEV, BEV)
			.setDensity(1 / (W * T * L))
			.setFriction(0.36)
			.setRestitution(0.02)
			.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
	function addBody(t: Tile, pos: { x: number; y: number; z: number }, quat: THREE.Quaternion) {
		const b = world.createRigidBody(
			RAPIER.RigidBodyDesc.dynamic()
				.setTranslation(pos.x, pos.y, pos.z)
				.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
				.setLinearDamping(0.3)
				.setAngularDamping(1.2)
				.setCcdEnabled(true)
		);
		made.set(world.createCollider(tileCollider(), b).handle, 'tile');
		t.body = b;
		return b;
	}
	function dropBody(t: Tile) {
		if (t.body) {
			world.removeRigidBody(t.body);
			t.body = null;
		}
	}
	let physicsOn = false;
	let physAcc = 0;
	const GRAVITY = { x: 0, y: -130, z: 0 };
	/** As far as a tile can lean (the cosine of it): about 35 degrees. */
	const LEAN = 0.82;
	const JADE = new THREE.Vector3();
	const AXIS = new THREE.Vector3();
	const STRAIGHTER = new THREE.Quaternion();
	const SKY = new THREE.Vector3(0, 1, 0);
	/** Keeps a tile jade side up: one leaning too far is held there, and its roll taken away. */
	function holdUpright(b: RAPIER.RigidBody) {
		const r = b.rotation();
		PQ.set(r.x, r.y, r.z, r.w);
		JADE.set(0, -1, 0).applyQuaternion(PQ);
		if (JADE.y >= LEAN) return;
		AXIS.crossVectors(JADE, SKY);
		if (AXIS.lengthSq() < 1e-8) AXIS.set(1, 0, 0);
		AXIS.normalize();
		const over = Math.acos(THREE.MathUtils.clamp(JADE.y, -1, 1)) - Math.acos(LEAN);
		b.setRotation(STRAIGHTER.setFromAxisAngle(AXIS, over).multiply(PQ), false);
		const w = b.angvel();
		const rolling = w.x * AXIS.x + w.y * AXIS.y + w.z * AXIS.z;
		if (rolling < 0)
			b.setAngvel(
				{ x: w.x - AXIS.x * rolling, y: w.y - AXIS.y * rolling, z: w.z - AXIS.z * rolling },
				false
			);
	}
	/**
	 * Tiles that can't go over would stand in towers, so one more than two high slides off toward
	 * the open middle of the felt (or, already there, its own way).
	 */
	const slideOff = (b: RAPIER.RigidBody, i: number) => {
		const p = b.translation();
		const v = b.linvel();
		if (p.y < REST + T * 1.55 || v.y < -6) return;
		let dx = -p.x;
		let dz = (TRAY.z - p.z) / 1.8;
		const far = Math.hypot(dx, dz);
		if (far < 0.45) {
			dx = Math.cos(i * 2.4);
			dz = Math.sin(i * 2.4);
		} else {
			dx /= far;
			dz /= far;
		}
		// Enough to beat the friction beneath it, up to a slow walk.
		if (v.x * dx + v.z * dz > 4.5) return;
		const push = b.mass() * 0.85;
		b.applyImpulse({ x: dx * push, y: 0, z: dz * push }, true);
	};
	function stepPhysics(dt: number) {
		physAcc = Math.min(physAcc + dt, 4 / 120);
		while (physAcc >= 1 / 120) {
			for (const t of tiles) if (t.body) t.was = { p: t.body.translation(), q: t.body.rotation() };
			// How fast each is going just before they meet is how hard they knock.
			const before = new Map<number, { x: number; y: number; z: number }>();
			for (const t of tiles)
				if (t.body && !t.body.isSleeping()) before.set(t.body.collider(0).handle, t.body.linvel());
			world.step(heard);
			tiles.forEach((t, i) => {
				if (!t.body || t.body.isSleeping()) return;
				holdUpright(t.body);
				slideOff(t.body, i);
			});
			heard.drainCollisionEvents((one, two, started) => {
				if (!started) return;
				const still = { x: 0, y: 0, z: 0 };
				const a = before.get(one) ?? still;
				const b = before.get(two) ?? still;
				const kinds = [made.get(one), made.get(two)];
				const what = kinds.find((kind) => kind && kind !== 'tile') ?? 'tile';
				// Falling reads faster than it sounds: everything here drops hard.
				sounds.hit(what, Math.hypot(a.x - b.x, (a.y - b.y) * 0.6, a.z - b.z));
			});
			physAcc -= 1 / 120;
		}
		let awake = false;
		for (const t of tiles) {
			const b = t.body;
			if (!b) continue;
			const p = b.translation();
			const q = b.rotation();
			if (![p.x, p.y, p.z].every(Number.isFinite)) {
				b.setTranslation({ x: 0, y: 2, z: 0 }, true);
				b.setLinvel({ x: 0, y: 0, z: 0 }, true);
				continue;
			}
			t.g.position.set(p.x, p.y, p.z);
			t.g.quaternion.set(q.x, q.y, q.z, q.w);
			// Steps and frames don't line up, so draw the moment between two steps, or it judders.
			if (t.was && !b.isSleeping()) {
				const part = physAcc * 120;
				t.g.position.lerpVectors(WAS_AT.copy(t.was.p), t.g.position, part);
				t.g.quaternion.slerpQuaternions(WAS_TURN.copy(t.was.q), t.g.quaternion.clone(), part);
			}
			shadowFor(t);
			if (!b.isSleeping()) awake = true;
		}
		return awake;
	}
	const PQ = new THREE.Quaternion();
	const PE = new THREE.Euler();
	const WAS_AT = new THREE.Vector3();
	const WAS_TURN = new THREE.Quaternion();

	// The wash: a guided swirl, as pushes on real blocks ---------------------------------------------
	// Tiles flow around a vortex that follows the circles your finger draws, and are dragged the way
	// you swipe near your finger. Lift a still finger and they stop at once; lift during a quick
	// flick and they glide on for a third of a second.
	const K_SWIRL = 2;
	const RING_IN = 0.6;
	const RING_OUT = 1.42;
	const GLIDE_MS = 480;
	const swirl = { omega: 0, fa: null as number | null };
	const auto = { on: false, omega: 0 };
	let glideUntil = 0;
	/** When they were last pushed. */
	let pushedAt = 0;
	const finger = {
		down: false,
		id: null as number | null,
		tx: 0,
		tz: 0,
		vx: 0,
		vz: 0,
		sx: 0,
		sy: 0,
		moved: 0,
		lastT: 0,
		movedAt: 0
	};
	function updateSwirl(dt: number) {
		if (auto.on) {
			swirl.omega = auto.omega;
			if (phase === 'wash') wash += Math.abs(swirl.omega) * dt;
			return;
		}
		if (finger.down) {
			const fx = finger.tx;
			const fz = (finger.tz - TRAY.z) / K_SWIRL;
			const a = Math.atan2(fz, fx);
			const r = Math.hypot(fx, fz);
			if (swirl.fa !== null && r > 0.2) {
				let da = a - swirl.fa;
				da = Math.atan2(Math.sin(da), Math.cos(da));
				const fo = Math.max(-4.2, Math.min(4.2, da / dt));
				swirl.omega += (fo - swirl.omega) * (1 - Math.exp(-dt * 11));
			}
			swirl.fa = a;
			// A still finger means still tiles.
			if (performance.now() - finger.movedAt > 70) {
				swirl.omega = 0;
				finger.vx = finger.vz = 0;
			}
			if (Math.abs(swirl.omega) < 0.12) swirl.omega = 0;
		} else {
			swirl.fa = null;
			swirl.omega = 0;
			finger.vx = finger.vz = 0;
		}
		if (phase === 'wash' && finger.down)
			wash += (Math.abs(swirl.omega) + Math.hypot(finger.vx, finger.vz) * 0.18) * dt;
	}
	function swirlPush(dt: number) {
		updateSwirl(dt);
		const fsp = finger.down ? Math.hypot(finger.vx, finger.vz) : 0;
		const active = swirl.omega !== 0 || fsp > 0.3;
		const gliding = !active && performance.now() < glideUntil;
		const moving = active || gliding;
		if (moving) pushedAt = performance.now();
		// A heap can tremble for ages without going anywhere: past this it's put to sleep.
		const settled = !moving && performance.now() > pushedAt + 2500;
		for (const t of tiles) {
			const b = t.body;
			if (!b) continue;
			const p = b.translation();
			const v = b.linvel();
			if (settled && !b.isSleeping() && Math.hypot(v.x, v.y, v.z) < 2) {
				b.sleep();
				continue;
			}
			const r = b.rotation();
			UP.set(0, 1, 0).applyQuaternion(PQ.set(r.x, r.y, r.z, r.w));
			const lying = p.y < REST + 0.12 && UP.y < -0.95;
			if (active) {
				const cx = p.x;
				const cz = (p.z - TRAY.z) / K_SWIRL;
				const rho = Math.hypot(cx, cz) || 0.001;
				const tx = -cz / rho;
				const tz = cx / rho;
				const rx = cx / rho;
				const rz = cz / rho;
				const w = swirl.omega * (t.r0 === RING_IN ? 1.25 : 1);
				const hold = Math.min(1, Math.abs(swirl.omega) / 1.2) * 4.5;
				let dx = tx * w * rho + rx * (t.r0 - rho) * hold;
				let dz = (tz * w * rho + rz * (t.r0 - rho) * hold) * K_SWIRL;
				const ox = p.x - finger.tx;
				const oz = p.z - finger.tz;
				const fd = Math.hypot(ox, oz);
				if (fsp > 0.3 && fd < 1.6) {
					const wgt = 1 - fd / 1.6;
					dx += finger.vx * wgt;
					dz += finger.vz * wgt;
				}
				b.setLinearDamping(0.3);
				b.setAngularDamping(3);
				// They're heavy: it takes them a moment to get going.
				const k = 1 - Math.exp(-dt * 14);
				const m = b.mass();
				b.applyImpulse({ x: (dx - v.x) * k * m, y: 0, z: (dz - v.z) * k * m }, true);
			} else if (gliding) {
				// A flick's glide: the felt slows them over half a second.
				b.setLinearDamping(4.5);
				b.setAngularDamping(4.5);
			} else if (!lying) {
				// Still in the air, leaning or on its edge: let it finish falling.
				b.setLinearDamping(1.5);
				b.setAngularDamping(3);
			} else {
				// No swirl, no drift: the felt soon stops them.
				b.setLinearDamping(9);
				b.setAngularDamping(9);
			}
		}
		return moving;
	}

	// Tweens and the camera ------------------------------------------------------------------------
	interface Tween {
		t0: number;
		dur: number;
		fn: (p: number) => void;
		res: () => void;
	}
	const tweens: Tween[] = [];
	const ease = {
		out: (p: number) => 1 - Math.pow(1 - p, 3),
		inOut: (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
		sine: (p: number) => -(Math.cos(Math.PI * p) - 1) / 2
	};
	function tween(dur: number, fn: (p: number) => void, delay = 0) {
		return new Promise<void>((res) => {
			tweens.push({
				t0: performance.now() + delay,
				dur: REDUCE ? Math.min(dur, 180) : dur,
				fn,
				res
			});
			kick();
		});
	}
	const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 300);
	const cine = { dist: 1, pitch: 0, yaw: 0 };
	function shot(to: Partial<typeof cine>, dur: number, delay = 0) {
		if (REDUCE) {
			Object.assign(cine, to);
			placeCamera();
			return Promise.resolve();
		}
		const from = { ...cine };
		return tween(
			dur,
			(p) => {
				const e = ease.inOut(p);
				for (const k of Object.keys(to) as (keyof typeof cine)[])
					cine[k] = from[k] + (to[k]! - from[k]) * e;
				placeCamera();
			},
			delay
		);
	}
	const target = new THREE.Vector3(0, 0, 0.08);
	/** Rows sit a little further apart than columns, so each tile's foot shows. */
	const ROW_GAP = 0.36;
	const COLS = 3;
	const ROWS = 4;
	const slots: { x: number; z: number }[] = [];
	for (let r = 0; r < ROWS; r++)
		for (let c = 0; c < COLS; c++)
			slots.push({
				x: (c - (COLS - 1) / 2) * (W + GAP),
				z: (r - (ROWS - 1) / 2) * (L + ROW_GAP) + TRAY.z
			});
	const EL = THREE.MathUtils.degToRad(65);
	const sway = { yaw: 0, pitch: 0, vy: 0, vp: 0 };
	// What the camera frames: the tray, or the treasure alone (a tile at twice its size), kept in
	// the band between the page's bar and footer. Changes ease, so the camera never jumps.
	const GRID_BOX = { hx: 2.06, hz: 4.05, z: TRAY.middle };
	const TREASURE_SCALE = 2;
	// Framed with room around it, so it reads at about two and a half times a tile on the board.
	const TILE_BOX = { hx: W * 1.45 + 0.3, hz: L * 1.45 + 0.3, z: 0.08 };
	// The reader's tile alone, filling its own small canvas.
	const SHOWCASE_BOX = { hx: W * 1.12, hz: L * 1.12, z: 0.08 };
	const frameNow = SHOWCASE
		? { ...SHOWCASE_BOX, top: 0, bottom: 0 }
		: { ...GRID_BOX, top: 110, bottom: 150 };
	const frameTo = { ...frameNow };
	let fitDist = 0;
	let fitKey = '';
	let frameHeight = SHOWCASE ? T * TREASURE_SCALE : T;
	let size = { w: 1, h: 1 };
	const put = (dist: number, yaw: number, pitch: number) => {
		const el = EL + pitch;
		camera.position.set(
			target.x + Math.sin(yaw) * Math.cos(el) * dist,
			target.y + Math.sin(el) * dist,
			target.z + Math.cos(yaw) * Math.cos(el) * dist
		);
		camera.lookAt(target);
		camera.updateMatrixWorld();
	};
	function placeCamera() {
		const { w, h } = size;
		const f = frameNow;
		target.z = f.z;
		camera.aspect = w / h;
		// Centred in the band: the picture shifts up by half the difference of bar and footer.
		camera.setViewOffset(w, h, 0, (f.bottom - f.top) / 2, w, h);
		camera.updateProjectionMatrix();
		const k = `${w}x${h}:${frameHeight.toFixed(3)}:${f.hx.toFixed(3)}:${f.hz.toFixed(3)}:${f.z.toFixed(3)}:${f.top.toFixed(1)}:${f.bottom.toFixed(1)}`;
		if (!fitDist || k !== fitKey) {
			const centre = (f.bottom - f.top) / h;
			const half = Math.max(0.2, (h - f.top - f.bottom) / h - 0.03);
			const pts: THREE.Vector3[] = [];
			for (const x of [-f.hx, f.hx])
				// As tall as what's framed: a tile, or the treasure at twice its size.
				for (const z of [-f.hz, f.hz])
					for (const y of [0, frameHeight]) pts.push(new THREE.Vector3(x, y, z));
			let lo = 2;
			let hi = 140;
			for (let i = 0; i < 22; i++) {
				const mid = (lo + hi) / 2;
				put(mid, 0, 0);
				const ok = pts.every((p) => {
					const v = p.clone().project(camera);
					return Math.abs(v.x) < 0.94 && Math.abs(v.y - centre) < half;
				});
				if (ok) hi = mid;
				else lo = mid;
			}
			fitDist = hi;
			fitKey = k;
		}
		put(fitDist * cine.dist, sway.yaw + cine.yaw, sway.pitch + cine.pitch);
	}
	/** Eases the framing toward where it's going. True while it's still moving. */
	function easeFrame(dt: number) {
		let moving = false;
		const k = 1 - Math.exp(-dt * 7);
		for (const key of ['hx', 'hz', 'z', 'top', 'bottom'] as const) {
			const gap = frameTo[key] - frameNow[key];
			if (Math.abs(gap) < (key === 'top' || key === 'bottom' ? 0.5 : 0.002))
				frameNow[key] = frameTo[key];
			else {
				frameNow[key] += gap * k;
				moving = true;
			}
		}
		if (moving) placeCamera();
		return moving;
	}
	function frameOn(box: { hx: number; hz: number; z: number }, instant = false) {
		frameHeight = box === GRID_BOX ? T : T * TREASURE_SCALE;
		frameTo.hx = box.hx;
		frameTo.hz = box.hz;
		frameTo.z = box.z;
		if (instant || REDUCE) Object.assign(frameNow, frameTo);
		placeCamera();
		kick();
	}
	function resize() {
		size = { w: Math.max(1, host.clientWidth), h: Math.max(1, host.clientHeight) };
		renderer.setSize(size.w, size.h, false);
		placeCamera();
		kick();
	}

	// The table dims for the treasure, so the tile is the brightest thing on screen.
	const feltBase = new THREE.Color();
	const sheenBase = new THREE.Color();
	let dim = 0;
	// Gentler in light mode, where a deep dim turns the felt muddy.
	let dimDepth = 0.72;
	/** The light under a chosen tile: less in light mode, where it washed the felt out. */
	let glowDepth = 0.2;
	function applyDim() {
		table.material.color.copy(feltBase).multiplyScalar(1 - dimDepth * dim);
		table.material.sheenColor.copy(sheenBase).multiplyScalar(1 - dimDepth * 0.85 * dim);
		stage.intensity = 2.6 * dim;
		tray?.fade(dim);
	}
	function dimTo(value: number, ms: number) {
		const from = dim;
		if (!ms || REDUCE) {
			dim = value;
			applyDim();
			kick();
			return Promise.resolve();
		}
		return tween(ms, (p) => {
			dim = from + (value - from) * ease.inOut(p);
			applyDim();
		});
	}

	// The theme ---------------------------------------------------------------------------------------
	const mixRGB = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
	const srgb = (c: number[]) =>
		new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
	function applyTheme(theme: Theme = readTheme()) {
		const { dark, ground, glows: g, at } = theme;
		// Around the tray: the app's ground, warmed a little by the theme's main glow.
		const felt = mixRGB(ground, g[0], dark ? 0.1 : 0.03);
		// In it: green wool, leaning a touch toward the theme.
		tray?.dye(
			srgb(mixRGB(dark ? [20, 70, 62] : [58, 116, 90], g[0], dark ? 0.08 : 0.05)),
			srgb(dark ? [70, 130, 112] : [120, 170, 140])
		);
		glowDepth = dark ? 0.2 : 0.12;
		dimDepth = dark ? 0.72 : 0.3;
		feltBase.copy(srgb(felt));
		sheenBase.copy(srgb(mixRGB(felt, [255, 255, 255], dark ? 0.22 : 0.45)));
		stage.color.copy(srgb(mixRGB([255, 246, 232], g[0], 0.1)));
		applyDim();
		scene.background = SHOWCASE ? null : srgb(ground);
		// The pool of light takes the main glow's colour and leans toward where that glow sits now,
		// kept in front of the tiles so it never glares back off their polished tops.
		const [sx, sy] = at[0];
		const wx = (sx - 0.5) * 4;
		const wz = (sy - 0.5) * 6;
		pool.color.copy(srgb(mixRGB([255, 250, 242], g[0], dark ? 0.3 : 0.16)));
		pool.position.set(wx * 1.1, 13, 3.2);
		pool.target.position.set(wx * 0.35, 0, wz * 0.22);
		TH.pool = dark ? 2.1 : 1.1;
		key.color.copy(srgb(mixRGB([255, 246, 232], g[0], 0.08)));
		TH.key = dark ? 1.2 : 1.45;
		TH.shadow = dark ? 0.85 : 0.5;
		TH.fill = dark ? 0.32 : 0.24;
		const [tx] = at[1];
		side.color.copy(srgb(mixRGB([255, 255, 255], g[1], 0.6)));
		side.intensity = dark ? 0.45 : 0.22;
		side.position.set((tx - 0.5) * 16, 3.5, 2);
		hemi.color.copy(srgb(mixRGB([255, 250, 244], g[0], 0.12)));
		hemi.groundColor.copy(srgb(felt));
		TH.hemi = dark ? 0.24 : 0.5;
		TH.rim = dark ? 0.5 : 0.2;
		TH.exposure = dark ? 1.02 : 0.9;
		TH.blob = dark ? 0.78 : 0.4;
		const old = envTex;
		const room = studio({
			felt: srgb(felt),
			sky: srgb(dark ? mixRGB([66, 64, 61], g[0], 0.15) : mixRGB([206, 204, 200], g[0], 0.12)),
			softbox: srgb(mixRGB([255, 250, 242], g[0], 0.12)),
			side: srgb(mixRGB([255, 255, 255], g[1], 0.5)),
			sideX: tx < 0.5 ? -1 : 1
		});
		envTex = pmrem.fromScene(room, 0.04).texture;
		room.traverse((o) => {
			if (o instanceof THREE.Mesh) {
				o.geometry.dispose();
				(o.material as THREE.Material).dispose();
			}
		});
		scene.environment = envTex;
		old?.dispose();
		for (const m of tileMaterials()) m.envMap = envTex;
		applyLook();
	}

	// Pushing the look into the scene ----------------------------------------------------------------
	function tileMaterials() {
		return [ivoryMat, jadeBase, ...jadeMats, ...faceMats.values()];
	}
	function applyJade(m: THREE.MeshPhysicalMaterial, p: Look = P) {
		m.roughness = p.jade.roughness / 0.2;
		m.clearcoat = p.jade.clearcoat;
		m.clearcoatRoughness = p.jade.clearcoatRoughness;
		m.ior = p.jade.ior;
		m.envMapIntensity = p.jade.env * p.light.environment;
	}
	function applyLook(p: Look = P) {
		const J = p.jade;
		const B = p.bone;
		const Li = p.light;
		for (const m of [jadeBase, ...jadeMats]) applyJade(m, p);
		U.uJadeSss.value = J.sss;
		U.uJadeSssColor.value.set(J.sssColor);
		U.uJadeWrap.value = J.wrap;
		U.uJadeDistort.value = J.distortion;
		U.uJadePower.value = J.power;
		U.uJadeEdge.value = J.edgeLight;
		U.uJadeDepth.value = J.depthDarken;
		U.uJadeParallax.value = J.parallax;
		U.uJadeDeepMix.value = J.deepMix;
		U.uJadeCloud.value = J.mineralClouding;
		U.uJadeMilky.value = J.milkyInclusions;
		U.uJadeDensity.value = J.densityVariation;
		U.uJadeVeins.value = J.internalVeining;
		U.uJadeMicro.value = J.microRoughness;
		U.uJadeIncDepth.value = J.inclusionDepth;
		U.uJadeTileVar.value = J.tileVariation;
		for (const m of [ivoryMat, ...faceMats.values()]) {
			m.roughness = B.roughness / 0.38;
			m.clearcoat = B.clearcoat;
			m.clearcoatRoughness = B.clearcoatRoughness;
			m.ior = B.ior;
			m.envMapIntensity = B.env * Li.environment;
		}
		ivoryMat.normalScale.setScalar(B.grain);
		for (const m of faceMats.values()) m.normalScale.setScalar(p.carve.depth);
		U.uBoneSss.value = B.sss;
		U.uBoneSssColor.value.set(B.sssColor);
		U.uBoneWarmShadow.value = B.warmShadow;
		U.uBoneEdge.value = B.edgeGlow;
		U.uBoneAge.value = B.ageing;
		U.uBoneGreen.value = B.greenBounce;
		const a = THREE.MathUtils.degToRad(Li.keyAngle);
		const r = 6.96;
		key.position.set(Math.sin(a) * r, Li.keyHeight, Math.cos(a) * r);
		key.intensity = TH.key * Li.key;
		key.shadow.intensity = Math.min(1, TH.shadow * p.shadow.strength);
		fill.position.set(-Math.sin(a) * r * 0.9, 6, -Math.cos(a) * r * 0.9);
		fill.color.set(Li.fillColor);
		fill.intensity = TH.fill * Li.fill;
		pool.intensity = TH.pool * Li.pool;
		hemi.intensity = TH.hemi * Li.ambient;
		rimLight.intensity = TH.rim * Li.rim;
		scene.environmentIntensity = 1.1 * Li.environment;
		renderer.toneMappingExposure = TH.exposure * Li.exposure;
		blobStrength = TH.blob * p.shadow.contact;
		U.uAoStrength.value = p.shadow.ao;
		U.uAoRadius.value = p.shadow.aoRadius;
		U.uKeyDir.value.copy(key.position).normalize();
		U.uKeyColor.value.copy(key.color).multiplyScalar(key.intensity);
		if (renderer.shadowMap.enabled !== p.perf.shadows) {
			renderer.shadowMap.enabled = p.perf.shadows;
			scene.traverse((o) => {
				const mats = (o as THREE.Mesh).material;
				if (mats) for (const m of ([] as THREE.Material[]).concat(mats)) m.needsUpdate = true;
			});
		}
		const pr = Math.min(devicePixelRatio, p.perf.pixelRatio, 2);
		if (Math.abs(pr - renderer.getPixelRatio()) > 0.01) {
			pixelRatio = pr;
			renderer.setPixelRatio(pr);
			renderer.setSize(size.w, size.h, false);
		}
		for (const t of tiles) shadowFor(t);
		kick();
	}

	// The game ---------------------------------------------------------------------------------------
	let phase: Phase = 'loading';
	let round = 1;
	let flips = 0;
	let tiles: Tile[] = [];
	let wash = 0;
	let upTiles: Tile[] = [];
	let deck: string[][] = newDeck();
	let layout: string[] | null = null;
	const gone = new Set<number>();
	let hint = '';
	let touchedYet = false;
	let generation = 0;
	/** How this game's three rounds land. */
	let landings: Landing[] = landingsFor();
	const WASH_NEED = 4.4;
	const WASH_VIEW = 1.03;

	function state(): TableState {
		const bySlot = new Map(tiles.filter((t) => t.slot >= 0).map((t) => [t.slot, t]));
		return {
			phase,
			round,
			flips,
			washed: Math.min(1, wash / WASH_NEED),
			hint,
			slots: layout
				? slots.map((_, slot) => {
						const t = bySlot.get(slot);
						return { face: t?.up ? t.face : null, up: Boolean(t?.up), gone: gone.has(slot) };
					})
				: []
		};
	}
	let lastSent = '';
	function changed() {
		const now = state();
		const text = JSON.stringify(now);
		if (text === lastSent) return;
		lastSent = text;
		events.change(now);
	}
	function say(text: string) {
		hint = text;
		changed();
	}
	function touch() {
		if (touchedYet) return;
		touchedYet = true;
		events.touched();
	}
	let selectedSaved: number | null = null;
	const board = (): SavedBoard => ({
		v: 1,
		deck,
		round,
		layout,
		gone: [...gone].sort((a, b) => a - b),
		// A single tile turned up, waiting for its partner, comes back turned up.
		...(upTiles.length === 1 && !upTiles[0].gone ? { selected: upTiles[0].slot } : {})
	});
	const keep = () => events.save(board(), flips);

	function clearTable() {
		tiles.forEach(removeTile);
		tiles = [];
		treasure = null;
		upTiles = [];
		physicsOn = false;
		tray?.quiet();
	}

	async function newRound() {
		const mine = ++generation;
		await Promise.all(deck[round - 1].map(loadFace));
		if (destroyed || mine !== generation) return;
		clearTable();
		wash = 0;
		layout = null;
		gone.clear();
		phase = 'drop';
		swirl.omega = 0;
		swirl.fa = null;
		say(round === 1 ? 'Swirl the tiles to mix them.' : 'Fresh tiles. Swirl them again.');
		events.announce(`Round ${round} of 3. The tiles are face down.`);
		// Opening shot: low and close, sweeping up as the tiles fall; later rounds from a new angle.
		if (round === 1) {
			Object.assign(cine, { dist: 0.48, pitch: -0.62, yaw: 0.6 });
			placeCamera();
			void shot({ dist: WASH_VIEW, pitch: 0, yaw: 0 }, 3300, 150);
		} else {
			const s = round === 2 ? -1 : 1;
			Object.assign(cine, { dist: 0.78, pitch: -0.3, yaw: 0.4 * s });
			placeCamera();
			void shot({ dist: WASH_VIEW, pitch: 0, yaw: 0 }, 2700, 100);
		}
		// Four belong to the inner ring of the swirl and eight to the outer, wherever they land.
		const drops: Drop[] = land(REDUCE ? 'scatter' : landings[round - 1]);
		drops.forEach((drop, i) => {
			const t = makeTile();
			tiles.push(t);
			t.r0 = i % 3 === 0 ? RING_IN : RING_OUT;
			t.x = drop.x;
			t.z = drop.z;
			t.rot = drop.turn;
			t.flip = Math.PI;
			t.g.visible = false;
			t.blob.visible = false;
		});
		physicsOn = true;
		physAcc = 0;
		world.gravity = GRAVITY;
		tiles.forEach((t, i) => {
			const drop = drops[i];
			later(
				() => {
					if (mine !== generation) return;
					// With Reduce Motion they're set down flat, not thrown.
					PQ.setFromEuler(new THREE.Euler(REDUCE ? 0 : drop.tip, drop.turn, Math.PI));
					const p0 = { x: drop.x, y: REDUCE ? REST + (i % 3) * T : drop.y, z: drop.z };
					const b = addBody(t, p0, PQ);
					t.g.position.set(p0.x, p0.y, p0.z);
					t.g.quaternion.copy(PQ);
					t.g.visible = true;
					shadowFor(t);
					if (!REDUCE) b.setLinvel({ x: drop.vx, y: 0, z: drop.vz }, true);
					kick();
				},
				REDUCE ? 0 : drop.at
			);
		});
		kick();
		await wait(REDUCE ? 300 : round === 1 ? 2900 : 2300);
		if (mine !== generation) return;
		phase = 'wash';
		pushedAt = performance.now();
		changed();
		kick();
	}

	/** Lines the washed tiles up in the grid, and gives each its face. */
	async function settle() {
		if (phase !== 'wash' && phase !== 'drop') return;
		const mine = generation;
		phase = 'settle';
		auto.on = false;
		swirl.omega = 0;
		glideUntil = 0;
		say('');
		void shot({ dist: 1 }, 1100);
		physicsOn = false;
		const free = slots.map((_, i) => i);
		const placed: [Tile, number][] = [];
		const byDist = [...tiles].sort(
			(a, b) =>
				Math.hypot(b.g.position.x, b.g.position.z) - Math.hypot(a.g.position.x, a.g.position.z)
		);
		for (const t of byDist) {
			let best = 0;
			let bd = Infinity;
			free.forEach((si, k) => {
				const d = Math.hypot(slots[si].x - t.g.position.x, slots[si].z - t.g.position.z);
				if (d < bd) {
					bd = d;
					best = k;
				}
			});
			placed.push([t, free.splice(best, 1)[0]]);
		}
		const names = deck[round - 1].flatMap((f) => [f, f]);
		for (let i = names.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[names[i], names[j]] = [names[j], names[i]];
		}
		layout = names;
		gone.clear();
		for (const [t, slot] of placed) {
			t.slot = slot;
			// Known now, drawn once it's face down again: a tile dealt from its back must not show it.
			t.face = names[slot];
			t.g.visible = true;
			dropBody(t);
		}
		keep();
		sounds.deal();
		const qEnd = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI));
		await Promise.all(
			placed.map(([t, slot], i) => {
				const s = slots[slot];
				const p0 = t.g.position.clone();
				const q0 = t.g.quaternion.clone();
				const q = new THREE.Quaternion();
				return tween(
					900,
					(p) => {
						const e = ease.sine(p);
						t.g.position.set(
							p0.x + (s.x - p0.x) * e,
							p0.y + (REST - p0.y) * e + liftAt(p, 0.45),
							p0.z + (s.z - p0.z) * e
						);
						q.slerpQuaternions(q0, qEnd, e);
						t.g.quaternion.copy(q);
						shadowFor(t);
						if (p >= 1) {
							t.x = s.x;
							t.z = s.z;
							t.y = REST;
							t.rot = 0;
							t.flip = Math.PI;
							setFace(t, names[slot]);
							sync(t);
						}
					},
					i * 65
				);
			})
		);
		if (mine !== generation) return;
		phase = 'play';
		say('Turn over two tiles to find a pair.');
		events.announce('Dealt. Twelve tiles in four rows of three.');
	}

	/** A saved round, dealt and part played: the tiles back where they were, face down. */
	async function layOut() {
		const mine = ++generation;
		await Promise.all(deck[round - 1].map(loadFace));
		if (destroyed || mine !== generation) return;
		clearTable();
		Object.assign(cine, { dist: 1, pitch: 0, yaw: 0 });
		placeCamera();
		const racked: string[] = [];
		layout!.forEach((name, slot) => {
			const t = makeTile();
			if (gone.has(slot)) {
				// Found already: standing on the rack, the second of a pair on top of the first.
				const top = racked.includes(name);
				if (!top) racked.push(name);
				setFace(t, name);
				t.gone = t.up = true;
				t.flip = 0;
				Object.assign(t, onRack(racked.indexOf(name), top));
				sync(t);
				tiles.push(t);
				return;
			}
			t.slot = slot;
			t.x = slots[slot].x;
			t.z = slots[slot].z;
			t.y = REST;
			t.rot = 0;
			t.flip = Math.PI;
			setFace(t, name);
			if (slot === selectedSaved) {
				t.flip = 0;
				t.up = true;
				upTiles = [t];
				glowUnder(t, 1);
			}
			sync(t);
			tiles.push(t);
		});
		selectedSaved = null;
		phase = 'play';
		say(gone.size ? 'Back where you left off.' : 'Turn over two tiles to find a pair.');
		events.announce(`Round ${round} of 3, back where you left off.`);
		kick();
	}

	/** Where a found tile stands: which pair it was, and whether it's the one on top. */
	const onRack = (n: number, top: boolean) => ({
		x: rackX(n),
		z: TRAY.rack.z,
		y: TRAY.rack.floor + REST * TRAY.rack.scale * (top ? 3 : 1),
		rot: 0,
		s: TRAY.rack.scale
	});
	const glowUnder = (t: Tile, amount: number) =>
		tray?.glow.at(t.x, 0.02, t.z, 1.9, 2.3, glowDepth * amount);

	// A turn with weight in it: the tile is slow to leave the felt, turns over at the top, and comes
	// down gathering speed.
	const FLIP_UP_MS = 700;
	const FLIP_DOWN_MS = 620;
	/** How far through the turn, given how far through the move: it waits for the lift a moment. */
	const turnAt = (p: number) => ease.sine(Math.min(1, Math.max(0, (p - 0.12) / 0.8)));
	const liftAt = (p: number, height: number) =>
		height * (p < 0.55 ? ease.sine(p / 0.55) : 1 - Math.pow((p - 0.55) / 0.45, 2.2));
	async function flipUp(t: Tile) {
		t.busy = true;
		flips++;
		changed();
		const f0 = t.flip;
		await tween(FLIP_UP_MS, (p) => {
			t.flip = f0 - Math.PI * turnAt(p);
			t.y = REST + liftAt(p, 0.62);
			if (upTiles[0] === t) glowUnder(t, turnAt(p));
			sync(t);
		});
		sounds.turn();
		t.flip = 0;
		t.up = true;
		t.busy = false;
		sync(t);
		changed();
	}
	async function flipDown(t: Tile, delay: number) {
		t.busy = true;
		await tween(
			FLIP_DOWN_MS,
			(p) => {
				t.flip = Math.PI * turnAt(p);
				t.y = REST + liftAt(p, 0.56);
				sync(t);
			},
			delay
		);
		sounds.turn();
		t.flip = Math.PI;
		t.up = false;
		t.busy = false;
		sync(t);
		changed();
	}
	async function pick(t: Tile) {
		if (phase !== 'play' || paused || t.busy || t.up || t.gone || upTiles.length >= 2) return;
		touch();
		const mine = generation;
		upTiles.push(t);
		await flipUp(t);
		events.announce(`${t.face}${upTiles.length === 1 ? '. Now find its pair.' : ''}`);
		if (upTiles.length === 1) keep();
		if (upTiles.length < 2 || upTiles.some((u) => u.busy)) return;
		const [a, b] = upTiles;
		if (a.face === b.face) {
			a.gone = b.gone = true;
			gone.add(a.slot);
			gone.add(b.slot);
			upTiles = [];
			const last = gone.size === 12 && round === 3;
			say('');
			events.announce('A pair.');
			keep();
			if (last) {
				// The last pair: the game is done as it lifts. The page saves it and draws the
				// treasure now, while the table dims, so there's no empty pause.
				phase = 'finished';
				changed();
				events.announce(`All three rounds done, in ${flips} flips.`);
				events.finished(flips);
				if (rewarding) void dimTo(1, 1100);
			} else void shot({ dist: 0.96 }, 640).then(() => shot({ dist: 1 }, 1300));
			const n = gone.size / 2 - 1;
			if (last && rewarding) {
				settling = celebrate(a, b, n, true).then(() => {
					if (mine === generation) return arrive();
				});
				return settling;
			}
			await celebrate(a, b, n, false);
			if (mine !== generation) return;
			if (last) {
				say('All clear.');
				return;
			}
			if (gone.size === 12) return roundDone();
			const line = 'A pair. Keep going.';
			say(line);
			later(() => hint === line && say(''), 1800);
		} else {
			events.announce('Not a pair.');
			keep();
			await wait(REDUCE ? 500 : 850);
			if (mine !== generation) return;
			upTiles = [];
			const lit = tray?.glow.opacity ?? 0;
			void tween(FLIP_DOWN_MS, (p) => tray?.glow.fade(lit * (1 - p)));
			await Promise.all([flipDown(a, 0), flipDown(b, 110)]);
		}
	}
	/**
	 * A pair: they meet over the felt with a flash and a clack, then stand on the rack. The last
	 * pair of a game lifts away instead, making room for the treasure. About a second and a half in all, and
	 * you can turn the next tile while it happens.
	 */
	async function celebrate(a: Tile, b: Tile, n: number, away: boolean) {
		const mine = generation;
		const pair = [a, b];
		// Whichever is further left stays on the left, and both stay inside the tray.
		const sides = a.x === b.x ? [-1, 1] : [Math.sign(a.x - b.x), Math.sign(b.x - a.x)];
		const mx = THREE.MathUtils.clamp((a.x + b.x) / 2, -1, 1);
		// Clear of the words above the table, too.
		const mz = Math.max((a.z + b.z) / 2, slots[0].z + 0.45);
		const from = pair.map(({ x, y, z }) => ({ x, y, z }));
		const lit = tray?.glow.opacity ?? 0;
		await tween(REDUCE ? 1 : 420, (p) => {
			if (mine !== generation) return;
			const e = ease.sine(p);
			pair.forEach((t, k) => {
				t.x = from[k].x + (mx + sides[k] * 0.5 - from[k].x) * e;
				t.z = from[k].z + (mz - from[k].z) * e;
				t.y = from[k].y + (1.25 - from[k].y) * e;
				sync(t);
			});
			tray?.glow.fade(lit * (1 - p));
		});
		if (mine !== generation) return;
		sounds.pair(n);
		if (!REDUCE)
			void tween(700, (p) => {
				if (mine === generation) tray?.burst(mx, mz, p);
			});
		await tween(REDUCE ? 1 : 260, (p) => {
			if (mine !== generation) return;
			for (const t of pair) {
				t.s = 1 + Math.sin(p * Math.PI) * 0.04;
				sync(t);
			}
		});
		if (mine !== generation) return;
		// The tray's fading for the treasure, so what stood on it goes too.
		const stood = away ? tiles.filter((t) => t.gone && !pair.includes(t)) : [];
		if (stood.length)
			void tween(480, (p) => {
				if (mine !== generation) return;
				for (const t of stood) {
					t.s = TRAY.rack.scale * Math.max(0.001, 1 - ease.inOut(p));
					sync(t);
					if (p === 1) t.g.visible = t.blob.visible = false;
				}
			});
		await Promise.all(
			pair.map((t, k) => {
				const to = away ? { x: mx + sides[k] * 0.1, y: 4.5, z: mz, s: 0.1 } : onRack(n, Boolean(k));
				const at = { x: t.x, y: t.y, z: t.z };
				return tween(
					640,
					(p) => {
						if (mine !== generation) return;
						const e = ease.inOut(p);
						t.x = at.x + (to.x - at.x) * e;
						t.y = at.y + (to.y - at.y) * e + (away ? 0 : Math.sin(p * Math.PI) * 0.4);
						t.z = at.z + (to.z - at.z) * e;
						t.s = 1 + (to.s - 1) * e;
						sync(t);
					},
					k * 90
				);
			})
		);
		if (mine !== generation) return;
		if (!away) sounds.rack();
		else for (const t of pair) t.g.visible = t.blob.visible = false;
	}
	async function roundDone() {
		round++;
		layout = null;
		gone.clear();
		keep();
		changed();
		// A moment to see the rack full.
		await wait(900);
		return newRound();
	}

	// The treasure ------------------------------------------------------------------------------------
	let treasure: Tile | null = null;
	let treasureFace: string | null = null;
	/**
	 * The treasure's whole arrival, from the last pair's flash until it's at rest; turning it waits
	 * for this. The page can offer the turn sooner: the draw often comes back first.
	 */
	let settling: Promise<void> = Promise.resolve();
	const TREASURE_REST = REST * TREASURE_SCALE;
	const inspect = {
		active: false,
		engaged: false,
		sx: 0,
		sy: 0,
		rot0: 0,
		tilt0: 0,
		vr: 0,
		vt: 0,
		lastX: 0,
		lastY: 0,
		lastT: 0
	};

	function presentTreasure(opts: { instant?: boolean } = {}) {
		return (settling = arrive(opts));
	}
	async function arrive(opts: { instant?: boolean } = {}) {
		const mine = ++generation;
		const instant = Boolean(opts.instant) || REDUCE;
		clearTable();
		layout = null;
		gone.clear();
		phase = 'treasure';
		hint = '';
		changed();
		frameOn(SHOWCASE ? SHOWCASE_BOX : TILE_BOX, instant);
		void dimTo(1, instant ? 0 : 700);
		const t = makeTile();
		treasure = t;
		tiles.push(t);
		if (treasureFace) await setTreasureFace(treasureFace);
		if (mine !== generation) return;
		t.x = 0;
		t.z = 0;
		t.flip = Math.PI;
		if (instant) {
			Object.assign(cine, { dist: 1, pitch: SHOWCASE ? 0.2 : 0.12, yaw: 0 });
			t.s = TREASURE_SCALE;
			t.y = TREASURE_REST;
			sync(t);
			placeCamera();
			kick();
			return;
		}
		void shot({ dist: 1, pitch: 0.12, yaw: 0 }, 1500);
		// It settles in from above, turning a little as it comes, so the light runs over its bevel.
		t.busy = true;
		await tween(1500, (p) => {
			const e = ease.out(p);
			t.s = TREASURE_SCALE * (0.82 + 0.18 * e);
			t.y = REST * t.s + (1 - e) * 2.4;
			t.rot = (1 - e) * -0.6;
			t.tilt = (1 - e) * 0.32;
			sync(t);
		});
		t.busy = false;
		if (mine !== generation) return;
		t.s = TREASURE_SCALE;
		t.y = TREASURE_REST;
		t.rot = 0;
		t.tilt = 0;
		sync(t);
	}

	async function setTreasureFace(name: string) {
		treasureFace = name;
		await loadFace(name);
		if (treasure && treasureFace === name) setFace(treasure, name);
	}

	async function turnTreasure() {
		sounds.wake();
		await settling;
		const t = treasure;
		if (!t || t.up || t.busy || !t.face) return;
		t.busy = true;
		inspect.active = false;
		const rot0 = t.rot;
		const tilt0 = t.tilt;
		await tween(760, (p) => {
			const e = ease.inOut(p);
			t.flip = Math.PI * (1 - e);
			t.y = TREASURE_REST + Math.sin(p * Math.PI) * 0.6;
			t.rot = rot0 * (1 - e);
			t.tilt = tilt0 * (1 - e);
			sync(t);
		});
		sounds.treasure();
		t.flip = 0;
		t.y = TREASURE_REST;
		t.up = true;
		t.busy = false;
		sync(t);
		kick();
	}

	async function showTreasure(name: string) {
		treasureFace = name;
		await presentTreasure({ instant: true });
		if (!treasure) return;
		await setTreasureFace(name);
		treasure.flip = 0;
		treasure.up = true;
		sync(treasure);
		kick();
	}

	/** The reader's button: turns the tile to its back, or back to its face. */
	async function turnOver() {
		const t = treasure;
		if (!t || t.busy) return;
		t.busy = true;
		const from = t.flip;
		const to = t.up ? Math.PI : 0;
		await tween(760, (p) => {
			t.flip = from + (to - from) * ease.inOut(p);
			t.y = TREASURE_REST + Math.sin(p * Math.PI) * 0.4;
			sync(t);
		});
		t.flip = to;
		t.up = to === 0;
		t.y = TREASURE_REST;
		t.busy = false;
		sync(t);
		kick();
	}

	/** The tile on show as a picture (the cabinet's thumbnails are made this way). */
	function snapshot(type = 'image/webp', quality = 0.88) {
		updateAO();
		renderer.render(scene, camera);
		return canvas.toDataURL(type, quality);
	}

	/** The treasure eases back to a readable front view after it's been turned in the hand. */
	function settleInspect(dt: number) {
		const t = treasure;
		if (phase !== 'treasure' || !t || inspect.active || t.busy) return false;
		if (Math.abs(t.rot) < 0.0005 && Math.abs(t.tilt) < 0.0005 && Math.abs(inspect.vr) < 0.001) {
			if (t.rot || t.tilt) {
				t.rot = t.tilt = 0;
				sync(t);
			}
			return false;
		}
		inspect.vr += (-t.rot * 70 - inspect.vr * 10) * dt;
		inspect.vt += (-t.tilt * 70 - inspect.vt * 10) * dt;
		t.rot += inspect.vr * dt;
		t.tilt += inspect.vt * dt;
		sync(t);
		return true;
	}

	let rewarding = true;
	async function load(
		saved: SavedBoard | null,
		savedFlips: number,
		options: { reward?: boolean } = {}
	) {
		rewarding = options.reward !== false;
		touchedYet = Boolean(saved);
		flips = savedFlips;
		deck = saved?.deck ?? newDeck();
		round = saved?.round ?? 1;
		landings = landingsFor();
		layout = saved?.layout ?? null;
		gone.clear();
		for (const slot of saved?.gone ?? []) gone.add(slot);
		selectedSaved = saved?.selected ?? null;
		treasure = null;
		treasureFace = null;
		void dimTo(0, 0);
		if (!SHOWCASE) frameOn(GRID_BOX, true);
		if (layout && gone.size === 12) {
			if (round === 3) {
				// All done, but closed before the treasure was drawn (or its answer was lost):
				// straight to the treasure, and the page finishes the game.
				phase = 'finished';
				events.finished(flips);
				return presentTreasure();
			}
			// A round finished but not yet moved on (closed in between): the next round.
			round++;
			layout = null;
			gone.clear();
		}
		if (layout) await layOut();
		else await newRound();
	}

	function shuffle() {
		sounds.wake();
		if (phase === 'drop') {
			// Still falling: shuffle as soon as they land.
			later(shuffle, 200);
			return;
		}
		if (phase !== 'wash' || auto.on) return;
		touch();
		if (REDUCE) {
			void settle();
			return;
		}
		auto.on = true;
		const way = Math.random() < 0.5 ? -1 : 1;
		void tween(2600, (p) => {
			auto.omega = Math.sin(p * Math.PI) * 4.2 * way;
		}).then(() => {
			auto.on = false;
			if (phase === 'wash') void settle();
		});
	}
	function deal() {
		sounds.wake();
		if (phase !== 'wash' && phase !== 'drop') return;
		touch();
		void settle();
	}
	function pickSlot(slot: number) {
		sounds.wake();
		const t = tiles.find((x) => x.slot === slot && !x.gone);
		if (t) void pick(t);
	}

	// Input -------------------------------------------------------------------------------------------
	const ray = new THREE.Raycaster();
	const ndc = new THREE.Vector2();
	const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -REST);
	const hit = new THREE.Vector3();
	function toNdc(e: PointerEvent) {
		const r = canvas.getBoundingClientRect();
		ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
		ray.setFromCamera(ndc, camera);
	}
	function toTable(e: PointerEvent) {
		toNdc(e);
		return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
	}
	function tileAt(e: PointerEvent, from: Tile[]) {
		toNdc(e);
		const h = ray.intersectObjects(
			from.map((t) => t.g),
			true
		)[0];
		return h?.object.userData.tile as Tile | undefined;
	}
	// A tile under a finger dips a hair on touch-down, and turns over on release inside it.
	let pressed: Tile | null = null;
	function press(t: Tile | null) {
		if (pressed && pressed !== t && !pressed.busy && !pressed.up) {
			pressed.y = REST;
			pressed.s = 1;
			sync(pressed);
		}
		pressed = t;
		if (t) {
			t.y = REST - 0.012;
			t.s = 0.99;
			sync(t);
		}
		kick();
	}
	function down(e: PointerEvent) {
		if (paused || finger.id !== null) return;
		finger.id = e.pointerId;
		if (!SHOWCASE) sounds.wake();
		canvas.setPointerCapture(e.pointerId);
		finger.moved = 0;
		finger.sx = e.clientX;
		finger.sy = e.clientY;
		if (phase === 'play') {
			const t = tileAt(
				e,
				tiles.filter((x) => !x.gone)
			);
			press(t && !t.busy && !t.up && upTiles.length < 2 ? t : null);
		}
		if (phase === 'treasure' && treasure && !treasure.busy) {
			Object.assign(inspect, {
				active: true,
				engaged: !SHOWCASE,
				sx: e.clientX,
				sy: e.clientY,
				rot0: treasure.rot,
				tilt0: treasure.tilt,
				vr: 0,
				vt: 0,
				lastX: e.clientX,
				lastY: e.clientY,
				lastT: performance.now()
			});
		}
		const p = toTable(e);
		finger.down = phase === 'wash' && !auto.on && Boolean(p);
		if (finger.down && p) {
			touch();
			finger.tx = p.x;
			finger.tz = p.z;
			finger.vx = finger.vz = 0;
			finger.lastT = performance.now();
			finger.movedAt = finger.lastT;
			swirl.fa = null;
			glideUntil = 0;
		}
		kick();
	}
	function move(e: PointerEvent) {
		if (e.pointerId !== finger.id) return;
		finger.moved = Math.max(finger.moved, Math.hypot(e.clientX - finger.sx, e.clientY - finger.sy));
		if (inspect.active && treasure && SHOWCASE && !inspect.engaged) {
			// In the reader: sideways intent turns the tile; anything else is the page scrolling.
			const dx = Math.abs(e.clientX - inspect.sx);
			const dy = Math.abs(e.clientY - inspect.sy);
			if (dx > 10 && dx > dy) {
				inspect.engaged = true;
				inspect.sx = e.clientX;
				inspect.lastX = e.clientX;
			} else if (dy > 10) inspect.active = false;
			return;
		}
		if (inspect.active && treasure && SHOWCASE) {
			// Follows the finger exactly, all the way round to the back and on.
			const t = treasure;
			t.rot = THREE.MathUtils.clamp(
				inspect.rot0 + ((e.clientX - inspect.sx) / size.w) * 3.4,
				-2.8,
				2.8
			);
			const tn = performance.now();
			const de = Math.max(0.008, (tn - inspect.lastT) / 1000);
			inspect.vr = (((e.clientX - inspect.lastX) / size.w) * 3.4) / de;
			inspect.lastX = e.clientX;
			inspect.lastT = tn;
			sync(t);
			kick();
			return;
		}
		if (inspect.active && treasure && finger.moved > 6) {
			// Turning the treasure in the hand: it follows the finger, within a gentle range.
			const t = treasure;
			t.rot = THREE.MathUtils.clamp(
				inspect.rot0 + ((e.clientX - inspect.sx) / size.w) * 2.4,
				-0.9,
				0.9
			);
			t.tilt = THREE.MathUtils.clamp(
				inspect.tilt0 + ((e.clientY - inspect.sy) / size.h) * 1.8,
				-0.55,
				0.6
			);
			const tn = performance.now();
			const de = Math.max(0.008, (tn - inspect.lastT) / 1000);
			inspect.vr = (((e.clientX - inspect.lastX) / size.w) * 2.4) / de;
			inspect.vt = (((e.clientY - inspect.lastY) / size.h) * 1.8) / de;
			inspect.lastX = e.clientX;
			inspect.lastY = e.clientY;
			inspect.lastT = tn;
			sync(t);
			kick();
			return;
		}
		if (phase === 'play' && finger.moved > 8) {
			if (pressed) press(null);
			if (!REDUCE) {
				sway.yaw = THREE.MathUtils.clamp(((e.clientX - finger.sx) / size.w) * 0.5, -0.22, 0.22);
				sway.pitch = THREE.MathUtils.clamp(((finger.sy - e.clientY) / size.h) * 0.4, -0.14, 0.1);
				placeCamera();
				kick();
			}
			return;
		}
		if (!finger.down) return;
		const p = toTable(e);
		if (!p) return;
		const tn = performance.now();
		const de = Math.max(0.008, (tn - (finger.lastT || tn)) / 1000);
		if (finger.lastT) {
			finger.vx += ((p.x - finger.tx) / de - finger.vx) * 0.55;
			finger.vz += ((p.z - finger.tz) / de - finger.vz) * 0.55;
		}
		const fs = Math.hypot(finger.vx, finger.vz);
		if (fs > 14) {
			finger.vx *= 14 / fs;
			finger.vz *= 14 / fs;
		}
		finger.lastT = tn;
		finger.tx = p.x;
		finger.tz = p.z;
		finger.movedAt = tn;
		kick();
	}
	function release(e: PointerEvent) {
		if (e.pointerId !== finger.id) return;
		const wasWashing = finger.down;
		// A quick flick glides on; a slow nudge, or a finger held still before lifting, stops dead.
		const recent = performance.now() - finger.movedAt < 70;
		const speed = Math.max(Math.abs(swirl.omega) * 1.1, Math.hypot(finger.vx, finger.vz));
		if (wasWashing && recent && speed > 2.4 && !REDUCE) glideUntil = performance.now() + GLIDE_MS;
		finger.id = null;
		finger.down = false;
		const tap = finger.moved < 10 && e.type === 'pointerup';
		if (pressed) {
			const t = pressed;
			press(null);
			t.y = REST;
			t.s = 1;
			sync(t);
			if (tap && phase === 'play' && tileAt(e, [t]) === t) void pick(t);
		}
		if (inspect.active) {
			inspect.active = false;
			// A little of the hand's speed carries into the return, damped.
			inspect.vr = THREE.MathUtils.clamp(inspect.vr, -3, 3) * 0.4;
			inspect.vt = THREE.MathUtils.clamp(inspect.vt, -3, 3) * 0.4;
			if (tap && !inspect.engaged && treasure && tileAt(e, [treasure]) === treasure)
				events.treasureTap();
		}
		kick();
	}
	canvas.addEventListener('pointerdown', down);
	canvas.addEventListener('pointermove', move);
	canvas.addEventListener('pointerup', release);
	canvas.addEventListener('pointercancel', release);

	// The loop: only draws while something moves -----------------------------------------------------
	let last: number | null = null;
	let quietSince = 0;
	let running = false;
	let paused = false;
	let pausedAt = 0;
	let raf = 0;
	let slowAvg = 1 / 60;
	let framesSeen = 0;
	let prevFrame: number | null = null;
	const UPV = new THREE.Vector3();
	function updateAO() {
		let n = 0;
		for (const t of tiles) {
			if (!t.g.visible || t.gone || n >= 20) continue;
			UPV.set(0, 1, 0).applyQuaternion(t.g.quaternion);
			if (Math.abs(UPV.y) < 0.97 || t.g.position.y > REST + 0.08) continue;
			PE.setFromQuaternion(t.g.quaternion, 'YXZ');
			AO.tiles.value[n++].set(t.g.position.x, t.g.position.z, PE.y, t.g.position.y + T / 2);
		}
		AO.count.value = n;
	}
	function kick() {
		quietSince = performance.now();
		if (!running && !paused && !destroyed) {
			running = true;
			last = null;
			prevFrame = null;
			raf = requestAnimationFrame(frame);
		}
	}
	function frame(now: number) {
		if (paused || destroyed) {
			running = false;
			return;
		}
		if (last === null) last = now - 1000 / 60;
		const dt = Math.min(0.033, Math.max(1 / 240, (now - last) / 1000));
		last = now;
		let busy = tweens.length > 0 || finger.down || auto.on;
		for (let i = tweens.length - 1; i >= 0; i--) {
			const w = tweens[i];
			if (now < w.t0) continue;
			const p = Math.min(1, (now - w.t0) / w.dur);
			w.fn(p);
			if (p >= 1) {
				tweens.splice(i, 1);
				w.res();
			}
		}
		if (phase === 'wash') {
			busy = swirlPush(dt) || busy;
			changed();
		}
		busy = easeFrame(dt) || busy;
		busy = settleInspect(dt) || busy;
		if (inspect.active) busy = true;
		if (physicsOn) busy = stepPhysics(dt) || busy;
		if (finger.id === null && (Math.abs(sway.yaw) > 0.0005 || Math.abs(sway.pitch) > 0.0005)) {
			sway.vy += (-sway.yaw * 90 - sway.vy * 11) * dt;
			sway.vp += (-sway.pitch * 90 - sway.vp * 11) * dt;
			sway.yaw += sway.vy * dt;
			sway.pitch += sway.vp * dt;
			placeCamera();
			busy = true;
		}
		if (busy) {
			quietSince = now;
			// A phone that can't keep up draws fewer pixels rather than stuttering.
			slowAvg = slowAvg * 0.94 + ((now - (prevFrame ?? now)) / 1000) * 0.06;
			if (++framesSeen > 40 && slowAvg > 1 / 50 && pixelRatio > 1.01) {
				pixelRatio = Math.max(1, pixelRatio - 0.25);
				renderer.setPixelRatio(pixelRatio);
				renderer.setSize(size.w, size.h, false);
				framesSeen = 0;
				slowAvg = 1 / 60;
			}
		}
		prevFrame = now;
		updateAO();
		renderer.render(scene, camera);
		if (now - quietSince < 600) raf = requestAnimationFrame(frame);
		else running = false;
	}

	function pause() {
		if (paused) return;
		paused = true;
		pausedAt = performance.now();
		finger.id = null;
		finger.down = false;
		inspect.active = false;
		if (pressed) press(null);
		cancelAnimationFrame(raf);
		running = false;
	}
	function resume() {
		if (!paused) return;
		paused = false;
		const away = performance.now() - pausedAt;
		for (const w of tweens) w.t0 += away;
		kick();
	}

	async function bench(ms = 6000) {
		const times: number[] = [];
		let prev = performance.now();
		const t0 = prev;
		let calls = 0;
		let frames = 0;
		await new Promise<void>((res) => {
			const tick = (now: number) => {
				times.push(now - prev);
				prev = now;
				sway.yaw = Math.sin((now - t0) / 1600) * 0.2;
				placeCamera();
				updateAO();
				renderer.info.reset();
				renderer.render(scene, camera);
				calls += renderer.info.render.calls;
				frames++;
				if (now - t0 < ms) requestAnimationFrame(tick);
				else res();
			};
			requestAnimationFrame(tick);
		});
		sway.yaw = 0;
		placeCamera();
		kick();
		times.shift();
		times.sort((a, b) => a - b);
		const avg = times.reduce((a, b) => a + b, 0) / times.length;
		return {
			frames,
			avgMs: +avg.toFixed(1),
			p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(1),
			fps: +(1000 / avg).toFixed(1),
			drawCalls: Math.round(calls / frames),
			pixelRatio: renderer.getPixelRatio()
		};
	}

	// Following the page -----------------------------------------------------------------------------
	const sizes = new ResizeObserver(resize);
	sizes.observe(host);
	// The theme eases over half a second (base.css); read it once it has arrived.
	let themeTimer: ReturnType<typeof setTimeout> | undefined;
	const themes = new MutationObserver(() => {
		clearTimeout(themeTimer);
		themeTimer = setTimeout(() => !destroyed && applyTheme(), 560);
	});
	themes.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-mode', 'data-palette', 'data-daypart']
	});
	const visible = () => document.visibilityState === 'visible' && kick();
	document.addEventListener('visibilitychange', visible);

	function destroy() {
		if (destroyed) return;
		destroyed = true;
		cancelAnimationFrame(raf);
		for (const id of timers) clearTimeout(id);
		clearTimeout(themeTimer);
		sizes.disconnect();
		themes.disconnect();
		document.removeEventListener('visibilitychange', visible);
		canvas.removeEventListener('pointerdown', down);
		canvas.removeEventListener('pointermove', move);
		canvas.removeEventListener('pointerup', release);
		canvas.removeEventListener('pointercancel', release);
		clearTable();
		scene.traverse((o) => {
			const mesh = o as THREE.Mesh;
			mesh.geometry?.dispose();
		});
		for (const m of tileMaterials()) {
			for (const k of [
				'map',
				'normalMap',
				'roughnessMap',
				'clearcoatMap',
				'clearcoatNormalMap'
			] as const)
				m[k]?.dispose();
			m.dispose();
		}
		for (const t of [jadeDetail, blobTex]) t.dispose();
		tray?.dispose();
		sounds.close();
		table.material.dispose();
		blobBase.dispose();
		envTex?.dispose();
		pmrem.dispose();
		heard.free();
		world.free();
		renderer.dispose();
		renderer.forceContextLoss();
		canvas.remove();
	}

	resize();
	applyTheme();

	return {
		load,
		shuffle,
		deal,
		sound: sounds.set,
		pickSlot,
		presentTreasure,
		setTreasureFace,
		turnTreasure,
		showTreasure,
		turnOver,
		snapshot,
		pause,
		resume,
		setInsets(top: number, bottom: number) {
			if (top === frameTo.top && bottom === frameTo.bottom) return;
			frameTo.top = top;
			frameTo.bottom = bottom;
			// Set straight away before the game is on the table; eased after that.
			if (phase === 'loading' || REDUCE) Object.assign(frameNow, frameTo);
			placeCamera();
			kick();
		},
		destroy,
		look: P,
		applyLook,
		bench
	};
}
