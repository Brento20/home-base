/**
 * The table's sounds, made on the spot from tones and noise (as Bin Chicken's are: nothing to
 * fetch). Tiles are dense, heavy little blocks on wool, so a clack is dull: a short knock low down with the
 * top rolled off, and no ring (the first ones rang up near 3 kHz and a wash was harsh). Timber
 * answers lower and felt hardly at all. Nothing plays until the first tap (`wake`), nor while it's
 * muted, and a phone on silent stays silent.
 */

export type Knock = 'tile' | 'wood' | 'felt';

/** Pairs climb a five-note scale, so a round has a shape to it. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
/** Knocks closer together than this (ms) run into one, so a falling heap doesn't buzz. */
const APART = 48;

export function createSounds() {
	let audio: AudioContext | undefined;
	let out: AudioNode | undefined;
	let hiss: AudioBuffer | undefined;
	let on = true;
	let lastKnock = 0;

	const ready = () => (on && audio?.state === 'running' && out && hiss ? audio : null);

	function tone(
		hz: number,
		seconds: number,
		loud: number,
		when = 0,
		type: OscillatorType = 'sine'
	) {
		const ac = ready();
		if (!ac) return;
		const t = ac.currentTime + when;
		const voice = ac.createOscillator();
		const level = ac.createGain();
		voice.type = type;
		voice.frequency.value = hz;
		level.gain.setValueAtTime(0, t);
		level.gain.linearRampToValueAtTime(loud, t + 0.002);
		level.gain.exponentialRampToValueAtTime(0.0006, t + seconds);
		voice.connect(level).connect(out!);
		voice.start(t);
		voice.stop(t + seconds);
	}

	function click(hz: number, seconds: number, loud: number, when = 0, sharp = 1.2) {
		const ac = ready();
		if (!ac) return;
		const t = ac.currentTime + when;
		const source = ac.createBufferSource();
		const band = ac.createBiquadFilter();
		const level = ac.createGain();
		source.buffer = hiss!;
		band.type = 'bandpass';
		band.frequency.value = hz;
		band.Q.value = sharp;
		level.gain.setValueAtTime(loud, t);
		level.gain.exponentialRampToValueAtTime(0.0006, t + seconds);
		source.connect(band).connect(level).connect(out!);
		source.start(t, Math.random() * 0.2, seconds);
	}

	function clack(loud: number, when = 0) {
		// Every tile rings a little differently.
		const k = 0.92 + Math.random() * 0.18;
		click(760 * k, 0.026, loud * 1.1, when, 0.9);
		tone(430 * k, 0.05, loud * 0.42, when, 'triangle');
		tone(690 * k, 0.028, loud * 0.16, when);
	}
	function knock(loud: number, when = 0) {
		const k = 0.92 + Math.random() * 0.16;
		click(380 * k, 0.04, loud * 0.9, when, 0.9);
		tone(165 * k, 0.1, loud * 0.5, when, 'triangle');
		tone(290 * k, 0.055, loud * 0.18, when);
	}

	return {
		/** From inside a tap, as phones insist. */
		wake() {
			if (!on) return;
			try {
				if (!audio) {
					// Under your music rather than instead of it, and quiet when the phone is.
					const session = (navigator as { audioSession?: { type: string } }).audioSession;
					if (session) session.type = 'ambient';
					audio = new AudioContext();
					const soft = audio.createBiquadFilter();
					soft.type = 'lowpass';
					soft.frequency.value = 1700;
					soft.Q.value = 0.5;
					soft.connect(audio.createDynamicsCompressor()).connect(audio.destination);
					out = soft;
					hiss = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.3), audio.sampleRate);
					const data = hiss.getChannelData(0);
					for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
				}
				if (audio.state !== 'running') void audio.resume().catch(() => {});
			} catch {
				// No sound on this phone, then.
			}
		},
		set(value: boolean) {
			on = value;
		},
		/** Two things meeting, at a speed (tile widths a second). */
		hit(what: Knock, speed: number) {
			const now = performance.now();
			if (speed < 1.4 || now - lastKnock < APART) return;
			lastKnock = now;
			const loud = Math.min(1, speed / 14) ** 0.9 * 0.5;
			if (what === 'tile') clack(loud);
			else if (what === 'wood') knock(loud);
			else click(210, 0.05, loud * 0.9, 0, 0.7);
		},
		/** A tile set down after turning over. */
		turn() {
			clack(0.1);
			click(420, 0.04, 0.1);
		},
		/** Dealt: the rows clicking into place. */
		deal() {
			for (let i = 0; i < 6; i++) clack(0.07 + Math.random() * 0.04, 0.62 + i * 0.1);
		},
		/** A pair meeting: a clack, then a soft bell, higher for each pair in the round. */
		pair(n: number) {
			clack(0.3);
			const hz = SCALE[Math.min(SCALE.length - 1, Math.max(0, n))];
			tone(hz, 0.9, 0.07, 0.03);
			tone(hz * 2.01, 0.5, 0.02, 0.03);
			tone(hz * 1.5, 0.8, 0.035, 0.1);
		},
		/** Standing on the rack. */
		rack() {
			knock(0.13);
			clack(0.09, 0.055);
		},
		/** The treasure turned over. */
		treasure() {
			clack(0.2);
			[261.63, 392, 523.25, 783.99].forEach((hz, i) => tone(hz, 1.8, 0.05, 0.05 + i * 0.09));
		},
		close() {
			void audio?.close().catch(() => {});
			audio = undefined;
		}
	};
}
