/**
 * Every sound, made on the spot from tones and noise: no recordings to fetch. What happens in the
 * game (SND), and what each place sounds like (a quiet bed underneath, and something every few
 * seconds). Nothing plays until the first tap (`wake`), and nothing at all once it's muted.
 */
import type { Place } from './types.js';

let ac: AudioContext | undefined;
let soundOn = true;

/** From inside a tap, as phones insist. */
export function wake() {
	try {
		ac ??= new AudioContext();
		void ac.resume();
	} catch {
		// No sound on this phone, then.
	}
}

function tone(
	from: number,
	to: number,
	seconds: number,
	type: OscillatorType = 'sine',
	loud = 0.12,
	when = 0
) {
	if (!ac || !soundOn) return;
	const o = ac.createOscillator();
	const v = ac.createGain();
	const t = ac.currentTime + when;
	o.type = type;
	o.frequency.setValueAtTime(from, t);
	o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + seconds);
	v.gain.setValueAtTime(loud, t);
	v.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
	o.connect(v).connect(ac.destination);
	o.start(t);
	o.stop(t + seconds);
}

/** A puff of noise around one pitch, dying away. */
function noise(seconds: number, hz: number, loud = 0.2, when = 0) {
	if (!ac || !soundOn) return;
	const n = Math.floor(ac.sampleRate * seconds);
	const buffer = ac.createBuffer(1, n, ac.sampleRate);
	const data = buffer.getChannelData(0);
	for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
	const s = ac.createBufferSource();
	const f = ac.createBiquadFilter();
	const v = ac.createGain();
	s.buffer = buffer;
	f.type = 'bandpass';
	f.frequency.value = hz;
	v.gain.value = loud;
	s.connect(f).connect(v).connect(ac.destination);
	s.start(ac.currentTime + when);
}

const note = (hz: number, seconds: number, type: OscillatorType, loud: number, when = 0) =>
	tone(hz, hz * 0.997, seconds, type, loud, when);
/** Notes a beat apart; 0 is a rest. */
const tune = (notes: number[], beat: number, seconds: number, type: OscillatorType, loud: number) =>
	notes.forEach((hz, i) => hz && note(hz, seconds, type, loud, i * beat));

/* ---------- Things that happen ---------- */

export const SND = {
	honk() {
		tone(310, 170, 0.2, 'sawtooth', 0.09);
		tone(247, 130, 0.22, 'square', 0.05);
	},
	grab() {
		tone(520, 900, 0.07, 'square', 0.05);
	},
	stack(n: number) {
		tone(300 + n * 55, 420 + n * 55, 0.08, 'triangle', 0.14);
	},
	bank(i: number) {
		tone(660 + i * 70, 990 + i * 70, 0.1, 'triangle', 0.15);
	},
	whack() {
		noise(0.22, 700, 0.6);
		tone(150, 50, 0.22, 'sine', 0.3);
	},
	topple() {
		tone(700, 180, 0.3, 'triangle', 0.12);
		noise(0.15, 1400, 0.2);
	},
	swoop() {
		tone(1500, 500, 0.4, 'sine', 0.07);
	},
	wet() {
		noise(0.16, 3200, 0.25);
	},
	bell() {
		tone(1250, 1240, 0.09, 'triangle', 0.09);
		tone(1250, 1240, 0.12, 'triangle', 0.09, 0.13);
	},
	end() {
		tone(440, 440, 0.16, 'square', 0.07);
		tone(330, 330, 0.4, 'square', 0.07, 0.18);
	},
	tick() {
		tone(900, 900, 0.04, 'square', 0.04);
	},
	blower() {
		noise(1.2, 900, 0.14);
		tone(95, 88, 1.2, 'sawtooth', 0.02);
	},
	crash() {
		noise(1.8, 620, 0.16);
		noise(1.1, 1900, 0.05);
	},
	thunder() {
		noise(1.5, 110, 0.6);
		tone(60, 36, 1.3, 'sine', 0.16);
	},
	boom() {
		noise(0.7, 170, 0.5);
		tone(110, 42, 0.45, 'sine', 0.22);
		for (let i = 0; i < 5; i++)
			tone(2400 + i * 320, 1800, 0.05, 'triangle', 0.018, 0.16 + i * 0.05);
	},
	bark() {
		for (const w of [0, 0.17]) {
			tone(430, 190, 0.1, 'sawtooth', 0.08, w);
			tone(300, 150, 0.1, 'square', 0.04, w);
		}
	},
	squeak() {
		tone(1500, 2300, 0.08, 'triangle', 0.09);
		tone(2200, 1500, 0.08, 'triangle', 0.07, 0.09);
	},
	flap() {
		for (let i = 0; i < 5; i++) setTimeout(() => noise(0.045, 1300 + i * 120, 0.16), i * 55);
	},
	boing() {
		tone(140, 520, 0.12, 'triangle', 0.13);
		tone(520, 170, 0.22, 'triangle', 0.1, 0.12);
	},
	zap() {
		tone(120, 90, 0.22, 'sawtooth', 0.07);
		noise(0.16, 4200, 0.12);
	},
	rustle() {
		noise(0.22, 3600, 0.12);
	}
};
export type SoundName = keyof typeof SND;

