/**
 * The pool light: the bottom of a pool seen through moving water, behind the page, for anyone
 * who's switched it on. Sunlit tiles by day, a lit pool at night, or following the time of day:
 * night slides into a golden morning (7 to 9), plain day, a golden evening (5 to 7), and back to
 * night (`lightAt`). Speed, light focus and aberration are each person's to set (Preferences).
 * Taps send out ripples, dragging leaves a trail of smaller ones, and now and then something drops
 * in on its own. Tilting the phone drifts the light and moves the sun's glints; a shake whips the
 * water up and drops four ripples at once. The tilt and shakes come from the snow globe's motion
 * reading (phone-motion.ts), with no asking of its own.
 *
 * One WebGL 1 full-screen triangle and one fragment shader. The water is ten travelling waves plus
 * up to six ripples; the shader turns their slopes and curvature into the bright, wobbling lines
 * of light (caustics) on the tiled floor. Day and night are drawn exactly as designed; between
 * them it draws both and blends (`mode`), and golden hour warms the day and lowers the sun
 * (`gold`). Last, it's softened for the page's text so words on it still read (`ink`): with light
 * text (dark mode) the day pool is dimmed to a little over half its light and its bright lines
 * further still (at night only the bright lines), with dark text (light mode) its shadows are
 * lifted and the whole washed paler.
 *
 * Kind to the battery: drawn at a quarter of the screen's pixels or less (half the resolution,
 * no more than twice standard, then stretched), up to 60 frames a second evenly paced (every
 * other frame on a 120Hz screen), nothing at all while the app is in the background, and a
 * safety net (`paceAfter`): when the phone holds animation at 30 a second (Low Power Mode, or
 * warm) it draws an even 30; when the drawing itself is slow it draws smaller; only if even the
 * smallest at 30 can't keep up does it rest on a still frame, and it tries again 20 seconds later
 * or when you come back to the app, so it never freezes for good. With Reduce Motion it's one
 * still frame from the start. No WebGL, nothing at all.
 */
import { PhoneMotion } from './phone-motion.js';

/** How fast day and night move to a new setting (and a light change eases in). */
const LIGHT_EASE = 1.2;
/** How often the time of day is looked at again (ms). */
const LIGHT_CHECK = 30_000;

/** Draw sizes, as a share of the screen's pixels, from the start down to the smallest. */
export const SCALES = [0.5, 0.35, 0.25] as const;
/** Frames between checks on the pace. */
const CHECK_EVERY = 90;
/** Aiming for 60 a second, a median gap between drawn frames over this (ms) is too slow (about 38). */
const SLOW_GAP = 26;
/**
 * Up to here (ms) at 60 is the phone holding animation at 30 a second (Low Power Mode, or warm):
 * drop to an even 30 at the same size rather than shrinking. Past it, it's the drawing that's slow.
 */
const CAPPED_GAP = 40;
/** Aiming for 30 a second, a median gap over this (ms) is too slow (about 22). */
const SLOW_GAP_30 = 45;
/** After resting on a still frame for being too slow, it tries again this much later (ms). */
const RETRY_AFTER = 20_000;
const MAX_DT = 1 / 20;
/** Ripples fade out by this age (seconds); the shader stops drawing them there too. */
const RIPPLE_LIFE = 4;
const RIPPLE_SLOTS = 6;
/** A drag leaves a ripple at most this often (ms), and only once the finger has moved this far (CSS px). */
const TRAIL_EVERY = 80;
const TRAIL_SPACING = 16;
const TAP = 1;
const TRAIL = 0.45;
/** A drag's ripples fade faster than a tap's, so a long drag never cuts a loud one short. */
const TRAIL_FADE = 1.5;
/** Ripples swell in over this long (seconds) rather than appearing at full strength. */
const RIPPLE_ATTACK = 0.12;
/**
 * After drawing less (30 a second, or smaller), it tries a step back up this long after (ms),
 * doubling after each try that doesn't hold, to a limit. A brief stall (a busy page, starting a
 * screen recording) used to lower it for the rest of the visit.
 */
