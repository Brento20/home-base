/**
 * The outline of a postage stamp, as an SVG path: a whole number of holes along every side, so the
 * corners are always paper, and the tip of each tooth eased a little, as torn paper is. Drawn 92 by
 * 112, with as many holes as a real Australia Post stamp has for its size.
 */
export const STAMP_WIDTH = 92;
export const STAMP_HEIGHT = 112;

const ACROSS = 17;
const DOWN = 21;
/** A hole's radius, how far its lip is rounded, and how deep it's cut (0 is a half circle). */
const HOLE = 1.68;
const LIP = 0.42;
const SHALLOW = 0.36;

type Point = [x: number, y: number];

export function stampEdge(): string {
	const wide = HOLE * Math.cos(SHALLOW);
	const deep = HOLE * Math.sin(SHALLOW);
	const [w, h] = [STAMP_WIDTH, STAMP_HEIGHT];

	/** One side: `at` turns (along, in from the edge) into a point on the stamp. */
	const side = (gaps: number, length: number, at: (along: number, inward: number) => Point) => {
		const p = (along: number, inward: number) =>
			at(along, inward)
				.map((n) => +n.toFixed(2))
				.join(' ');
		let path = '';
		for (let i = 1; i < gaps; i++) {
			const m = (i * length) / gaps;
			path += `L${p(m - HOLE - LIP, 0)}Q${p(m - HOLE, 0)} ${p(m - wide, deep)}`;
			path += `A${HOLE} ${HOLE} 0 0 0 ${p(m + wide, deep)}Q${p(m + HOLE, 0)} ${p(m + HOLE + LIP, 0)}`;
		}
		return `${path}L${p(length, 0)}`;
	};
	return `M0 0${side(ACROSS, w, (a, i) => [a, i])}${side(DOWN, h, (a, i) => [w - i, a])}${side(
		ACROSS,
		w,
		(a, i) => [w - a, h - i]
	)}${side(DOWN, h, (a, i) => [i, h - a])}Z`;
}
