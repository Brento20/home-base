import { error } from '@sveltejs/kit';
import { getHouseholdId } from '#lib/features/household/household.server.js';
import { photoExtension, photoProblem, toBase64 } from '#lib/features/feed/photo-rules.js';
import { dbError } from '#lib/server/db.js';
import { downloadPhoto, uploadSmall, withSmall } from '#lib/server/photo-files.js';
import { samplePlanPhotos } from '#lib/server/sample-data.js';

/**
 * A plan's photo: one per plan, in the private plan-photos bucket as <household id>/<file>.jpg,
 * served by routes/(app)/plans/[id]/photo with the viewer's own session. Whoever can see the
 * plan can see its photo (invited homes too), and whoever put it there. A surprise's photo is
 * kept with its real details (plan_surprises) until the reveal, so only its planner sees it.
 */

const BUCKET = 'plan-photos';

/** Where the plan's photo is kept: on the plan, or with a surprise's details. */
async function currentPath(locals: App.Locals, planId: string) {
	const { supabase } = locals;
	if (!supabase) return { path: null, secret: false };
	const [{ data: plan }, { data: secret }] = await Promise.all([
		supabase
			.from('plans')
			.select('photo_path, surprise_by, revealed_at')
			.eq('id', planId)
			.maybeSingle(),
		supabase.from('plan_surprises').select('photo_path').eq('plan_id', planId).maybeSingle()
	]);
	if (secret) return { path: (secret.photo_path as string | null) ?? null, secret: true };
	return { path: (plan?.photo_path as string | null) ?? null, secret: false };
}

/** The photo file, for the photo route; `small` for its small copy. */
export async function readPlanPhoto(locals: App.Locals, planId: string, small = false) {
	const { supabase } = locals;
	if (!supabase) return null;
	const { path } = await currentPath(locals, planId);
	if (!path) return null;
	return downloadPhoto(supabase.storage.from(BUCKET), path, small);
}

/** Puts a photo on a plan, replacing any it had. */
export async function savePlanPhoto(locals: App.Locals, planId: string, photo: File) {
	const problem = photoProblem(photo);
	if (problem) error(400, problem);

	const { supabase } = locals;
	if (!supabase) {
		const bytes = new Uint8Array(await photo.arrayBuffer());
		samplePlanPhotos.set(planId, `data:${photo.type};base64,${toBase64(bytes)}`);
		return;
	}

	const householdId = await getHouseholdId(locals);
	const before = await currentPath(locals, planId);
	const path = `${householdId}/${crypto.randomUUID()}.${photoExtension(photo.type)}`;
	const { error: uploadError } = await supabase.storage
		.from(BUCKET)
		.upload(path, photo, { contentType: photo.type, upsert: false });
	if (uploadError) {
		console.error('[plan photos] upload', uploadError);
		error(500, 'That photo didn’t upload. Try again.');
	}
	await uploadSmall(supabase.storage.from(BUCKET), path, photo);

	const { error: saveError } = before.secret
		? await supabase.from('plan_surprises').update({ photo_path: path }).eq('plan_id', planId)
		: await supabase.from('plans').update({ photo_path: path }).eq('id', planId);
	if (saveError) {
		await supabase.storage.from(BUCKET).remove(withSmall([path]));
		dbError(saveError);
	}
	// The old file only once the new one is in place.
	if (before.path) await supabase.storage.from(BUCKET).remove(withSmall([before.path]));
}

/** Takes a plan's photo off, file and all. */
export async function removePlanPhoto(locals: App.Locals, planId: string) {
	const { supabase } = locals;
	if (!supabase) {
		samplePlanPhotos.delete(planId);
		return;
	}
	const before = await currentPath(locals, planId);
	if (!before.path) return;
	const { error: saveError } = before.secret
		? await supabase.from('plan_surprises').update({ photo_path: null }).eq('plan_id', planId)
		: await supabase.from('plans').update({ photo_path: null }).eq('id', planId);
	if (saveError) dbError(saveError);
	await supabase.storage.from(BUCKET).remove(withSmall([before.path]));
}

/** Before a plan is deleted: its photo file goes too (the database can't delete stored files). */
export async function forgetPlanPhoto(locals: App.Locals, planId: string) {
	const { supabase } = locals;
	if (!supabase) {
		samplePlanPhotos.delete(planId);
		return;
	}
	const { path } = await currentPath(locals, planId);
	if (path) await supabase.storage.from(BUCKET).remove(withSmall([path]));
}