const CLIMB_AFTER = 10_000;
const CLIMB_AFTER_MAX = 160_000;
const DROP = 0.6;
const SHAKE = 0.9;
const DROP_GAP = [6, 11] as const;
const FADE_IN = 1.4;
/** How long the water takes to fade in (ms), for what waits on it being fully there. */
export const FADE_IN_MS = FADE_IN * 1000;
const FADE_OUT = 0.7;

export interface Wave {
	kx: number;
	ky: number;
	amp: number;
	/** Radians a second. */
	speed: number;
	/** Kept here and wrapped, so the GPU's floats never lose precision as time goes on. */
	phase: number;
}

/** The ten travelling waves, the same every time (seeded), from long swells to short chop. */
export function makeWaves(): Wave[] {
	let seed = 11;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	return Array.from({ length: 10 }, (_, i) => {
		const k = 14 * (48 / 14) ** (i / 9);
		const angle = 0.4 + (rnd() - 0.5) * 2.4;
		const amp = (0.42 / (k * k)) * (0.7 + rnd() * 0.6);
		const speed = 0.32 * Math.sqrt(k) * (0.8 + rnd() * 0.4);
		const phase = rnd() * Math.PI * 2;
		return { kx: Math.cos(angle) * k, ky: Math.sin(angle) * k, amp, speed, phase };
	});
}

export function advanceWaves(waves: Wave[], dt: number) {
	for (const wave of waves) wave.phase = (wave.phase + wave.speed * dt) % (Math.PI * 2);
}

/** Packs the waves for the shader's `wv[10]`: (kx, ky, amplitude, phase); a shake swells them. */
export function packWaves(waves: Wave[], kick: number, into = new Float32Array(40)) {
	// Written in place, every frame, so nothing is made for the garbage collector to clear up
	// (a collection mid-animation is a dropped frame).
	const swell = 1 + kick * 1.2;
	for (let i = 0, at = 0; i < waves.length; i++, at += 4) {
		const wave = waves[i];
		into[at] = wave.kx;
		into[at + 1] = wave.ky;
		into[at + 2] = wave.amp * swell;
		into[at + 3] = wave.phase;
	}
	return into;
}

/** Packs the ripples for the shader's `rip[6]` in place: (x, y, age, strength), 0 once faded. */
export function packRipples(
	ripples: readonly (Ripple | null)[],
	time: number,
	life: number,
	into: Float32Array
) {
	for (let i = 0, at = 0; i < ripples.length; i++, at += 4) {
		const ripple = ripples[i];
		const age = ripple ? time - ripple.born : 0;
		if (ripple && age <= life) {
			into[at] = ripple.x;
			into[at + 1] = ripple.y;
			into[at + 2] = age;
			into[at + 3] = rippleStrength(ripple, age);
		} else {
			into[at] = into[at + 1] = into[at + 2] = into[at + 3] = 0;
		}
	}
	return into;
}

/** A point on the screen in the shader's space: x across 0 to the aspect ratio, y up 0 to 1. */
export function toPool(clientX: number, clientY: number, width: number, height: number) {
	return { x: (clientX / width) * (width / height), y: 1 - clientY / height };
}

/** The next smaller draw size after this one, or null at the smallest. */
export function smallerScale(scale: number): number | null {
	const at = SCALES.findIndex((step) => step <= scale + 1e-6);
	return at >= 0 && at < SCALES.length - 1 ? SCALES[at + 1] : null;
}

/** The step back up from a lowered pace: the next size up first, then 60 a second; null at the top. */
export function paceUp(pace: Pace): Pace | null {
	const at = SCALES.findIndex((step) => step <= pace.scale + 1e-6);
	if (at > 0) return { ...pace, scale: SCALES[at - 1] };
	return pace.fps === 30 ? { ...pace, fps: 60 } : null;
}

/** Display frames per drawn frame, for an even pace: 60 on a 60Hz screen is 1, 30 is 2, on 120Hz 2 and 4. */
export function framesPerDraw(fps: number, refreshMs: number) {
	return Math.max(1, Math.round(1000 / fps / refreshMs));
}

/** What the shader is sent as a ripple's strength at this age: swelling in, and a drag's fading faster. */
export function rippleStrength(ripple: Ripple, age: number) {
	const t = Math.min(1, Math.max(0, age / RIPPLE_ATTACK));
	return ripple.strength * t * t * (3 - 2 * t) * Math.exp(-ripple.fade * age);
}