/* ---------- Around the place ---------- */

const CALLS: Record<string, () => void> = {
	gull() {
		const p = 1 + Math.random() * 0.2;
		for (let i = 0; i < 3; i++) tone(1150 * p, 720 * p, 0.17, 'triangle', 0.022, i * 0.23);
	},
	horn() {
		note(146, 1.1, 'sawtooth', 0.016);
		note(185, 1.1, 'triangle', 0.03);
	},
	cocky() {
		for (let i = 0; i < 2; i++) {
			tone(1500, 900, 0.28, 'sawtooth', 0.014, i * 0.36);
			tone(1320, 760, 0.28, 'square', 0.007, i * 0.36);
		}
	},
	chirp() {
		const p = 2300 + Math.random() * 900;
		for (let i = 0; i < 3 + Math.random() * 3; i++)
			tone(p, p * (i % 2 ? 1.22 : 0.86), 0.07, 'sine', 0.028, i * 0.11);
	},
	hooves() {
		for (let i = 0; i < 8; i++) tone(i % 2 ? 620 : 480, 240, 0.045, 'triangle', 0.05, i * 0.17);
	},
	bark() {
		[0, 0.2].forEach((w) => tone(400, 210, 0.09, 'triangle', 0.028, w));
	},
	plane() {
		noise(4.2, 260, 0.13);
	},
	organ() {
		tune([523, 659, 784, 659, 698, 587, 523, 494, 523], 0.17, 0.16, 'square', 0.013);
		tune([262, 0, 330, 0, 349, 0, 262], 0.17, 0.2, 'triangle', 0.026);
	},
	whee() {
		for (let i = 0; i < 4; i++) tone(620 + i * 70, 1250 + i * 60, 0.7, 'sine', 0.011, i * 0.05);
	},
	tram() {
		for (const w of [0, 0.2, 0.6]) {
			note(1480, 0.4, 'triangle', 0.028, w);
			note(2217, 0.3, 'sine', 0.014, w);
		}
	},
	whip() {
		tone(1500, 1540, 0.55, 'sine', 0.026);
		tone(1500, 5200, 0.07, 'sine', 0.05, 0.56);
		for (const w of [0.72, 0.82]) tone(3100, 2500, 0.06, 'sine', 0.024, w);
	},
	buzz() {
		tone(205, 232, 0.8, 'sawtooth', 0.012);
		tone(232, 196, 0.5, 'sawtooth', 0.012, 0.8);
	},
	crow() {
		for (const [w, l] of [
			[0, 0.22],
			[0.3, 0.22],
			[0.6, 0.7]
		])
			tone(640, 430, l, 'sawtooth', 0.014, w);
	},
	accordion() {
		for (const d of [0, 3])
			tune(
				[440 + d, 523 + d, 659 + d, 587 + d, 523 + d, 494 + d, 440 + d],
				0.21,
				0.24,
				'sawtooth',
				0.008
			);
		tune([220, 330, 330, 196, 294, 294, 220], 0.21, 0.18, 'triangle', 0.02);
	},
	coo() {
		tone(380, 430, 0.2, 'sine', 0.035);
		tone(430, 350, 0.42, 'sine', 0.035, 0.24);
	},
	chime() {
		tune([784, 659, 880, 988], 0.24, 0.55, 'sine', 0.026);
	},
	swish() {
		noise(1.5, 1100, 0.07);
	},
	taxi() {
		for (const w of [0, 0.19]) {
			note(415, 0.13, 'square', 0.013, w);
			note(523, 0.13, 'square', 0.012, w);
		}
	},
	jazz() {
		tune([392, 466, 523, 0, 554, 523, 466, 0, 392], 0.15, 0.17, 'triangle', 0.028);
	}
};

