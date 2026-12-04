/**
 * The summer pool light: the bottom of a pool seen through moving water, behind the page, Boxing
 * Day to the end of February. Sunlit tiles by day (light mode), a lit pool at night (dark mode).
 * Taps send out ripples, dragging leaves a trail of smaller ones, and now and then something drops
 * in on its own. Tilting the phone drifts the light and moves the sun's glints; a shake whips the
 * water up and drops four ripples at once. The tilt and shakes come from the snow globe's motion
 * reading (phone-motion.ts), with no asking of its own.
 *
 * One WebGL 1 full-screen triangle and one fragment shader (exactly as designed: change the look
 * only through FOCUS and ABERRATION). The water is ten travelling waves plus up to six ripples;
 * the shader turns their slopes and curvature into the bright, wobbling lines of light (caustics)
 * on the tiled floor.
 *
 * Kind to the battery: drawn at a quarter of the screen's pixels or less (half the resolution,
 * no more than twice standard, then stretched), up to 60 frames a second evenly paced (every
 * other frame on a 120Hz screen), nothing at all while the app is in the background, and a
 * safety net: if frames come slower than about 38 a second it draws smaller still, and past the
 * smallest it settles on one still frame. With Reduce Motion it's that one still frame from the
 * start. No WebGL, nothing at all.
 */
import { PhoneMotion } from './phone-motion.js';

/** How tightly the water focuses the light into lines. */
export const FOCUS = 1.9;
/** How far red and blue part at the edges of a line of light. */
export const ABERRATION = 1.7;

/** Draw sizes, as a share of the screen's pixels, from the start down to the smallest. */
export const SCALES = [0.5, 0.35, 0.25] as const;
/** Frames between checks on the pace. */
const CHECK_EVERY = 90;
/** A median gap between drawn frames over this (ms) is too slow (about 38 a second). */
const SLOW_GAP = 26;
const MAX_DT = 1 / 20;
/** Ripples fade out by this age (seconds); the shader stops drawing them there too. */
const RIPPLE_LIFE = 4;
const RIPPLE_SLOTS = 6;
const TRAIL_EVERY = 50;
const TAP = 1;
const TRAIL = 0.55;
const DROP = 0.6;
const SHAKE = 0.9;
const DROP_GAP = [6, 11] as const;
const FADE_IN = 1.4;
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
	waves.forEach((wave, i) => {
		into.set([wave.kx, wave.ky, wave.amp * (1 + kick * 1.2), wave.phase], i * 4);
	});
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

