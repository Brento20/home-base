/**
 * Draws the Jade Cabinet's trays: one mahogany frame for each of the seven families, every one cut
 * from its own plank (so no grain repeats down the page), and the wool felt inside them. Both come
 * from the same maths as the game's tray (board/grain.ts), as still pictures, so the cabinet runs
 * no 3D. Writes static/mahjong/frames/<1 to 7>.webp and felt.webp.
 *
 * Run it after changing the timber or the felt; it needs no server:
 *   node tools/make-mahjong-frames.mjs
 * On a computer without Playwright's own browser, PLAYWRIGHT_CHANNEL=chrome uses Chrome.
 *
 * The page draws a frame as a border-image: the corners stay as drawn (SLICE, 26 px) and the sides
 * stretch along their grain, so one picture fits every phone and text size.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { MAHOGANY, paintWool } from '../src/lib/features/mahjong/board/grain.ts';

const out = fileURLToPath(new URL('../static/mahjong/frames/', import.meta.url));
mkdirSync(out, { recursive: true });

const FAMILIES = 7;
const SIZE = { width: 349, height: 159, density: 3 };

const fragment = `#version 300 es
precision highp float;
out vec4 pixel;
uniform vec2 size;
uniform float seed;
${MAHOGANY}
const float RAIL = 15.0;
float box(vec2 p, vec2 b, float r) {
	vec2 q = abs(p) - b + r;
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float outer(vec2 p) { return -box(p, size * 0.5, 20.0); }
float inner(vec2 p) { return box(p, size * 0.5 - RAIL, 9.0); }
// How high the rail stands: rounded over at both edges.
float profile(vec2 p) {
	float a = 1.0 - clamp(outer(p) / 5.0, 0.0, 1.0), b = 1.0 - clamp(inner(p) / 4.0, 0.0, 1.0);
	return 5.0 * sqrt(1.0 - a * a) * sqrt(1.0 - b * b);
}
void main() {
	vec2 p = vec2(gl_FragCoord.x, size.y * ${SIZE.density}.0 - gl_FragCoord.y) / ${SIZE.density}.0 - size * 0.5;
	float cover = clamp(outer(p) * 3.0 + 0.5, 0.0, 1.0) * clamp(inner(p) * 3.0 + 0.5, 0.0, 1.0);
	vec2 d = size * 0.5 - abs(p);
	bool upright = d.x <= d.y;
	float mitre = 1.0 - smoothstep(0.15, 0.65, abs(d.x - d.y));
	float plank = seed * 7.0 + (upright ? (p.x > 0.0 ? 1.0 : 2.0) : (p.y > 0.0 ? 3.0 : 4.0));
	vec2 at = (upright ? p.yx : p) / 62.0;
	vec3 wood, other;
	float height, tilt, hx, hy, unused;
	mahogany(at, plank, wood, height, tilt);
	vec2 ex = (upright ? vec2(0.0, 0.35) : vec2(0.35, 0.0)) / 62.0;
	mahogany(at + ex, plank, other, hx, unused);
	mahogany(at + ex.yx, plank, other, hy, unused);
	const float e = 0.4;
	vec2 slope = vec2(
		profile(p + vec2(e, 0.0)) - profile(p - vec2(e, 0.0)),
		profile(p + vec2(0.0, e)) - profile(p - vec2(0.0, e))
	) / (2.0 * e);
	vec3 shape = normalize(vec3(-slope, 1.0));
	vec3 normal = normalize(shape - vec3(hx - height, hy - height, 0.0) * 0.16);
	vec3 light = normalize(vec3(-0.45, -0.75, 0.75)), eye = vec3(0.0, 0.0, 1.0);
	vec3 fibre = normalize((upright ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)) + shape * tilt);
	float facing = max(dot(normal, light), 0.0), along = dot(fibre, normalize(light + eye));
	float shimmer = pow(max(1.0 - along * along, 0.0), 9.0);
	vec3 amber = pow(wood * 1.5, vec3(0.62)) * vec3(1.0, 0.40, 0.15);
	float worn = 1.0 - smoothstep(0.75, 0.97, shape.z);
	float wrap = clamp((dot(shape, light) + 0.55) / 1.55, 0.0, 1.0) - max(dot(shape, light), 0.0);
	vec3 c = wood * 1.5 * (1.0 + worn * 0.35) * (0.3 + 1.7 * facing)
		+ amber * shimmer * facing * 0.55 + amber * vec3(1.0, 0.5, 0.35) * wrap * 0.5;
	vec3 mirrored = reflect(-eye, normalize(mix(shape, normal, 0.35)));
	// Satin, not glass: a wide soft light, as on the game's tray.
	float window = smoothstep(0.55, 1.0, dot(mirrored, normalize(vec3(-0.3, -0.85, 0.55))));
	c += vec3(1.0, 0.93, 0.82) * window * (0.07 + 0.12 * pow(1.0 - shape.z, 3.0));
	c *= (1.0 - mitre * 0.5) * mix(0.55, 1.0, smoothstep(0.0, 2.2, inner(p)));
	c *= vec3(0.74, 0.72, 0.66);
	c = c / (1.0 + c * 0.25);
	c = max(mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.98), 0.0);
	pixel = vec4(pow(c, vec3(1.0 / 2.2)), cover);
}`;

const browser = await chromium.launch({
	channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
	args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const page = await browser.newPage();
const pictures = await page.evaluate(
	([fragment, size, count, wool]) => {
		const canvas = document.createElement('canvas');
		canvas.width = size.width * size.density;
		canvas.height = size.height * size.density;
		const gl = canvas.getContext('webgl2', {
			preserveDrawingBuffer: true,
			premultipliedAlpha: false
		});
		const program = gl.createProgram();
		for (const [type, source] of [
			[
				gl.VERTEX_SHADER,
				`#version 300 es
				void main() {
					gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
				}`
			],
			[gl.FRAGMENT_SHADER, fragment]
		]) {
			const shader = gl.createShader(type);
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
				throw new Error(gl.getShaderInfoLog(shader));
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		gl.useProgram(program);
		gl.viewport(0, 0, canvas.width, canvas.height);
		gl.uniform2f(gl.getUniformLocation(program, 'size'), size.width, size.height);
		const drawn = {};
		for (let i = 1; i <= count; i++) {
			gl.uniform1f(gl.getUniformLocation(program, 'seed'), i);
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			drawn[i] = canvas.toDataURL('image/webp', 0.86);
		}
		// The same felt every time it's drawn.
		let s = 4242;
		const random = () => {
			s = (s + 0x6d2b79f5) >>> 0;
			let t = Math.imul(s ^ (s >>> 15), s | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
		const felt = document.createElement('canvas');
		felt.width = felt.height = 640;
		new Function('canvas', 'random', `(${wool})(canvas, random)`)(felt, random);
		drawn.felt = felt.toDataURL('image/webp', 0.6);
		return drawn;
	},
	[fragment, SIZE, FAMILIES, paintWool.toString()]
);
await browser.close();
for (const [name, url] of Object.entries(pictures)) {
	const data = Buffer.from(url.split(',')[1], 'base64');
	writeFileSync(`${out}${name}.webp`, data);
	console.log(`${name}.webp (${Math.round(data.length / 1024)} KB)`);
}
