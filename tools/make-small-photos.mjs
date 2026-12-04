// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- a Node tool, and the app's type settings have no Node types; its test checks it instead
// @ts-nocheck
// One-off: makes the small copy (src/lib/photo-sizes.ts) for every photo saved before small
// copies existed: avatars, recipe photos, note photos and postcard photos. Safe to run again: it
// only makes the ones still missing. Until a photo has one, the app shows it at full size.
//
//   SUPABASE_SECRET_KEY=… node tools/make-small-photos.mjs           (looks, changes nothing)
//   SUPABASE_SECRET_KEY=… node tools/make-small-photos.mjs --write   (makes them)
//
// The secret key (Supabase › Project Settings › API keys: a secret key, or the legacy
// service_role key) reads every home's photos, so keep it out of .env and out of the repo. The
// project's address comes from SUPABASE_URL in .env (or the environment). Images are resized
// with sharp, which the project already has (it comes with wrangler).
import { pathToFileURL } from 'node:url';

/** Keep in step with src/lib/photo-sizes.ts (a test checks they match). */
export const SMALL_SIDE = 192;
export const SMALL_QUALITY = 80;
export const smallPathOf = (/** @type {string} */ path) =>
	`${path.replace(/\.[^./]+$/, '')}.small.jpg`;
export const isSmallPath = (/** @type {string} */ path) => path.endsWith('.small.jpg');

/** The buckets whose photos show small somewhere. Feed photos and receipts never do. */
export const BUCKETS = ['avatars', 'recipe-photos', 'note-photos', 'postcard-photos'];

/** @param {string[]} paths */
export function missingSmall(paths) {
	const present = new Set(paths);
	return paths.filter((path) => !isSmallPath(path) && !present.has(smallPathOf(path)));
}

/**
 * Every file in a bucket, as paths. Photos sit one folder deep (a person or a home), but this
 * walks any depth.
 * @param {any} bucket
 * @param {string} [prefix]
 * @returns {Promise<string[]>}
 */
async function listAll(bucket, prefix = '') {
	const paths = [];
	for (let offset = 0; ; offset += 1000) {
		const { data, error } = await bucket.list(prefix, { limit: 1000, offset });
		if (error) throw new Error(`Couldn’t list ${prefix || 'the bucket'}: ${error.message}`);
		for (const entry of data ?? []) {
			const path = prefix ? `${prefix}/${entry.name}` : entry.name;
			// Folders come back without an id.
			if (entry.id === null) paths.push(...(await listAll(bucket, path)));
			else if (entry.name !== '.emptyFolderPlaceholder') paths.push(path);
		}
		if (!data || data.length < 1000) return paths;
	}
}

async function main() {
	const write = process.argv.includes('--write');
	try {
		process.loadEnvFile?.('.env');
	} catch {
		// No .env: the environment has to say.
	}
	const url = process.env.SUPABASE_URL;
	const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
	if (!url || !key) {
		console.error(
			'Needs SUPABASE_URL (in .env) and SUPABASE_SECRET_KEY (a secret or service_role key):\n' +
				'  SUPABASE_SECRET_KEY=… node tools/make-small-photos.mjs'
		);
		process.exit(1);
	}

	const { createClient } = await import('@supabase/supabase-js');
	/** @type {any} */
	let sharp;
	try {
		sharp = (await import('sharp')).default;
	} catch {
		console.error('sharp isn’t installed: run `npm install --no-save sharp`, then try again.');
		process.exit(1);
	}
	const supabase = createClient(url, key, { auth: { persistSession: false } });

	let made = 0;
	let failed = 0;
	let savedBytes = 0;
	for (const name of BUCKETS) {
		const bucket = supabase.storage.from(name);
		const todo = missingSmall(await listAll(bucket));
		console.log(
			`${name}: ${todo.length} ${todo.length === 1 ? 'photo needs' : 'photos need'} a small copy`
		);
		if (!write) continue;
		for (const path of todo) {
			try {
				const { data: file, error } = await bucket.download(path);
				if (error || !file) throw new Error(error?.message ?? 'not found');
				const original = Buffer.from(await file.arrayBuffer());
				const small = await sharp(original)
					.rotate()
					.resize({
						width: SMALL_SIDE,
						height: SMALL_SIDE,
						fit: 'outside',
						withoutEnlargement: true
					})
					.jpeg({ quality: SMALL_QUALITY, mozjpeg: true })
					.toBuffer();
				const { error: uploadError } = await bucket.upload(smallPathOf(path), small, {
					contentType: 'image/jpeg',
					upsert: false
				});
				if (uploadError) throw new Error(uploadError.message);
				made += 1;
				savedBytes += original.length - small.length;
			} catch (problem) {
				failed += 1;
				console.warn(`  ${path}: ${problem instanceof Error ? problem.message : problem}`);
			}
		}
	}

	if (!write) {
		console.log('\nNothing changed. Run again with --write to make them.');
		return;
	}
	console.log(
		`\nMade ${made} small cop${made === 1 ? 'y' : 'ies'}` +
			(failed ? `, ${failed} couldn’t be made (above)` : '') +
			`. Each view of those now loads about ${Math.round(savedBytes / 1024 / Math.max(made, 1))} KB less.`
	);
	if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	await main().catch((problem) => {
		console.error(problem instanceof Error ? problem.message : problem);
		process.exit(1);
	});
}
