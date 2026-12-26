/**
 * What the tray is made of, drawn from maths rather than pictures: mahogany (GLSL, worked out for
 * every point of the timber, so the grain never repeats) and wool felt (thousands of short crossed
 * fibres on a canvas). The game's tray uses both live; tools/make-mahjong-frames.mjs draws the
 * Jade Cabinet's still pictures from the same two, so the game and the cabinet are one chest.
 *
 * No imports, so the tool can read it as it is.
 */

/**
 * `mahogany(p, seed, colour, height, tilt)`: p.x runs along the grain, one unit is a tile's width,
 * and each seed is a different plank. `tilt` is which way the fibres lean, for the light that
 * comes back out of them.
 */
export const MAHOGANY = /* glsl */ `
float woodHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float woodNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(woodHash(i), woodHash(i + vec2(1.0, 0.0)), f.x),
		mix(woodHash(i + vec2(0.0, 1.0)), woodHash(i + vec2(1.0, 1.0)), f.x),
		f.y
	);
}
float woodCloud(vec2 p) {
	return woodNoise(p) * 0.55 + woodNoise(p * 2.03 + 9.1) * 0.3 + woodNoise(p * 4.1 + 3.7) * 0.15;
}
void mahogany(vec2 p, float seed, out vec3 colour, out float height, out float tilt) {
	p += vec2(seed * 17.31, seed * 9.17);
	float v = p.y + (woodCloud(p * vec2(0.4, 0.8)) - 0.5) * 0.6;
	// Growth rings, soft on one side and crisp on the other.
	float s = fract(v * 4.5 + woodCloud(p * vec2(0.45, 2.2) + 7.0) * 3.0);
	float ring = smoothstep(0.0, 0.7, s) * (1.0 - smoothstep(0.84, 1.0, s));
	float fibre = woodNoise(vec2(p.x * 2.0, v * 42.0)) * 0.6 + woodNoise(vec2(p.x * 4.5, v * 85.0)) * 0.4;
	// Open pores: short dark flecks along the grain, no two rows in step.
	vec2 q = vec2(p.x * 3.4, v * 52.0);
	q.x += woodHash(vec2(floor(q.y), 3.7)) * 41.0;
	vec2 c = floor(q), f = fract(q);
	float len = 0.12 + 0.36 * woodHash(c + 11.3);
	float pore = step(0.5, woodHash(c + 0.5)) * (0.4 + 0.6 * woodHash(c + 5.1))
		* (1.0 - smoothstep(0.1, 0.5, abs(f.y - 0.5))) * (1.0 - smoothstep(len * 0.4, len, abs(f.x - 0.5)));
	// The ribbon and curl that make polished mahogany shift as the light moves.
	float ribbon = woodNoise(vec2(p.x * 0.5, v * 3.4) + 31.0);
	float curl = woodCloud(vec2(p.x * 2.1 + v * 1.3, v * 0.7) + 53.0);
	tilt = (ribbon - 0.5) * 0.9 + (curl - 0.5) * 1.9;
	vec3 deep = vec3(0.050, 0.008, 0.005), mid = vec3(0.135, 0.024, 0.011), gold = vec3(0.260, 0.062, 0.022);
	float tone = clamp(0.52 + (ribbon - 0.5) * 0.55 + (fibre - 0.5) * 0.42 - ring * 0.26
		+ (woodCloud(p * 0.6 + 80.0) - 0.5) * 0.6, 0.0, 1.0);
	colour = tone < 0.5 ? mix(deep, mid, tone * 2.0) : mix(mid, gold, tone * 2.0 - 1.0);
	colour *= 1.0 - pore * 0.42;
	height = fibre * 0.35 - pore - ring * 0.25;
}
`;

/** Wool felt in greys (the theme or the page dyes it), seamless at its edges. */
export function paintWool(canvas: HTMLCanvasElement, random: () => number) {
	const size = canvas.width;
	const pen = canvas.getContext('2d')!;
	pen.fillStyle = 'rgb(196 196 196)';
	pen.fillRect(0, 0, size, size);
	pen.lineCap = 'round';
	const fibres = Math.round((26000 * size * size) / (1024 * 1024));
	for (let i = 0; i < fibres; i++) {
		const x = random() * size;
		const y = random() * size;
		const angle = random() * Math.PI * 2;
		const long = 7 + random() * 20;
		const bend = (random() - 0.5) * 14;
		const shade = random() < 0.5 ? 120 + random() * 50 : 215 + random() * 40;
		pen.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, ${0.16 + random() * 0.26})`;
		pen.lineWidth = 0.8 + random() * 1.3;
		const ex = Math.cos(angle) * long;
		const ey = Math.sin(angle) * long;
		// A fibre over an edge is drawn again coming in from the other side.
		for (const ox of [0, size, -size])
			for (const oy of [0, size, -size]) {
				const px = x + ox;
				const py = y + oy;
				if (px < -30 || px > size + 30 || py < -30 || py > size + 30) continue;
				pen.beginPath();
				pen.moveTo(px, py);
				pen.quadraticCurveTo(
					px + ex / 2 - Math.sin(angle) * bend,
					py + ey / 2 + Math.cos(angle) * bend,
					px + ex,
					py + ey
				);
				pen.stroke();
			}
	}
}