/** How it's drawing: the share of the screen's pixels, and frames a second it aims for. */
export interface Pace {
	scale: number;
	fps: 60 | 30;
}

/**
 * The pace after a check, from the median gap between drawn frames (ms): the same if it's keeping
 * up; an even 30 a second if the phone is holding animation there; smaller if the drawing itself
 * is slow; and 'rest' (a still frame for a while) only when even the smallest at 30 can't keep up.
 * It never stops for good: a rest is retried (RETRY_AFTER), and so is coming back to the app.
 */
export function paceAfter(pace: Pace, gap: number): Pace | 'rest' {
	const smaller = smallerScale(pace.scale);
	if (pace.fps === 60) {
		if (gap <= SLOW_GAP) return pace;
		if (gap <= CAPPED_GAP || smaller === null) return { ...pace, fps: 30 };
		return { ...pace, scale: smaller };
	}
	if (gap <= SLOW_GAP_30) return pace;
	return smaller === null ? 'rest' : { ...pace, scale: smaller };
}

export function median(values: number[]) {
	if (!values.length) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = sorted.length >> 1;
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface Ripple {
	x: number;
	y: number;
	/** When it started, on the light's own clock (seconds). */
	born: number;
	strength: number;
	/** Extra fading a second, on top of the shader's own (0 for taps and drops). */
	fade: number;
}

/** How the light is set: night (0 day to 1 night) and golden-hour warmth (0 to 1). */
export interface Light {
	night: number;
	gold: number;
}

export const DAY: Light = { night: 0, gold: 0 };
export const NIGHT: Light = { night: 1, gold: 0 };

const ease = (from: number, to: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
	return t * t * (3 - 2 * t);
};

/**
 * The light at this hour of the day (0 to 24, in the home's time zone): night until 6, dawn to
 * 7, a golden morning 7 to 9 (fading to plain day by 9), day, a golden evening 5 to 7, and dusk
 * to night by 8.
 */
export function lightAt(hours: number): Light {
	const night = Math.min(1, Math.max(0, 1 - ease(6, 7, hours) + ease(19, 20, hours)));
	const gold =
		ease(6.5, 7.25, hours) * (1 - ease(8.25, 9, hours)) +
		ease(17, 17.75, hours) * (1 - ease(19, 20, hours));
	return { night, gold: Math.min(1, gold) };
}

export interface PoolSettings {
	/** How fast the water moves, times as designed. */
	speed: number;
	focus: number;
	aberration: number;
}

export interface PoolLightOptions extends PoolSettings {
	/** Where the light should be now; asked at the start and every half minute. */
	light: () => Light;
	/** One still frame and nothing more (Reduce Motion). */
	still: boolean;
	/** The page's text is dark (light mode): the water is lifted and washed so it reads. */
	darkText: boolean;
}

const VERTEX = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

/* The water and the light: day and night exactly as designed, blended between (mode), warmed for golden hour (gold). */
const FRAGMENT = `precision highp float;
uniform vec2 res;uniform float mode;uniform float gold;uniform float ink;uniform vec2 drift;uniform float tilt;uniform float D;uniform float ca;uniform vec4 wv[10];uniform vec4 rip[6];
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float lum(float d,float hxx,float hyy,float hxy){float a=1.+d*hxx,b=1.+d*hyy,det=a*b-d*d*hxy*hxy;return 1./sqrt(det*det+.02);}
vec3 floorAlb(vec2 fp,float asp,float m){vec2 tp=fp*16.;vec2 g=abs(fract(tp)-.5);float grt=smoothstep(.44,.49,max(g.x,g.y));float tv=hsh(floor(tp));
float dx=abs(fp.x-asp*.5);float ln=(1.-smoothstep(.016,.02,dx))*(1.-smoothstep(.855,.86,fp.y));
ln=max(ln,(1.-smoothstep(.076,.08,dx))*(1.-smoothstep(.016,.02,abs(fp.y-.86))));
vec3 a;if(m<.5){a=vec3(.12,.62,.93)*(.95+.05*tv);a=mix(a,vec3(.3,.8,.98),grt*.7);a=mix(a,vec3(.10,.44,.70),ln*.5);}
else{a=vec3(.20,.50,.62)*(.92+.08*tv);a=mix(a,vec3(.43,.66,.72),grt*.92);a=mix(a,vec3(.03,.08,.18),ln);}return a;}
void main(){vec2 uv=gl_FragCoord.xy/res;float asp=res.x/res.y;vec2 p=vec2(uv.x*asp,uv.y);vec2 q=p+drift;
vec2 gr=vec2(0.);float hxx=0.,hyy=0.,hxy=0.;
for(int i=0;i<10;i++){vec4 w=wv[i];float a=dot(w.xy,q)+w.w;float s=sin(a),c=cos(a);gr+=w.z*c*w.xy;hxx-=w.z*s*w.x*w.x;hyy-=w.z*s*w.y*w.y;hxy-=w.z*s*w.x*w.y;}
for(int k=0;k<6;k++){vec4 r=rip[k];if(r.w>0.&&r.z>0.&&r.z<4.){vec2 dv=p-r.xy;float rr=max(length(dv),.01);float u=rr-r.z*.32;if(abs(u)<.5){vec2 n=dv/rr;
float S=sin(40.*u),C=cos(40.*u),H=1./(1.+4.*rr),AGH=r.w*.001*exp(-r.z-30.*u*u)*H;float g=40.*C-60.*u*S-4.*H*S;
float g1=AGH*g,g2=AGH*((-60.*u-4.*H)*g-1660.*S-2400.*u*C+16.*H*H*S-160.*H*C);float tg=g1/rr;
gr+=g1*n;hxx+=g2*n.x*n.x+tg*(1.-n.x*n.x);hyy+=g2*n.y*n.y+tg*(1.-n.y*n.y);hxy+=(g2-tg)*n.x*n.y;}}}
vec2 cen=p-vec2(asp*.5,.5);vec2 base=gr*D*.28;
vec2 fR=p+base*(1.-.10*ca)-cen*.006*ca;vec2 fB=p+base*(1.+.10*ca)+cen*.006*ca;
float sR=1.-.05*ca,sB=1.+.06*ca;
vec3 L3=vec3(lum(D*sR,hxx,hyy,hxy),lum(D,hxx,hyy,hxy),lum(D*sB,hxx,hyy,hxy));
vec3 N=normalize(vec3(-gr*5.,1.));vec3 Ld=normalize(vec3(.15+tilt*.35,.2+gold*.5,1.-gold*.35));float sp=pow(max(dot(N,Ld),0.),400.);
vec3 col=vec3(0.);
if(mode<.999){vec3 alb=vec3(floorAlb(fR,asp,0.).r,floorAlb(p+base,asp,0.).g,floorAlb(fB,asp,0.).b);
vec3 c=alb*(.6+.4*min(L3,vec3(2.2)))*mix(vec3(1.),vec3(1.16,.9,.78),gold)*mix(.9,1.,uv.y);c=1.-exp(-c*2.6);vec3 h=smoothstep(vec3(2.2),vec3(4.6),L3);c=mix(c,mix(vec3(1.),vec3(1.,.93,.85),gold),h*.9);c+=sp*.5*mix(vec3(1.),vec3(1.,.85,.7),gold);col+=c*(1.-mode);}
if(mode>.001){vec3 alb=vec3(floorAlb(fR,asp,1.).r,floorAlb(p+base,asp,1.).g,floorAlb(fB,asp,1.).b);
float glow=exp(-length((uv-vec2(.5,-.04))*vec2(1.3,1.7))*2.3);
vec3 c=alb*(glow*1.3*vec3(.7,.95,1.)+.07*L3*vec3(.6,.75,1.))+vec3(0.,.012,.03);c=1.-exp(-c*1.7);c+=sp*vec3(.5,.7,.9)*.3;col+=c*mode;}
float lu=dot(col,vec3(.3,.59,.11));
if(ink<.5){float sh=smoothstep(.12,.85,lu);col*=mix(vec3(mix(1.,.6,sh)),mix(vec3(.62),mix(vec3(.4,.62,.74),vec3(.62,.6,.58),gold),sh),1.-mode);}
else{col=mix(col,vec3(.8,.94,.99),.3*(1.-smoothstep(.3,.9,lu)));col=mix(col,vec3(.9,.97,1.),.12);}
col*=1.-.2*smoothstep(.35,.85,length((uv-.5)*vec2(1.,.7)));
gl_FragColor=vec4(col,1.);}`;

const UNIFORMS = ['res', 'mode', 'gold', 'ink', 'drift', 'tilt', 'D', 'ca', 'wv', 'rip'] as const;
type Uniform = (typeof UNIFORMS)[number];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
/** Day and night, and golden hour, snapped to 0 or 1 near the ends. */
const snap = (x: number) => (x < 0.001 ? 0 : x > 0.999 ? 1 : x);

export class PoolLight {
	private gl: WebGLRenderingContext | null = null;
	private uniforms = {} as Record<Uniform, WebGLUniformLocation | null>;
	private waves = makeWaves();
	private waveData = new Float32Array(40);
	private rippleData = new Float32Array(RIPPLE_SLOTS * 4);
	private ripples: (Ripple | null)[] = Array(RIPPLE_SLOTS).fill(null);
	private motion = new PhoneMotion({ shake: () => this.shake() });
	private tilt = 0;
	private drift = { x: 0, y: 0 };
	private kick = 0;
	/** The light as drawn, easing toward `target`. */
	private lit: Light = { ...DAY };
	private target: Light = { ...DAY };
	private lightTimer: ReturnType<typeof setInterval> | undefined;
	/** The light's own clock (seconds), stopped while the app is in the background. */
	private time = 0;
	private nextDrop = rand(...DROP_GAP);
	private scale: number = SCALES[0];
	/** Frames a second it aims for: 60, or an even 30 when the phone holds it there. */
	private fps: 60 | 30 = 60;
	/** Resting on a still frame for being too slow; tried again shortly (`retry`). */
	private resting = false;
	private retry: ReturnType<typeof setTimeout> | undefined;
	private frame = 0;
	private last = 0;
	private lastDrawAt = 0;
	private gaps: number[] = [];
	/** Frames drawn in the last second, for the development readout. */
	private drawn: number[] = [];
	/** Settled on one still frame (Reduce Motion, or too slow even at the smallest size). */
	private settled = false;
	private lost = false;
	private pressed = false;
	private lastTrail = 0;
	private trailX = 0;
	private trailY = 0;
	/** Display refresh, in ms between animation frames, eased from what it measures. */
	private refresh = 1000 / 60;
	private sinceDrawFrames = 0;
	/** Climbing back up: when to try, how long to wait after one that doesn't hold, and what to go back to. */
	private climbAt = 0;
	private climbWait = CLIMB_AFTER;
	private climbingFrom: Pace | null = null;
	private running = false;
	private cleanups: (() => void)[] = [];

	constructor(
		private canvas: HTMLCanvasElement,
		private options: PoolLightOptions
	) {}

	/** Whether this browser can draw it (WebGL); nothing is shown when it can't. */
	get available() {
		return this.gl !== null;
	}

	/** Whether a motion reading has arrived (so tilting works). */
	get hasMotion() {
		return this.motion.sensed;
	}

	/** For checking it in development: the browser console, the readout, the test scripts. */
	get stats() {
		const now = performance.now();
		this.drawn = this.drawn.filter((at) => now - at < 1000);
		return {
			fps: this.settled || this.resting ? 0 : this.drawn.length,
			aim: this.fps,
			scale: this.scale,
			settled: this.settled,
			resting: this.resting,
			ripples: this.ripples.filter((ripple) => ripple && this.time - ripple.born < RIPPLE_LIFE)
				.length,
			kick: Math.round(this.kick * 100) / 100,
			night: Math.round(this.lit.night * 100) / 100,
			gold: Math.round(this.lit.gold * 100) / 100,
			tilt: Math.round(this.tilt * 100) / 100,
			size: [this.canvas.width, this.canvas.height]
		};
	}

	/** Sets up WebGL and starts; false (and nothing drawn) when there's no WebGL here. */
	start(): boolean {
		if (!this.setUp()) return false;
		this.running = true;
		const on = <K extends keyof DocumentEventMap>(
			type: K,
			listener: (event: DocumentEventMap[K]) => void
		) => {
			document.addEventListener(type, listener, { passive: true });
			this.cleanups.push(() => document.removeEventListener(type, listener));
		};
		const resize = () => {
			this.resize();
			if (this.settled || this.resting) this.draw();
		};
		window.addEventListener('resize', resize, { passive: true });
		this.cleanups.push(() => window.removeEventListener('resize', resize));
		const lost = (event: Event) => {
			event.preventDefault();
			this.lost = true;
			cancelAnimationFrame(this.frame);
		};
		const restored = () => {
			this.lost = false;
			if (!this.setUp()) return;
			this.resetPace();
			if (this.settled || this.resting) this.draw();
			else this.loop();
		};
		this.canvas.addEventListener('webglcontextlost', lost);
		this.canvas.addEventListener('webglcontextrestored', restored);
		this.cleanups.push(() => {
			this.canvas.removeEventListener('webglcontextlost', lost);
			this.canvas.removeEventListener('webglcontextrestored', restored);
		});

		this.resize();
		this.target = this.options.light();
		this.lit = { ...this.target };
		this.lightTimer = setInterval(() => this.lookAtLight(), LIGHT_CHECK);
		this.cleanups.push(() => clearInterval(this.lightTimer));
		if (this.options.still) {
			// Reduce Motion: one still frame of calm water, redrawn only for a new size or mode.
			this.settled = true;
			this.draw();
			this.canvas.style.opacity = '1';
			return true;
		}

		this.cleanups.push(this.motion.listen());
		// Taps anywhere send out a ripple; dragging leaves a trail of smaller ones.
		on('pointerdown', (event) => {
			this.pressed = true;
			this.lastTrail = event.timeStamp;
			this.trailX = event.clientX;
			this.trailY = event.clientY;
			this.rippleAt(event.clientX, event.clientY, TAP);
		});
		on('pointermove', (event) => {
			if (!this.pressed || event.timeStamp - this.lastTrail < TRAIL_EVERY) return;
			const moved = Math.hypot(event.clientX - this.trailX, event.clientY - this.trailY);
			if (moved < TRAIL_SPACING) return;
			this.lastTrail = event.timeStamp;
			this.trailX = event.clientX;
			this.trailY = event.clientY;
			this.rippleAt(event.clientX, event.clientY, TRAIL, TRAIL_FADE);
		});
		const release = () => (this.pressed = false);
		on('pointerup', release);
		on('pointercancel', release);
		const visibility = () => {
			if (document.hidden) {
				cancelAnimationFrame(this.frame);
				return;
			}
			if (this.settled || this.lost) return;
			// Coming back is a fresh try, even after a rest.
			this.wake();
		};
		on('visibilitychange', visibility);

		this.canvas.style.transition = `opacity ${FADE_IN}s ease`;
		requestAnimationFrame(() => (this.canvas.style.opacity = '1'));
		this.loop();
		return true;
	}

	/** Fades out, then stops listening and drawing. */
	stop(): Promise<void> {
		const finish = () => {
			this.running = false;
			clearTimeout(this.retry);
			cancelAnimationFrame(this.frame);
			this.cleanups.forEach((cleanup) => cleanup());
			this.cleanups = [];
			this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
			this.gl = null;
		};
		if (this.options.still || !this.gl) {
			finish();
			return Promise.resolve();
		}
		this.canvas.style.transition = `opacity ${FADE_OUT}s ease`;
		this.canvas.style.opacity = '0';
		return new Promise((resolve) =>
			setTimeout(() => {
				finish();
				resolve();
			}, FADE_OUT * 1000)
		);
	}

	/** New speed, focus or aberration, straight away. */
	set(settings: PoolSettings) {
		Object.assign(this.options, settings);
		this.applyLook();
		if (this.settled) this.draw();
	}

	/** The page's text changed colour (light or dark mode): the water is softened to suit. */
	setDarkText(darkText: boolean) {
		this.options.darkText = darkText;
		if (this.settled) this.draw();
	}

	/** A new way of choosing the light (day, night, time of day): eases over to it. */
	setLight(light: () => Light) {
		this.options.light = light;
		this.lookAtLight();
	}

	private lookAtLight() {
		this.target = this.options.light();
		// A still frame jumps straight there; a moving one eases (step).
		if (this.settled) {
			this.lit = { ...this.target };
			this.draw();
		}
	}

	private applyLook() {
		const gl = this.gl;
		if (!gl) return;
		gl.uniform1f(this.uniforms.D, this.options.focus);
		gl.uniform1f(this.uniforms.ca, this.options.aberration);
	}

	/**
	 * A ripple from this point on the screen (CSS pixels from the top left), 0 to 1 strong. It takes
	 * the quietest of the six places, so a new one never cuts off a ripple that's still loud.
	 */
	rippleAt(clientX: number, clientY: number, strength: number, fade = 0) {
		if (this.settled) return;
		const { x, y } = toPool(clientX, clientY, innerWidth, innerHeight);
		let slot = 0;
		let quietest = Infinity;
		for (let i = 0; i < this.ripples.length; i++) {
			const ripple = this.ripples[i];
			const age = ripple ? this.time - ripple.born : RIPPLE_LIFE;
			const loud = age >= RIPPLE_LIFE ? -1 : rippleStrength(ripple!, age) * Math.exp(-age);
			if (loud < quietest) {
				quietest = loud;
				slot = i;
			}
		}
		this.ripples[slot] = { x, y, born: this.time, strength, fade };
	}

	/** A shake: the waves swell for a moment and four ripples drop in. */
	shake() {
		if (this.settled) return;
		this.kick = 1;
		for (let i = 0; i < 4; i++) this.rippleAt(rand(0, innerWidth), rand(0, innerHeight), SHAKE);
	}

	private setUp() {
		const gl = this.canvas.getContext('webgl', {
			alpha: false,
			antialias: false,
			depth: false,
			stencil: false,
			powerPreference: 'low-power',
			premultipliedAlpha: false,
			preserveDrawingBuffer: false
		});
		if (!gl) return false;
		const compile = (type: number, source: string) => {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
		};
		const vertex = compile(gl.VERTEX_SHADER, VERTEX);
		const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
		if (!vertex || !fragment) return false;
		const program = gl.createProgram()!;
		gl.attachShader(program, vertex);
		gl.attachShader(program, fragment);
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
		gl.useProgram(program);
		// One triangle over the whole screen (its corners past the edges).
		const buffer = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		const corner = gl.getAttribLocation(program, 'a');
		gl.enableVertexAttribArray(corner);
		gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
		for (const name of UNIFORMS) this.uniforms[name] = gl.getUniformLocation(program, name);
		this.gl = gl;
		// A new program (first time, or after the context was lost) has none of them set.
		this.sent.fill(-1);
		this.applyLook();
		return true;
	}

	private resize() {
		const ratio = Math.min(devicePixelRatio || 1, 2) * this.scale;
		this.canvas.width = Math.max(1, Math.round(innerWidth * ratio));
		this.canvas.height = Math.max(1, Math.round(innerHeight * ratio));
		this.gl?.viewport(0, 0, this.canvas.width, this.canvas.height);
	}

	private resetPace() {
		this.last = 0;
		this.sinceDrawFrames = 0;
		this.lastDrawAt = 0;
		this.gaps.length = 0;
	}

	private loop = () => {
		this.frame = requestAnimationFrame(this.tick);
	};

	/** One animation frame: the same function every time, so nothing new is made per frame. */
	private tick = (now: number) => {
		if (!this.running || this.lost) return;
		const gap = this.last ? now - this.last : 0;
		const dt = gap ? Math.min(MAX_DT, gap / 1000) : 1 / 60;
		this.last = now;
		this.step(dt);
		// Drawn every so many display frames, counted rather than timed: timing it let a slightly
		// early frame slip a whole frame now and then, an uneven step you could see while dragging.
		if (gap > 4 && gap < 50) this.refresh += (gap - this.refresh) * 0.05;
		if (++this.sinceDrawFrames >= framesPerDraw(this.fps, this.refresh)) {
			this.sinceDrawFrames = 0;
			this.draw();
			if (this.checkPace(now)) return;
		}
		this.frame = requestAnimationFrame(this.tick);
	};

	/** Watches the gaps between drawn frames; true when it's resting on a still frame. */
	private checkPace(now: number) {
		if (this.lastDrawAt) this.gaps.push(now - this.lastDrawAt);
		this.lastDrawAt = now;
		if (this.gaps.length < CHECK_EVERY) return false;
		const pace: Pace = { scale: this.scale, fps: this.fps };
		let next = paceAfter(pace, median(this.gaps));
		this.gaps.length = 0;
		const held = next !== 'rest' && next.scale === pace.scale && next.fps === pace.fps;
		if (this.climbingFrom) {
			// A step back up: kept if it held, otherwise back down, and a longer wait before the next.
			if (!held) {
				next = this.climbingFrom;
				this.climbWait = Math.min(this.climbWait * 2, CLIMB_AFTER_MAX);
			} else this.climbWait = CLIMB_AFTER;
			this.climbingFrom = null;
			this.climbAt = now + this.climbWait;
		} else if (!held) {
			this.climbAt = now + this.climbWait;
		} else if (now >= this.climbAt) {
			const up = paceUp(pace);
			if (up) {
				this.climbingFrom = pace;
				next = up;
			}
		}
		if (next !== 'rest') {
			const resized = next.scale !== this.scale;
			const changed = resized || next.fps !== this.fps;
			this.scale = next.scale;
			this.fps = next.fps;
			if (resized) this.resize();
			if (changed) this.resetPace();
			return false;
		}
		// Too slow even at its smallest and at 30: a still frame for now, and another go shortly.
		this.resting = true;
		this.draw();
		clearTimeout(this.retry);
		this.retry = setTimeout(() => {
			if (this.running && !document.hidden && !this.lost) this.wake();
		}, RETRY_AFTER);
		return true;
	}

	/** Starts drawing again after a rest or a spell in the background, timing afresh. */
	private wake() {
		clearTimeout(this.retry);
		cancelAnimationFrame(this.frame);
		this.resting = false;
		this.resetPace();
		this.loop();
	}

	private step(dt: number) {
		this.time += dt;
		// The tilt follows the phone gently; it drifts the light across and moves the glints.
		this.tilt += (this.motion.target.x - this.tilt) * Math.min(1, dt * 3);
		this.drift.x = (this.drift.x + this.tilt * dt * 0.08) % 50;
		const water = dt * this.options.speed;
		this.drift.y = (this.drift.y + water * 0.011) % 50;
		this.kick *= 0.3 ** dt;
		advanceWaves(this.waves, water);
		const towards = Math.min(1, dt * LIGHT_EASE);
		this.lit.night += (this.target.night - this.lit.night) * towards;
		this.lit.gold += (this.target.gold - this.lit.gold) * towards;
		// Now and then something drops in.
		this.nextDrop -= dt;
		if (this.nextDrop <= 0) {
			this.nextDrop = rand(...DROP_GAP);
			this.rippleAt(rand(0, innerWidth), rand(0, innerHeight), DROP);
		}
	}

	/** Uniforms that rarely change, set only when they do: [width, height, night, gold, ink]. */
	private sent = [-1, -1, -1, -1, -1];

	private draw() {
		const gl = this.gl;
		if (!gl || this.lost) return;
		const { uniforms: u, sent, canvas } = this;
		if (sent[0] !== canvas.width || sent[1] !== canvas.height) {
			gl.uniform2f(u.res, canvas.width, canvas.height);
			sent[0] = canvas.width;
			sent[1] = canvas.height;
		}
		// Snapped at the ends, so pure day and pure night draw only their own half of the shader.
		const night = snap(this.lit.night);
		const gold = snap(this.lit.gold);
		const ink = this.options.darkText ? 1 : 0;
		if (sent[2] !== night) gl.uniform1f(u.mode, (sent[2] = night));
		if (sent[3] !== gold) gl.uniform1f(u.gold, (sent[3] = gold));
		if (sent[4] !== ink) gl.uniform1f(u.ink, (sent[4] = ink));
		gl.uniform2f(u.drift, this.drift.x, this.drift.y);
		gl.uniform1f(u.tilt, this.tilt);
		gl.uniform4fv(u.wv, packWaves(this.waves, this.kick, this.waveData));
		gl.uniform4fv(u.rip, packRipples(this.ripples, this.time, RIPPLE_LIFE, this.rippleData));
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		// Frames drawn, for the development readout only.
		if (import.meta.env.DEV) {
			this.drawn.push(performance.now());
			if (this.drawn.length > 240) this.drawn.splice(0, this.drawn.length - 120);
		}
	}
}
