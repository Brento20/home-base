import { play } from '../go.js';
import { flat } from '../scenery.js';
import { at, blob, box, g, poly } from '../scissors.js';
import { mix } from '../state.js';
import type { Place } from '../types.js';
import { harbour } from './harbour.js';

/** One night a year: the harbour, with fireworks. */
export const eve: Place = {
	...harbour,
	night: true,
	props: ['flute', 'hat', 'bottle'],
	dusk: {
		sky: ['#0e1236', '#1a1f52', '#2c2c6a', '#4a3a7c'],
		moon: '#f3efdc',
		sea: ['#3a3f78', '#2c3468', '#222a58', '#1a2148']
	},
	start(s) {
		s.bangIn = 0.6;
	},
	step(s, dt) {
		s.bangIn = (s.bangIn ?? 0) - dt;
		if (s.bangIn < 0) {
			s.bangIn = 0.9 + s.rnd() * 1.5;
			s.b.leanV += (s.rnd() < 0.5 ? -1 : 1) * (0.9 + s.rnd() * 0.8);
			play('boom');
		}
	},
	live(t) {
		harbour.live?.(t);
		flat(() => {
			for (let i = 0; i < 6; i++) {
				const T = 2.4,
					u = (t / T + i * 0.37) % 1,
					n = Math.floor(t / T + i * 0.37),
					x = 40 + ((n * 97 + i * 131) % 320),
					y = 8 + ((n * 53 + i * 71) % 44),
					c = ['#ffc93c', '#ff6f8f', '#6fd0dc', '#fffdf6', '#b08ad0', '#ff8a3c'][(n + i) % 6];
				if (u < 0.2) {
					const v = u / 0.2;
					at(x, mix(74, y, v), () => box(-0.8, 0, 1.6, 9, 0.3, '#ffe9b8'));
					continue;
				}
				const q = (u - 0.2) / 0.8,
					r = 34 * (1 - (1 - q) ** 3);
				g.globalAlpha = 1 - q ** 2;
				for (let j = 0; j < 14; j++) {
					const a = j * 0.4488 + i;
					at(
						x + Math.cos(a) * r,
						y + Math.sin(a) * r + q * q * 12,
						() =>
							poly(
								[
									[-7, 0],
									[1, -1.7],
									[5, 0],
									[1, 1.7]
								],
								c
							),
						a
					);
					if (j % 2)
						blob(
							x + Math.cos(a) * r * 0.55,
							y + Math.sin(a) * r * 0.55 + q * q * 9,
							1.8,
							1.8,
							'#fffdf6'
						);
				}
				g.globalAlpha = 1;
			}
		});
	}
};
