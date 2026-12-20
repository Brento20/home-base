/**
 * The material editor, in development builds only (long-press the title): the same controls as
 * the prototype's, on the live table. Settings worth keeping go into look.ts by hand. Production
 * builds never load this (the page imports it behind import.meta.env.DEV), nor lil-gui.
 */

import GUI from 'lil-gui';
import { LOOK, type Look } from './look.js';
import type { Table } from './table.js';

export function openEditor(table: Table) {
	const P: Look = table.look;
	const gui = new GUI({ title: 'Material editor (dev)' });
	gui.domElement.classList.add('mahjong-editor');
	const on = () => table.applyLook();
	const J = gui.addFolder('Jade');
	J.add(P.jade, 'roughness', 0.05, 0.6, 0.01).onChange(on);
	J.add(P.jade, 'clearcoat', 0, 1, 0.01).name('glassy coat').onChange(on);
	J.add(P.jade, 'clearcoatRoughness', 0, 0.5, 0.01).name('coat roughness').onChange(on);
	J.add(P.jade, 'ior', 1, 2.33, 0.01).name('IOR').onChange(on);
	J.add(P.jade, 'env', 0, 3, 0.05).name('reflections').onChange(on);
	J.add(P.jade, 'sss', 0, 2, 0.01).name('subsurface glow').onChange(on);
	J.addColor(P.jade, 'sssColor').name('subsurface colour').onChange(on);
	J.add(P.jade, 'wrap', 0, 1, 0.01).name('wrap into shadow').onChange(on);
	J.add(P.jade, 'distortion', 0, 1, 0.01).name('back-light spread').onChange(on);
	J.add(P.jade, 'power', 1, 12, 0.1).name('back-light focus').onChange(on);
	J.add(P.jade, 'edgeLight', 0, 1, 0.01).name('thin-edge lightness').onChange(on);
	J.add(P.jade, 'depthDarken', 0, 1, 0.01).name('depth in thick areas').onChange(on);
	J.add(P.jade, 'parallax', 0, 0.12, 0.001).name('inner depth').onChange(on);
	J.add(P.jade, 'deepMix', 0, 1, 0.01).name('inner layer mix').onChange(on);
	J.add(P.jade, 'mineralClouding', 0, 1, 0.01).name('mineral clouding').onChange(on);
	J.add(P.jade, 'milkyInclusions', 0, 1, 0.01).name('milky inclusions').onChange(on);
	J.add(P.jade, 'densityVariation', 0, 1, 0.01).name('density variation').onChange(on);
	J.add(P.jade, 'internalVeining', 0, 1, 0.01).name('internal veining').onChange(on);
	J.add(P.jade, 'microRoughness', 0, 0.3, 0.005).name('micro-roughness').onChange(on);
	J.add(P.jade, 'inclusionDepth', 0, 1.5, 0.01).name('inclusion depth').onChange(on);
	J.add(P.jade, 'tileVariation', 0, 0.6, 0.01).name('tile-to-tile variation').onChange(on);
	const B = gui.addFolder('Bone');
	B.add(P.bone, 'roughness', 0.1, 0.8, 0.01).onChange(on);
	B.add(P.bone, 'clearcoat', 0, 1, 0.01).name('glassy coat').onChange(on);
	B.add(P.bone, 'clearcoatRoughness', 0, 0.6, 0.01).name('coat roughness').onChange(on);
	B.add(P.bone, 'ior', 1, 2, 0.01).name('IOR').onChange(on);
	B.add(P.bone, 'env', 0, 3, 0.05).name('reflections').onChange(on);
	B.add(P.bone, 'grain', 0, 1.5, 0.01).name('grain and pores').onChange(on);
	B.add(P.bone, 'sss', 0, 1.5, 0.01).name('shallow scattering').onChange(on);
	B.addColor(P.bone, 'sssColor').name('scatter colour').onChange(on);
	B.add(P.bone, 'warmShadow', 0, 0.4, 0.005).name('warmth in shade').onChange(on);
	B.add(P.bone, 'edgeGlow', 0, 1.5, 0.01).name('edge translucency').onChange(on);
	B.add(P.bone, 'ageing', 0, 2, 0.01).name('ageing toward base').onChange(on);
	B.add(P.bone, 'greenBounce', 0, 0.6, 0.005).name('green bounce').onChange(on);
	gui.addFolder('Carving').add(P.carve, 'depth', 0, 2.5, 0.01).name('engraving depth').onChange(on);
	const Lf = gui.addFolder('Lighting (× the theme)');
	Lf.add(P.light, 'exposure', 0.4, 1.8, 0.01).onChange(on);
	Lf.add(P.light, 'key', 0, 2.5, 0.01).name('key light').onChange(on);
	Lf.add(P.light, 'keyAngle', -180, 180, 1).name('key direction °').onChange(on);
	Lf.add(P.light, 'keyHeight', 2, 16, 0.1).name('key height').onChange(on);
	Lf.add(P.light, 'fill', 0, 3, 0.01).name('fill light').onChange(on);
	Lf.addColor(P.light, 'fillColor').name('fill colour').onChange(on);
	Lf.add(P.light, 'pool', 0, 2.5, 0.01).name('pool of light').onChange(on);
	Lf.add(P.light, 'ambient', 0, 3, 0.01).onChange(on);
	Lf.add(P.light, 'rim', 0, 3, 0.01).name('rim light').onChange(on);
	Lf.add(P.light, 'environment', 0, 2.5, 0.01).onChange(on);
	const S = gui.addFolder('Shadows');
	S.add(P.shadow, 'strength', 0, 1.5, 0.01).name('shadow strength').onChange(on);
	S.add(P.shadow, 'contact', 0, 1.5, 0.01).name('contact shadows').onChange(on);
	S.add(P.shadow, 'ao', 0, 1, 0.01).name('occlusion').onChange(on);
	S.add(P.shadow, 'aoRadius', 0.05, 0.8, 0.01).name('occlusion reach').onChange(on);
	const Pf = gui.addFolder('Performance');
	Pf.add(P.perf, 'pixelRatio', 1, 3, 0.25).name('max pixel ratio').onChange(on);
	Pf.add(P.perf, 'shadows').name('real-time shadows').onChange(on);
	const result = { benchmark: 'not run yet' };
	Pf.add(result, 'benchmark').disable();
	Pf.add(
		{
			run: async () => {
				result.benchmark = 'running…';
				gui.controllersRecursive().forEach((c) => c.updateDisplay());
				const r = await table.bench(6000);
				result.benchmark = `${r.fps} fps · ${r.avgMs} ms · p95 ${r.p95Ms} ms`;
				gui.controllersRecursive().forEach((c) => c.updateDisplay());
			}
		},
		'run'
	).name('Run 6-second benchmark');
	gui
		.add({ copy: () => void navigator.clipboard?.writeText(JSON.stringify(P, null, 2)) }, 'copy')
		.name('Copy settings as JSON');
	gui
		.add(
			{
				reset: () => {
					const d = structuredClone(LOOK);
					for (const k of Object.keys(d) as (keyof Look)[]) Object.assign(P[k], d[k]);
					gui.controllersRecursive().forEach((c) => c.updateDisplay());
					table.applyLook();
				}
			},
			'reset'
		)
		.name('Restore the shipped look');
	[J, B, Lf, S].forEach((f) => f.close());
	return () => gui.destroy();
}