/** Around which pitch, how narrow, how loud, and how slowly it swells. */
const BEDS: Record<Place['bed'], [hz: number, narrow: number, loud: number, swell: number]> = {
	water: [520, 0.7, 0.05, 0.28],
	sea: [480, 0.5, 0.1, 0.13],
	birds: [2600, 0.5, 0.012, 0.2],
	wind: [360, 0.6, 0.075, 0.17],
	crowd: [620, 0.9, 0.035, 0.5],
	crickets: [4300, 9, 0.05, 6]
};

let bed: { gain: GainNode; source: AudioBufferSourceNode } | null = null;
/** Seconds until each of the place's calls comes round again. */
let callsIn: number[] = [];

/** The place goes quiet. */
export function hush() {
	if (!bed || !ac) return;
	bed.gain.gain.cancelScheduledValues(ac.currentTime);
	bed.gain.gain.setTargetAtTime(0, ac.currentTime, 0.25);
	bed.source.stop(ac.currentTime + 1.2);
	bed = null;
}

/** The place starts up: its bed fades in, and its calls get their turns. */
export function listen(place: Place) {
	hush();
	callsIn = place.calls.map(([, every], i) => 0.8 + i * 1.7 + Math.random() * every * 0.4);
	if (!ac || !soundOn) return;
	const [hz, narrow, loud, swell] = BEDS[place.bed];
	const n = ac.sampleRate * 3;
	const buffer = ac.createBuffer(1, n, ac.sampleRate);
	const data = buffer.getChannelData(0);
	let last = 0;
	for (let i = 0; i < n; i++) {
		last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
		// Faded at both ends, so the join as it loops can't be heard.
		data[i] = last * Math.min(1, i / 2000, (n - i) / 2000);
	}
	const source = ac.createBufferSource();
	const filter = ac.createBiquadFilter();
	const gain = ac.createGain();
	const wave = ac.createOscillator();
	const depth = ac.createGain();
	source.buffer = buffer;
	source.loop = true;
	filter.type = 'bandpass';
	filter.frequency.value = hz;
	filter.Q.value = narrow;
	gain.gain.value = 0;
	gain.gain.setTargetAtTime(loud, ac.currentTime, 0.6);
	wave.frequency.value = swell;
	depth.gain.value = loud * 0.55;
	wave.connect(depth).connect(gain.gain);
	source.connect(filter).connect(gain).connect(ac.destination);
	source.start();
	wave.start();
	source.onended = () => wave.stop();
	bed = { gain, source };
}

export function chatter(place: Place, dt: number) {
	if (!ac || !soundOn) return;
	place.calls.forEach(([name, every], i) => {
		callsIn[i] = (callsIn[i] ?? every) - dt;
		if (callsIn[i] >= 0) return;
		callsIn[i] = every * (0.75 + Math.random() * 0.6);
		CALLS[name]();
	});
}

export function setSoundOn(on: boolean) {
	soundOn = on;
	if (!on) hush();
}
/** Closing the game: the phone gets its speaker back. */
export function closeSound() {
	hush();
	void ac?.close().catch(() => {});
	ac = undefined;
}
