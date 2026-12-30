/**
 * Swiping between the stamp book's pages (StampAlbum). The page is under your finger the whole way,
 * and a flick is enough. Turning is a CSS transition, so letting go, or tapping an arrow halfway,
 * carries on from wherever the page has got to. With reduced motion there's no dragging: the arrows
 * fade from one page to the next.
 */
import { prefersReducedMotion } from 'svelte/motion';

/** How far a page goes when it's turned: past its own width, tilting a little. */
const AWAY = 1.08;
const TILT = -5;
/** Far enough (points) or fast enough (points a millisecond) to be a turn. */
const FAR = 0.33;
const FLICK = 0.35;

interface Turning {
	/** Which page is showing, from 0. */
	at: () => number;
	go: (page: number) => void;
}

export function pageTurn(book: HTMLElement, { at, go }: Turning) {
	let drag: {
		id: number;
		x: number;
		y: number;
		lastX: number;
		lastT: number;
		speed: number;
	} | null = null;
	/** Once it's clearly sideways: which way (1 is on, -1 is back), and the page that moves. */
	let turn: { way: 1 | -1; page: HTMLElement; atEnd: boolean; far: number } | null = null;

	const pages = () => [...book.querySelectorAll<HTMLElement>('.leaf')];

	function down(event: PointerEvent) {
		if (drag || !event.isPrimary || prefersReducedMotion.current) return;
		if ((event.target as Element).closest('button')) return;
		const { pointerId: id, clientX: x, clientY: y, timeStamp } = event;
		drag = { id, x, y, lastX: x, lastT: timeStamp, speed: 0 };
	}

	function move(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.id) return;
		const across = event.clientX - drag.x;
		if (!turn) {
			if (Math.abs(event.clientY - drag.y) > 10 && Math.abs(across) < 10) drag = null;
			if (!drag || Math.abs(across) < 8) return;
			const all = pages();
			const way = across < 0 ? 1 : -1;
			const atEnd = !all[at() + way];
			turn = { way, page: way > 0 || atEnd ? all[at()] : all[at() - 1], atEnd, far: 0 };
			book.setPointerCapture(drag.id);
			book.classList.add('dragging');
			turn.page.style.visibility = 'visible';
			if (way > 0 && !atEnd) all[at() + 1].style.visibility = 'visible';
		}
		drag.speed = (event.clientX - drag.lastX) / Math.max(1, event.timeStamp - drag.lastT);
		drag.lastX = event.clientX;
		drag.lastT = event.timeStamp;
		turn.far = Math.max(0, -across * turn.way);
		if (turn.atEnd) {
			// Nothing that way: it gives a little, and no more.
			turn.page.style.transform = `translateX(${-turn.way * Math.sqrt(turn.far) * 1.6}px)`;
			return;
		}
		const part = Math.min(1, turn.far / (book.clientWidth * AWAY));
		const gone = turn.way > 0 ? part : 1 - part;
		turn.page.style.transform = `translateX(${-100 * AWAY * gone}%) rotate(${TILT * gone}deg)`;
	}

	function up(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.id) return;
		const { speed } = drag;
		const done = turn;
		drag = null;
		turn = null;
		if (!done) return;
		book.classList.remove('dragging');
		// Settles the page where the finger left it, so the transition starts from there.
		done.page.getBoundingClientRect();
		for (const page of pages()) {
			page.style.visibility = '';
			page.style.transform = '';
		}
		const turned = done.far > book.clientWidth * FAR || speed * -done.way > FLICK;
		if (event.type === 'pointerup' && !done.atEnd && turned) go(at() + done.way);
	}

	book.addEventListener('pointerdown', down);
	book.addEventListener('pointermove', move);
	book.addEventListener('pointerup', up);
	book.addEventListener('pointercancel', up);
	return {
		destroy() {
			book.removeEventListener('pointerdown', down);
			book.removeEventListener('pointermove', move);
			book.removeEventListener('pointerup', up);
			book.removeEventListener('pointercancel', up);
		}
	};
}
