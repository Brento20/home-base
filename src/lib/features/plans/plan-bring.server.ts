import { error } from '@sveltejs/kit';
import { myId } from '#lib/features/household/household.server.js';
import { dbError, friendlyMessage } from '#lib/server/db.js';
import { sampleBringItems } from '#lib/server/sample-data.js';
import { BRING_LABEL_MAX, type BringItem } from './bring.js';

/**
 * Who's bringing what (public.plan_bring_items): a short list on a plan that anyone on it can add
 * to and claim from their own phone, invited homes included. Claiming goes through
 * claim_bring_item, so nobody can take a thing someone else said they'd bring. A surprise has no
 * list until it's revealed.
 */

export { BRING_LABEL_MAX, type BringItem };

export async function listBringItems(locals: App.Locals, planId: string): Promise<BringItem[]> {
	const { supabase } = locals;
	if (!supabase)
		return sampleBringItems
			.filter((item) => item.planId === planId)
			.map(({ id, label, claimedBy, addedBy }) => ({ id, label, claimedBy, addedBy }));
	const { data, error: readError } = await supabase
		.from('plan_bring_items')
		.select('id, label, claimed_by, added_by')
		.eq('plan_id', planId)
		.order('created_at');
	// Before the migration's pushed: no list.
	if (readError) return [];
	return (data ?? []).map((row) => ({
		id: row.id as string,
		label: row.label as string,
		claimedBy: (row.claimed_by as string | null) ?? null,
		addedBy: (row.added_by as string | null) ?? null
	}));
}

/** Adds a thing to bring; `mine` claims it at the same time ("I'll bring chips"). */
export async function addBringItem(
	locals: App.Locals,
	planId: string,
	label: string,
	mine = false
): Promise<{ message: string | null }> {
	const text = label.trim().replace(/\s+/g, ' ');
	if (!text) return { message: 'What should someone bring?' };
	if (text.length > BRING_LABEL_MAX) return { message: 'Keep it short.' };
	const me = myId(locals);
	const { supabase } = locals;
	if (!supabase) {
		sampleBringItems.push({
			id: crypto.randomUUID(),
			planId,
			label: text,
			claimedBy: mine ? me : null,
			addedBy: me
		});
		return { message: null };
	}
	const { error: insertError } = await supabase.from('plan_bring_items').insert({
		plan_id: planId,
		label: text,
		added_by: me,
		claimed_by: mine ? me : null
	});
	if (insertError) return { message: friendlyMessage(insertError) };
	return { message: null };
}

/** "I'll bring it", or taking that back. Only ever your own claim. */
export async function claimBringItem(
	locals: App.Locals,
	itemId: string,
	claim: boolean
): Promise<{ message: string | null }> {
	const me = myId(locals);
	const { supabase } = locals;
	if (!supabase) {
		const item = sampleBringItems.find((entry) => entry.id === itemId);
		if (!item) return { message: 'That’s not on the list any more.' };
		if (claim && item.claimedBy && item.claimedBy !== me)
			return { message: 'Someone’s already bringing that.' };
		if (claim) item.claimedBy = me;
		else if (item.claimedBy === me) item.claimedBy = null;
		return { message: null };
	}
	const { error: claimError } = await supabase.rpc('claim_bring_item', {
		item: itemId,
		claim
	});
	if (claimError) return { message: friendlyMessage(claimError) };
	return { message: null };
}

export async function removeBringItem(locals: App.Locals, itemId: string) {
	const { supabase } = locals;
	if (!supabase) {
		const index = sampleBringItems.findIndex((entry) => entry.id === itemId);
		if (index >= 0) sampleBringItems.splice(index, 1);
		return;
	}
	const { data, error: deleteError } = await supabase
		.from('plan_bring_items')
		.delete()
		.eq('id', itemId)
		.select('id');
	if (deleteError) dbError(deleteError);
	if (!data?.length) error(403, 'Only whoever added it, or the plan’s home, can take that off.');
}
