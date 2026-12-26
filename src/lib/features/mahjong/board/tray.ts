/**
 * The tray the game is played in: a mitred mahogany rail around wool felt, and the rack along the
 * front where found pairs stand. Also the light that goes with them: the glow under a chosen tile,
 * and the flash and dust when a pair meets.
 */

import * as THREE from 'three';
import { MAHOGANY, paintWool } from './grain.js';
import { rackX, TRAY } from './tray-size.js';

/** A rounded rectangle from z0 to z1 (drawn flat, then laid down, so z runs away from you). */
function rounded(
	shape: THREE.Shape | THREE.Path,
	x: number,
	z0: number,
	z1: number,
	radius: number
) {
	shape.moveTo(-x + radius, z0);
	shape.lineTo(x - radius, z0);
	shape.quadraticCurveTo(x, z0, x, z0 + radius);
	shape.lineTo(x, z1 - radius);
	shape.quadraticCurveTo(x, z1, x - radius, z1);
	shape.lineTo(-x + radius, z1);
	shape.quadraticCurveTo(-x, z1, -x, z1 - radius);
	shape.lineTo(-x, z0 + radius);
	shape.quadraticCurveTo(-x, z0, -x + radius, z0);
	return shape;
}

/**
 * Polished mahogany. The grain follows each side of the rail and meets in a mitre at the corners
 * (`rail`), or runs straight across (the rack). Light sinks into the fibres and comes back amber
 * under a clear coat: a cheap stand-in for real subsurface scattering, which is too heavy here.
 */
function mahoganyMaterial(rail: boolean) {
	const material = new THREE.MeshPhysicalMaterial({
		color: '#ffffff',
		roughness: 0.5,
		clearcoat: 1,
		clearcoatRoughness: 0.09,
		ior: 1.5,
		envMapIntensity: 1.1,
		// Always see-through capable, so fading for the treasure never recompiles it mid-move.
		transparent: true
	});
	material.customProgramCacheKey = () => `mahogany-${rail ? 'rail' : 'rack'}`;
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nvarying vec3 vWoodAt;\nvarying vec3 vWoodUp;'
			)
			.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nvWoodAt = position; vWoodUp = normal;'
			);
		const plank = rail
			? `vec2 at = vec2(vWoodAt.x, vWoodAt.z + ${(-TRAY.middle).toFixed(3)});
				vec2 toEdge = vec2(2.12, 4.0) - abs(at);
				bool upright = toEdge.x <= toEdge.y;
				float mitre = 1.0 - smoothstep(0.004, 0.014, abs(toEdge.x - toEdge.y));
				vec2 grainAt = upright
					? vec2(vWoodAt.z, vWoodAt.x + vWoodAt.y * sign(at.x))
					: vec2(vWoodAt.x, vWoodAt.z + vWoodAt.y * sign(at.y));
				float plankNo = upright ? (at.x > 0.0 ? 1.0 : 2.0) : (at.y > 0.0 ? 3.0 : 4.0);
				float foot = vWoodAt.y;`
			: `bool upright = false;
				float mitre = 0.0;
				vec2 grainAt = vec2(vWoodAt.x, vWoodAt.z + vWoodAt.y);
				float plankNo = 5.0;
				float foot = vWoodAt.y + 0.12;`;
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				varying vec3 vWoodAt; varying vec3 vWoodUp;
				float woodHeight, woodTilt; vec3 woodAlong;
				${MAHOGANY}`
			)
			.replace(
				'#include <map_fragment>',
				`${plank}
				woodAlong = upright ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
				vec3 wood;
				mahogany(grainAt, plankNo, wood, woodHeight, woodTilt);
				// Handled for years: the edges have worn paler, and it stays dark down by the felt.
				float worn = smoothstep(0.45, 0.8, vWoodUp.y) * (1.0 - smoothstep(0.9, 0.995, vWoodUp.y));
				wood = mix(wood, wood * 1.5 + vec3(0.03, 0.008, 0.002), worn * 0.5);
				wood *= mix(0.45, 1.0, smoothstep(0.0, 0.2, foot));
				diffuseColor.rgb = wood * (1.0 - mitre * 0.6) * 1.5;`
			)
			.replace(
				'#include <normal_fragment_maps>',
				`{
					vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
					vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
					float det = dot(sx, r1);
					vec3 slope = sign(det) * (dFdx(woodHeight) * r1 + dFdy(woodHeight) * r2);
					normal = normalize(abs(det) * normal - 0.0028 * slope);
				}`
			)
			.replace(
				'#include <lights_fragment_end>',
				`#include <lights_fragment_end>
				#if NUM_DIR_LIGHTS > 0
				{
					vec3 up = normalize((viewMatrix * vec4(vWoodUp, 0.0)).xyz);
					vec3 fibre = normalize((viewMatrix * vec4(woodAlong + vWoodUp * woodTilt, 0.0)).xyz);
					vec3 toLight = directionalLights[0].direction;
					vec3 halfway = normalize(toLight + normalize(vViewPosition));
					float along = dot(fibre, halfway);
					float shimmer = pow(max(1.0 - along * along, 0.0), 9.0);
					float facing = dot(up, toLight);
					float lit = clamp(dot(reflectedLight.directDiffuse, vec3(0.4)) / max(dot(diffuseColor.rgb, vec3(0.4)), 0.001), 0.0, 2.0);
					vec3 amber = pow(max(diffuseColor.rgb, 0.0), vec3(0.62)) * vec3(1.0, 0.40, 0.15);
					reflectedLight.directDiffuse += amber * shimmer * lit * 0.5;
					float wrap = clamp((facing + 0.55) / 1.55, 0.0, 1.0) - clamp(facing, 0.0, 1.0);
					reflectedLight.indirectDiffuse += amber * vec3(1.0, 0.5, 0.35) * wrap * 0.4;
				}
				#endif`
			);
	};
	return material;
}

