/**
 * Reading the phone's motion, for the background effects (the snow globe, the pool light): which
 * way is down, and when it's shaken. Moved here unchanged from the snow globe so both read it the
 * same way, with the same permission (asked for only from the snow globe's switch, never here).
 *
 * Gravity comes from `devicemotion`'s accelerationIncludingGravity, because the tilt angles from
 * `deviceorientation` lock up when the phone is held upright, which is exactly how people hold
 * it. Platforms disagree on that reading's sign, so the orientation's front-back tilt (whose sign
 * every platform agrees on) settles which way is down. A shake is a sharp spike in
 * `acceleration` (gravity removed).
 */
/** A spike past this (m/s², gravity removed) is a shake. */
const SHAKE_AT = 9;

export interface PhoneMotionEvents {
	/** The first reading arrived: tilting works on this phone. */
	sensed?: () => void;
	/** A shake, 0.25 (a nudge) to 1 (a real shake). */
	shake?: (strength: number) => void;
}

export class PhoneMotion {
	/**
	 * Where "down" is on the screen (x right, y down), smoothed; its length is how upright the
	 * phone is (0 flat, 1 upright). Straight down until a reading arrives.
	 */
	target = { x: 0, y: 1 };
	/** Whether a reading has arrived (so tilting works, whatever the permission said). */
	sensed = false;
	/** +1 if this platform reports gravity as the spec says, -1 if inverted; 0 until known. */
	private sign = 0;
	private lastBeta: number | null = null;
	private lastShake = 0;

	constructor(private events: PhoneMotionEvents = {}) {}

	/** Starts listening; returns the way to stop. */
	listen(): () => void {
		const motion = (event: DeviceMotionEvent) => this.read(event);
		const orientation = (event: DeviceOrientationEvent) => {
			if (event.beta !== null) this.lastBeta = event.beta;
		};
		window.addEventListener('devicemotion', motion, { passive: true });
		window.addEventListener('deviceorientation', orientation, { passive: true });
		return () => {
			window.removeEventListener('devicemotion', motion);
			window.removeEventListener('deviceorientation', orientation);
		};
	}

	read(event: DeviceMotionEvent) {
		const reading = event.accelerationIncludingGravity;
		if (!reading || reading.x === null || reading.y === null) return;
		// Which way up: the front-back tilt's sine says whether the top of the phone points up.
		if (this.sign === 0 && this.lastBeta !== null) {
			const upright = Math.sin((this.lastBeta * Math.PI) / 180);
			if (Math.abs(upright) > 0.5 && Math.abs(reading.y) > 4)
				this.sign = Math.sign(reading.y) === Math.sign(upright) ? 1 : -1;
		}
		if (!this.sensed) {
			this.sensed = true;
			this.events.sensed?.();
		}
		const sign = this.sign || 1;
		// Spec: the reading is the opposite of gravity, in device axes (x right, y up the screen).
		let x = (-reading.x * sign) / 9.81;
		let y = (reading.y * sign) / 9.81;
		const angle = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
		if (angle)
			[x, y] = [
				x * Math.cos(angle) + y * Math.sin(angle),
				-x * Math.sin(angle) + y * Math.cos(angle)
			];
		const length = Math.hypot(x, y);
		if (length > 1) [x, y] = [x / length, y / length];
		// Readings come in faster than they matter: smooth them, and ignore the tremble of a
		// hand holding the phone still.
		const nx = this.target.x + (x - this.target.x) * 0.25;
		const ny = this.target.y + (y - this.target.y) * 0.25;
		if (Math.hypot(nx - this.target.x, ny - this.target.y) > 0.004) {
			// In place: readings come about 60 times a second.
			this.target.x = nx;
			this.target.y = ny;
		}

		const jolt = event.acceleration;
		if (jolt && jolt.x !== null && jolt.y !== null) {
			const size = Math.hypot(jolt.x, jolt.y, jolt.z ?? 0);
			const now = performance.now();
			if (size > SHAKE_AT && now - this.lastShake > 180) {
				this.lastShake = now;
				this.events.shake?.(Math.min(1, (size - SHAKE_AT) / 14 + 0.25));
			}
		}
	}
}

/**
 * iOS may want asking again on a new launch: someone who's said yes before is asked on their
 * first tap (no prompt shows while it's still allowed). Nobody else is ever prompted here.
 * Returns the way to stop waiting.
 */
export function askAgainIfAllowedBefore(hasMotion: () => boolean): () => void {
	let ask: (() => void) | undefined;
	const check = setTimeout(() => {
		if (hasMotion() || !motionNeedsAsking() || motionAnswer() !== 'granted') return;
		ask = () => void askForMotion();
		window.addEventListener('pointerdown', ask, { once: true });
	}, 1500);
	return () => {
		clearTimeout(check);
		if (ask) window.removeEventListener('pointerdown', ask);
	};
}

/**
 * Asks iOS for motion access, which it only grants from a tap. Elsewhere there's nothing to
 * ask. Remembers the answer on this phone, so the snow knows whether tilting can work.
 */
export async function askForMotion(): Promise<'granted' | 'denied' | 'unneeded'> {
	type Askable = { requestPermission?: () => Promise<'granted' | 'denied'> };
	const motion = (globalThis as { DeviceMotionEvent?: Askable }).DeviceMotionEvent;
	const orientation = (globalThis as { DeviceOrientationEvent?: Askable }).DeviceOrientationEvent;
	if (typeof motion?.requestPermission !== 'function') return 'unneeded';
	try {
		const answer = await motion.requestPermission();
		if (typeof orientation?.requestPermission === 'function')
			await orientation.requestPermission().catch(() => 'denied');
		rememberMotion(answer);
		return answer === 'granted' ? 'granted' : 'denied';
	} catch {
		rememberMotion('denied');
		return 'denied';
	}
}

const MOTION_KEY = 'hb-motion';

function rememberMotion(answer: string) {
	try {
		localStorage.setItem(MOTION_KEY, answer);
	} catch {
		// Private browsing: asked again next time.
	}
}

export function motionAnswer(): 'granted' | 'denied' | null {
	try {
		const answer = localStorage.getItem(MOTION_KEY);
		return answer === 'granted' || answer === 'denied' ? answer : null;
	} catch {
		return null;
	}
}

/** Whether this phone has to be asked (iOS) before motion works. */
export const motionNeedsAsking = () =>
	typeof (globalThis as { DeviceMotionEvent?: { requestPermission?: unknown } }).DeviceMotionEvent
		?.requestPermission === 'function';
