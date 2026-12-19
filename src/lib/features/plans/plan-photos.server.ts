import { error } from '@sveltejs/kit';
import { getHouseholdId } from '#lib/features/household/household.server.js';
import { photoExtension, photoProblem, toBase64 } from '#lib/features/feed/photo-rules.js';
import { dbError } from '#lib/server/db.js';
import { downloadPhoto, uploadProblem, uploadSmall, withSmall } from '#lib/server/photo-files.js';
import { samplePlanPhotos } from '#lib/server/sample-data.js';

/**
 * A plan's photo: one per plan, in the private plan-photos bucket as <household id>/<file>.jpg,
 * served by routes/(app)/plans/[id]/photo with the viewer's own session. Whoever can see the
 * plan can see its photo (invited homes too), and whoever put it there. Its ticket, if one was kept, lives
 * the same way (ticket_path). A surprise's photo is
 * kept with its real details (plan_surprises) until the reveal, so only its planner sees it.
 */

const BUCKET = 'plan-photos';

/**
 * The two pictures a plan can keep: its photo (shown on it) and a ticket (shown full screen at
 * the door, when you tap Ticket). Same bucket, same rules; a ticket has no small copy.
 */
export type PlanPicture = 'photo' | 'ticket';
const COLUMN = { photo: 'photo_path', ticket: 'ticket_path' } as const;

/** Sample mode keeps them in memory, by plan (photos) and plan:ticket (tickets). */
const sampleKey = (planId: string, kind: PlanPicture) =>
	kind === 'photo' ? planId : `${planId}:ticket`;

/** Where the plan's picture is kept: on the plan, or with a surprise's details. */
async function currentPath(locals: App.Locals, planId: string, kind: PlanPicture = 'photo') {
	const { supabase } = locals;
	if (!supabase) return { path: null, secret: false };
	const column = COLUMN[kind];
	const [{ data: plan }, { data: secret }] = await Promise.all([
		supabase.from('plans').select(column).eq('id', planId).maybeSingle(),
		supabase.from('plan_surprises').select(column).eq('plan_id', planId).maybeSingle()
	]);
	const read = (row: unknown) =>
		((row as Record<string, string | null> | null)?.[column] as string | null) ?? null;
	if (secret) return { path: read(secret), secret: true };
	return { path: read(plan), secret: false };
}

/** The file, for the photo and ticket routes; `small` for a photo's small copy. */
export async function readPlanPhoto(
	locals: App.Locals,
	planId: string,
	small = false,
	kind: PlanPicture = 'photo'
) {
	const { supabase } = locals;
	if (!supabase) return null;
	const { path } = await currentPath(locals, planId, kind);
	if (!path) return null;
	return downloadPhoto(supabase.storage.from(BUCKET), path, small && kind === 'photo');
}

/** Sample mode: a picture kept in memory, as a data URL. */
export const samplePlanPicture = (planId: string, kind: PlanPicture) =>
	samplePlanPhotos.get(sampleKey(planId, kind)) ?? null;

/** Puts a photo (or ticket) on a plan, replacing any it had. */
export async function savePlanPhoto(
	locals: App.Locals,
	planId: string,
	photo: File,
	kind: PlanPicture = 'photo'
) {
	const problem = photoProblem(photo);
	if (problem) error(400, problem);

	const { supabase } = locals;
	if (!supabase) {
		const bytes = new Uint8Array(await photo.arrayBuffer());
		samplePlanPhotos.set(sampleKey(planId, kind), `data:${photo.type};base64,${toBase64(bytes)}`);
		return;
	}

	const householdId = await getHouseholdId(locals);
	const before = await currentPath(locals, planId, kind);
	const path = `${householdId}/${crypto.randomUUID()}.${photoExtension(photo.type)}`;
	const { error: uploadError } = await supabase.storage
		.from(BUCKET)
		.upload(path, photo, { contentType: photo.type, upsert: false });
	if (uploadError) {
		console.error('[plan photos] upload', uploadError);
		error(
			500,
			uploadProblem(
				uploadError,
				kind === 'ticket'
					? 'That ticket didn’t save. Try again.'
					: 'That photo didn’t upload. Try again.'
			)
		);
	}
	if (kind === 'photo') await uploadSmall(supabase.storage.from(BUCKET), path, photo);

	const change = { [COLUMN[kind]]: path };
	const { error: saveError } = before.secret
		? await supabase.from('plan_surprises').update(change).eq('plan_id', planId)
		: await supabase.from('plans').update(change).eq('id', planId);
	if (saveError) {
		await supabase.storage.from(BUCKET).remove(withSmall([path]));
		dbError(saveError);
	}
	// The old file only once the new one is in place.
	if (before.path) await supabase.storage.from(BUCKET).remove(withSmall([before.path]));
}

/** Takes a plan's photo (or ticket) off, file and all. */
export async function removePlanPhoto(
	locals: App.Locals,
	planId: string,
	kind: PlanPicture = 'photo'
) {
	const { supabase } = locals;
	if (!supabase) {
		samplePlanPhotos.delete(sampleKey(planId, kind));
		return;
	}
	const before = await currentPath(locals, planId, kind);
	if (!before.path) return;
	const change = { [COLUMN[kind]]: null };
	const { error: saveError } = before.secret
		? await supabase.from('plan_surprises').update(change).eq('plan_id', planId)
		: await supabase.from('plans').update(change).eq('id', planId);
	if (saveError) dbError(saveError);
	await supabase.storage.from(BUCKET).remove(withSmall([before.path]));
}

/** Before a plan is deleted: its files go too (the database can't delete stored files). */
export async function forgetPlanPhoto(locals: App.Locals, planId: string) {
	const { supabase } = locals;
	if (!supabase) {
		samplePlanPhotos.delete(planId);
		samplePlanPhotos.delete(sampleKey(planId, 'ticket'));
		return;
	}
	const [photo, ticket] = await Promise.all([
		currentPath(locals, planId, 'photo'),
		currentPath(locals, planId, 'ticket')
	]);
	const paths = [photo.path, ticket.path].filter((path): path is string => Boolean(path));
	if (paths.length) await supabase.storage.from(BUCKET).remove(withSmall(paths));
}

/**
 * A ticket from a form: a screenshot chosen there (the file field "ticket"), or the one the
 * invite was read from, sent back as a data URL ("ticketData"). Null for none.
 */
export function ticketFromForm(form: FormData): { ticket: File | null; problem: string | null } {
	const upload = form.get('ticket');
	if (upload instanceof File && upload.size > 0)
		return { ticket: upload, problem: photoProblem(upload) };
	const data = String(form.get('ticketData') ?? '');
	const match = data.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
	if (!match) return { ticket: null, problem: null };
	const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
	const ticket = new File([bytes], `ticket.${photoExtension(match[1])}`, { type: match[1] });
	return { ticket, problem: photoProblem(ticket) };
}