export function median(values: number[]) {
	if (!values.length) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = sorted.length >> 1;
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

interface Ripple {
	x: number;
	y: number;
	/** When it started, on the light's own clock (seconds). */
	born: number;
	strength: number;
}

export interface PoolLightOptions {
	night: boolean;
	/** One still frame and nothing more (Reduce Motion). */
	still: boolean;
}

const VERTEX = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

/* The water and the light, exactly as designed. */
const FRAGMENT = `precision highp float;
uniform vec2 res;uniform float mode;uniform vec2 drift;uniform float tilt;uniform float D;uniform float ca;uniform vec4 wv[10];uniform vec4 rip[6];
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float rg(float r,float age,float s){float fr=r-age*.32;return s*.001*sin(fr*40.)*exp(-fr*fr*30.)*exp(-age)/(1.+r*4.);}
float lum(float d,float hxx,float hyy,float hxy){float a=1.+d*hxx,b=1.+d*hyy,det=a*b-d*d*hxy*hxy;return 1./sqrt(det*det+.02);}
vec3 floorAlb(vec2 fp,float asp){vec2 tp=fp*16.;vec2 g=abs(fract(tp)-.5);float grt=smoothstep(.44,.49,max(g.x,g.y));float tv=hsh(floor(tp));
float dx=abs(fp.x-asp*.5);float ln=(1.-smoothstep(.016,.02,dx))*(1.-smoothstep(.855,.86,fp.y));
ln=max(ln,(1.-smoothstep(.076,.08,dx))*(1.-smoothstep(.016,.02,abs(fp.y-.86))));
vec3 a;if(mode<.5){a=vec3(.26,.58,.72)*(.93+.07*tv);a=mix(a,vec3(.55,.76,.82),grt*.8);a=mix(a,vec3(.05,.14,.34),ln);}
else{a=vec3(.20,.50,.62)*(.92+.08*tv);a=mix(a,vec3(.32,.55,.62),grt*.8);a=mix(a,vec3(.03,.08,.18),ln);}return a;}
void main(){vec2 uv=gl_FragCoord.xy/res;float asp=res.x/res.y;vec2 p=vec2(uv.x*asp,uv.y);vec2 q=p+drift;
vec2 gr=vec2(0.);float hxx=0.,hyy=0.,hxy=0.;
for(int i=0;i<10;i++){vec4 w=wv[i];float a=dot(w.xy,q)+w.w;float s=sin(a),c=cos(a);gr+=w.z*c*w.xy;hxx-=w.z*s*w.x*w.x;hyy-=w.z*s*w.y*w.y;hxy-=w.z*s*w.x*w.y;}
for(int k=0;k<6;k++){vec4 r=rip[k];if(r.w>0.&&r.z>0.&&r.z<4.){vec2 dv=p-r.xy;float rr=max(length(dv),.01);vec2 n=dv/rr;float e=.0015;
float g0=rg(rr,r.z,r.w),gp=rg(rr+e,r.z,r.w),gm=rg(rr-e,r.z,r.w);float g1=(gp-gm)/(2.*e),g2=(gp-2.*g0+gm)/(e*e);float tg=g1/rr;
gr+=g1*n;hxx+=g2*n.x*n.x+tg*(1.-n.x*n.x);hyy+=g2*n.y*n.y+tg*(1.-n.y*n.y);hxy+=(g2-tg)*n.x*n.y;}}
vec2 cen=p-vec2(asp*.5,.5);vec2 base=gr*D*.28;
vec2 fR=p+base*(1.-.10*ca)-cen*.006*ca;vec2 fB=p+base*(1.+.10*ca)+cen*.006*ca;
vec3 alb=vec3(floorAlb(fR,asp).r,floorAlb(p+base,asp).g,floorAlb(fB,asp).b);
float sR=1.-.05*ca,sB=1.+.06*ca;
vec3 L3=vec3(lum(D*sR,hxx,hyy,hxy),lum(D,hxx,hyy,hxy),lum(D*sB,hxx,hyy,hxy));
vec3 N=normalize(vec3(-gr*5.,1.));vec3 Ld=normalize(vec3(.15+tilt*.35,.2,1.));float sp=pow(max(dot(N,Ld),0.),400.);
vec3 col;
if(mode<.5){col=alb*(.20+.80*L3)*vec3(1.,.97,.9)*vec3(.66,.88,1.)*mix(.78,1.,uv.y);col=1.-exp(-col*1.45);col+=sp*.6+vec3(0.,.01,.02);}
else{float glow=exp(-length((uv-vec2(.5,-.04))*vec2(1.3,1.7))*2.3);
col=alb*(glow*1.3*vec3(.7,.95,1.)+.07*L3*vec3(.6,.75,1.))+vec3(0.,.012,.03);col=1.-exp(-col*1.7);col+=sp*vec3(.5,.7,.9)*.3;}
col*=1.-.2*smoothstep(.35,.85,length((uv-.5)*vec2(1.,.7)));
gl_FragColor=vec4(col,1.);}`;

const UNIFORMS = ['res', 'mode', 'drift', 'tilt', 'D', 'ca', 'wv', 'rip'] as const;
type Uniform = (typeof UNIFORMS)[number];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export class PoolLight {
	private gl: WebGLRenderingContext | null = null;
	private uniforms = {} as Record<Uniform, WebGLUniformLocation | null>;
	private waves = makeWaves();
	private waveData = new Float32Array(40);
	private rippleData = new Float32Array(RIPPLE_SLOTS * 4);
	private ripples: (Ripple | null)[] = Array(RIPPLE_SLOTS).fill(null);
	private nextSlot = 0;
	private motion = new PhoneMotion({ shake: () => this.shake() });
	private tilt = 0;
	private drift = { x: 0, y: 0 };
	private kick = 0;
	/** The light's own clock (seconds), stopped while the app is in the background. */
	private time = 0;
	private nextDrop = rand(...DROP_GAP);
	private scale: number = SCALES[0];
	private frame = 0;
	private last = 0;
	private sinceDraw = 0;
	private lastDrawAt = 0;
	private gaps: number[] = [];
	/** Frames drawn in the last second, for the development readout. */
	private drawn: number[] = [];
	/** Settled on one still frame (Reduce Motion, or too slow even at the smallest size). */
	private settled = false;
	private lost = false;
	private pressed = false;
	private lastTrail = 0;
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
			fps: this.settled ? 0 : this.drawn.length,
			scale: this.scale,
			settled: this.settled,
			ripples: this.ripples.filter((ripple) => ripple && this.time - ripple.born < RIPPLE_LIFE)
				.length,
			kick: Math.round(this.kick * 100) / 100,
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
			if (this.settled) this.draw();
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
			if (this.settled) this.draw();
			else this.loop();
		};
		this.canvas.addEventListener('webglcontextlost', lost);
		this.canvas.addEventListener('webglcontextrestored', restored);
		this.cleanups.push(() => {
			this.canvas.removeEventListener('webglcontextlost', lost);
			this.canvas.removeEventListener('webglcontextrestored', restored);
		});

		this.resize();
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
			this.rippleAt(event.clientX, event.clientY, TAP);
		});
		on('pointermove', (event) => {
			if (!this.pressed || event.timeStamp - this.lastTrail < TRAIL_EVERY) return;
			this.lastTrail = event.timeStamp;
			this.rippleAt(event.clientX, event.clientY, TRAIL);
		});
		const release = () => (this.pressed = false);
		on('pointerup', release);
		on('pointercancel', release);
		const visibility = () => {
			if (document.hidden) cancelAnimationFrame(this.frame);
			else if (!this.settled && !this.lost) {
				this.resetPace();
				this.loop();
			}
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

	setNight(night: boolean) {
		this.options.night = night;
		if (this.settled) this.draw();
	}

	/** A ripple from this point on the screen (CSS pixels from the top left), 0 to 1 strong. */
	rippleAt(clientX: number, clientY: number, strength: number) {
		if (this.settled) return;
		const { x, y } = toPool(clientX, clientY, innerWidth, innerHeight);
		this.ripples[this.nextSlot] = { x, y, born: this.time, strength };
		this.nextSlot = (this.nextSlot + 1) % RIPPLE_SLOTS;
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
		gl.uniform1f(this.uniforms.D, FOCUS);
		gl.uniform1f(this.uniforms.ca, ABERRATION);
		this.gl = gl;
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
		this.sinceDraw = 0;
		this.lastDrawAt = 0;
		this.gaps = [];
	}

	private loop = () => {
		this.frame = requestAnimationFrame((now) => {
			if (!this.running || this.lost) return;
			const dt = this.last ? Math.min(MAX_DT, (now - this.last) / 1000) : 1 / 60;
			this.last = now;
			this.step(dt);
			// Every frame up to 60 a second, evenly: on a 120Hz screen, every other one.
			this.sinceDraw += dt;
			if (this.sinceDraw >= 1 / 62) {
				this.sinceDraw = 0;
				this.draw();
				if (this.checkPace(now)) return;
			}
			this.loop();
		});
	};

	/** Watches the gaps between drawn frames; true when it's settled on a still frame. */
	private checkPace(now: number) {
		if (this.lastDrawAt) this.gaps.push(now - this.lastDrawAt);
		this.lastDrawAt = now;
		if (this.gaps.length < CHECK_EVERY) return false;
		const slow = median(this.gaps) > SLOW_GAP;
		this.gaps = [];
		if (!slow) return false;
		const next = smallerScale(this.scale);
		if (next !== null) {
			this.scale = next;
			this.resize();
			this.resetPace();
			return false;
		}
		// Too slow even at the smallest: one still frame, and stop.
		this.settled = true;
		this.ripples.fill(null);
		this.draw();
		return true;
	}

	private step(dt: number) {
		this.time += dt;
		// The tilt follows the phone gently; it drifts the light across and moves the glints.
		this.tilt += (this.motion.target.x - this.tilt) * Math.min(1, dt * 3);
		this.drift.x = (this.drift.x + this.tilt * dt * 0.08) % 50;
		this.drift.y = (this.drift.y + dt * 0.011) % 50;
		this.kick *= 0.3 ** dt;
		advanceWaves(this.waves, dt);
		// Now and then something drops in.
		this.nextDrop -= dt;
		if (this.nextDrop <= 0) {
			this.nextDrop = rand(...DROP_GAP);
			this.rippleAt(rand(0, innerWidth), rand(0, innerHeight), DROP);
		}
	}

	private draw() {
		const gl = this.gl;
		if (!gl || this.lost) return;
		const { uniforms: u } = this;
		gl.uniform2f(u.res, this.canvas.width, this.canvas.height);
		gl.uniform1f(u.mode, this.options.night ? 1 : 0);
		gl.uniform2f(u.drift, this.drift.x, this.drift.y);
		gl.uniform1f(u.tilt, this.tilt);
		gl.uniform4fv(u.wv, packWaves(this.waves, this.kick, this.waveData));
		this.ripples.forEach((ripple, i) => {
			const age = ripple ? this.time - ripple.born : 0;
			const live = ripple && age <= RIPPLE_LIFE;
			this.rippleData.set(live ? [ripple.x, ripple.y, age, ripple.strength] : [0, 0, 0, 0], i * 4);
		});
		gl.uniform4fv(u.rip, this.rippleData);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		this.drawn.push(performance.now());
		if (this.drawn.length > 240) this.drawn.splice(0, this.drawn.length - 120);
	}
}