const DUST = 70;

export function createTray(scene: THREE.Scene, random: () => number) {
	const group = new THREE.Group();
	const flat = (mesh: THREE.Mesh, x: number, y: number, z: number) => {
		mesh.rotation.x = -Math.PI / 2;
		mesh.position.set(x, y, z);
		return mesh;
	};

	// The felt. Light from the theme, colour from `dye`.
	const wool = document.createElement('canvas');
	wool.width = wool.height = 1024;
	paintWool(wool, random);
	const nap = new THREE.CanvasTexture(wool);
	nap.wrapS = nap.wrapT = THREE.RepeatWrapping;
	nap.colorSpace = THREE.SRGBColorSpace;
	nap.anisotropy = 8;
	nap.repeat.set(1.3, 2.633);
	const felt = new THREE.MeshPhysicalMaterial({
		map: nap,
		bumpMap: nap,
		bumpScale: 1.3,
		roughness: 1,
		sheen: 1,
		sheenRoughness: 0.7,
		transparent: true
	});
	const feltMesh = flat(
		new THREE.Mesh(new THREE.PlaneGeometry(3.96, 7.74), felt),
		0,
		0,
		TRAY.middle
	);
	feltMesh.receiveShadow = true;

	const rail = rounded(new THREE.Shape(), 2.08, -3.7, 4.22, 0.4) as THREE.Shape;
	rail.holes.push(rounded(new THREE.Path(), 1.9, -3.52, 4.04, 0.28));
	const railShape = new THREE.ExtrudeGeometry(rail, {
		depth: 0.18,
		bevelEnabled: true,
		bevelThickness: 0.1,
		bevelSize: 0.09,
		bevelSegments: 8,
		curveSegments: 14
	});
	railShape.rotateX(-Math.PI / 2);
	const railMesh = new THREE.Mesh(railShape, mahoganyMaterial(true));

	const bar = new THREE.ExtrudeGeometry(
		rounded(new THREE.Shape(), 1.68, -0.34, 0.34, 0.12) as THREE.Shape,
		{ depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }
	);
	bar.rotateX(-Math.PI / 2);
	const rack = new THREE.Mesh(bar, mahoganyMaterial(false));
	rack.position.z = TRAY.rack.z;
	for (const mesh of [railMesh, rack]) mesh.castShadow = mesh.receiveShadow = true;
	group.add(feltMesh, railMesh, rack);

	// Six wells, one for each pair.
	const well = new THREE.MeshStandardMaterial({
		color: '#1a0f09',
		roughness: 1,
		transparent: true
	});
	const wellShape = new THREE.PlaneGeometry(0.4, 0.5);
	for (let i = 0; i < 6; i++) {
		const mesh = flat(new THREE.Mesh(wellShape, well), rackX(i), 0.072, TRAY.rack.z);
		mesh.renderOrder = 1;
		group.add(mesh);
	}
	scene.add(group);

	// Light: one soft round picture, for the glow, the flash and the dust.
	const spot = document.createElement('canvas');
	spot.width = spot.height = 128;
	const pen = spot.getContext('2d')!;
	const fall = pen.createRadialGradient(64, 64, 8, 64, 64, 64);
	fall.addColorStop(0, 'rgba(255, 214, 140, 1)');
	fall.addColorStop(0.45, 'rgba(255, 186, 96, 0.55)');
	fall.addColorStop(1, 'rgba(255, 170, 80, 0)');
	pen.fillStyle = fall;
	pen.fillRect(0, 0, 128, 128);
	const light = new THREE.CanvasTexture(spot);
	light.colorSpace = THREE.SRGBColorSpace;
	const shine = () => {
		const material = new THREE.MeshBasicMaterial({
			map: light,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			opacity: 0
		});
		const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
		mesh.rotation.x = -Math.PI / 2;
		mesh.renderOrder = 2;
		mesh.visible = false;
		scene.add(mesh);
		return {
			at(x: number, y: number, z: number, width: number, depth: number, opacity: number) {
				mesh.position.set(x, y, z);
				mesh.scale.set(width, depth, 1);
				this.fade(opacity);
			},
			fade(opacity: number) {
				material.opacity = opacity;
				mesh.visible = opacity > 0.004;
			},
			get opacity() {
				return material.opacity;
			}
		};
	};
	const glow = shine();
	const flash = shine();
	const specks = new THREE.BufferGeometry();
	const places = new THREE.BufferAttribute(new Float32Array(DUST * 3), 3);
	specks.setAttribute('position', places);
	const dustMaterial = new THREE.PointsMaterial({
		map: light,
		size: 0.13,
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		opacity: 0
	});
	const dust = new THREE.Points(specks, dustMaterial);
	dust.frustumCulled = false;
	dust.renderOrder = 2;
	dust.visible = false;
	scene.add(dust);
	const ways = Array.from({ length: DUST }, () => [
		random() * Math.PI * 2,
		0.5 + random() * 1.5,
		random()
	]);

	const fading = [felt, railMesh.material, rack.material];
	return {
		/** The glow under a chosen tile. */
		glow,
		/** The theme's dye for the felt, and the light on its nap. */
		dye(colour: THREE.Color, sheen: THREE.Color) {
			felt.color.copy(colour);
			felt.sheenColor.copy(sheen);
		},
		/** A pair meeting at x, z: a flash that spreads and a little dust. p runs 0 to 1. */
		burst(x: number, z: number, p: number) {
			const e = 1 - Math.pow(1 - p, 3);
			flash.at(x, 0.9, z, 3.4 + e * 1.6, 3 + e * 1.6, 0.85 * (1 - p));
			ways.forEach(([angle, speed, up], i) =>
				places.setXYZ(
					i,
					x + Math.cos(angle) * (0.7 + speed * e),
					1.1 + up * e * 0.9 - p * p * 0.5,
					z + Math.sin(angle) * (0.8 + speed * e)
				)
			);
			places.needsUpdate = true;
			dustMaterial.opacity = 1 - p * p;
			dust.visible = p < 1;
		},
		/** Puts every light out (the table being cleared mid-move). */
		quiet() {
			glow.fade(0);
			flash.fade(0);
			dust.visible = false;
		},
		/** Fades the tray away as the table dims for the treasure (0 there, 1 gone). */
		fade(amount: number) {
			const opacity = Math.max(0, 1 - amount * 1.7);
			for (const material of fading) material.opacity = opacity;
			well.opacity = opacity * 0.6;
			group.visible = opacity > 0;
			railMesh.castShadow = rack.castShadow = opacity > 0.5;
		},
		dispose() {
			for (const texture of [nap, light]) texture.dispose();
			for (const material of [...fading, well, dustMaterial]) material.dispose();
		}
	};
}
