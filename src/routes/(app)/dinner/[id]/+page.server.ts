import { fail, redirect } from '@sveltejs/kit';
import { getHousehold } from '#lib/features/household/household.server.js';
import { clampServings } from '#lib/features/recipes/recipe.js';
import { parseScheduleForm, scheduleDinner } from '#lib/features/recipes/dinners.server.js';
import {
	createShoppingList,
	deleteRecipe,
	getInterests,
	getRecipe,
	getRecipeRatings,
	parseShoppingForm,
	parseStars,
	rateRecipe,
	setKeen
} from '#lib/features/recipes/recipes.server.js';
import {
	getRecipePhotoUrl,
	photoFromForm,
	removeRecipePhoto,
	saveRecipePhoto
} from '#lib/features/recipes/recipe-photos.server.js';
import { todayISO } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';

export const _read = (async ({ locals, params }) => {
	const [recipe, ratings, photoUrl, interests] = await Promise.all([
		getRecipe(locals, params.id),
		getRecipeRatings(locals, params.id),
		getRecipePhotoUrl(locals, params.id),
		getInterests(locals)
	]);
	return { recipe, ratings, photoUrl, keen: interests[params.id] ?? [], today: todayISO() };
}) satisfies PageServerLoad;

export const actions: Actions = {
	rate: async ({ request, locals, params }) => {
		const stars = parseStars(await request.formData());
		if (!stars) return fail(400, { message: 'Pick from one to five stars.' });
		await rateRecipe(locals, params.id, stars);
		return { rated: stars };
	},

	/** Keen to try: mark or unmark it, for making some other night. */
	keen: async ({ request, locals, params }) => {
		await getRecipe(locals, params.id);
		const keen = (await request.formData()).get('keen') === 'yes';
		await setKeen(locals, params.id, keen);
		return { keen };
	},

	shop: async ({ request, locals, params }) => {
		const recipe = await getRecipe(locals, params.id);
		const { servings, picked } = parseShoppingForm(await request.formData(), recipe);
		if (picked.length === 0) return fail(400, { message: 'Tick at least one thing to buy.' });
		const { listId, count } = await createShoppingList(locals, recipe, servings, picked);
		return { listId, count };
	},

	schedule: async ({ request, locals, params }) => {
		const [recipe, { household }, form] = await Promise.all([
			getRecipe(locals, params.id),
			getHousehold(locals),
			request.formData()
		]);
		const { input, errors, valid } = parseScheduleForm(form, household.members);
		if (!valid) return fail(400, { errors });
		const servings = clampServings(Number(form.get('servings')));
		const taskId = await scheduleDinner(locals, recipe, servings, input);
		return { taskId, ...input };
	},

	/** A photo of the dish, for any recipe (the library's too); replaces the one it had. */
	photo: async ({ request, locals, params }) => {
		await getRecipe(locals, params.id);
		const { photo, problem } = photoFromForm(await request.formData());
		if (!photo || problem) return fail(400, { photoError: problem ?? 'Choose a photo first.' });
		await saveRecipePhoto(locals, params.id, photo);
		return { photoSaved: true };
	},

	removePhoto: async ({ locals, params }) => {
		await removeRecipePhoto(locals, params.id);
		return { photoRemoved: true };
	},

	delete: async ({ locals, params }) => {
		await deleteRecipe(locals, params.id);
		redirect(303, '/dinner');
	}
};
