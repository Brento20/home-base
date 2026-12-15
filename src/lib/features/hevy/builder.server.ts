import { askForJson } from '#lib/server/ai.js';
import {
	BUILD_SCHEMA,
	buildContent,
	buildPrompt,
	choosable,
	draftFromAnswer,
	GOALS,
	KITS,
	recentTraining,
	startingWeight,
	TIMES,
	type BuildAnswer,
	type BuildAsk,
	type Goal,
	type Kit
} from './builder.js';
import { myExercises, myHevyClient, type HistorySet } from './hevy.server.js';
import { measures, type CatalogExercise, type Workout } from './workout.js';

/**
 * Builds a workout for the signed-in person: their Hevy exercises, what they've trained lately
 * and their last weights (when they've said to look), and what they asked for. A draft for them
 * to check, or null (no exercise list, the AI didn't answer, or answered nonsense): the page
 * then says so and leaves the editor for doing it by hand.
 */
export async function buildWorkout(
	locals: App.Locals,
	ask: BuildAsk,
	fetchFn: typeof fetch = fetch
): Promise<Workout | null> {
	const catalog = await myExercises(locals, { fetchFn });
	if (!catalog.length) return null;
	const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
	const client = ask.useHistory ? await myHevyClient(locals, fetchFn) : null;

	let recent: string[] = [];
	if (client) {
		try {
			recent = recentTraining(
				await client.recentWorkouts(),
				byId,
				new Date(),
				locals.home.timeZone
			);
		} catch (problem) {
			console.error('[hevy] recent workouts', problem instanceof Error ? problem.message : problem);
		}
	}

	const options = choosable(catalog, ask.kit);
	const answer = await askForJson<BuildAnswer>({
		system: buildPrompt(ask, recent),
		content: buildContent(ask, options.length >= 6 ? options : catalog),
		schema: BUILD_SCHEMA as unknown as Record<string, unknown>,
		maxTokens: 2000,
		timeoutMs: 30_000
	});
	if (!answer) return null;

	const weights = client ? await lastWeights(client, answer, byId) : new Map();
	return draftFromAnswer(answer, byId, weights);
}

/** Each weighted exercise's starting weight from the person's history, asked of Hevy together. */
async function lastWeights(
	client: NonNullable<Awaited<ReturnType<typeof myHevyClient>>>,
	answer: BuildAnswer,
	catalog: ReadonlyMap<string, CatalogExercise>
) {
	const weighted = answer.exercises
		.map((exercise) => ({ exercise, known: catalog.get(exercise.templateId) }))
		.filter(
			(entry): entry is { exercise: BuildAnswer['exercises'][number]; known: CatalogExercise } =>
				Boolean(entry.known && measures(entry.known.kind).weight)
		)
		.slice(0, 8);
	const weights = new Map<string, number | null>();
	await Promise.all(
		weighted.map(async ({ exercise, known }) => {
			let history: HistorySet[] = [];
			try {
				history = await client.history(known.id);
			} catch {
				return; // No weight then: they set it in Hevy.
			}
			const top = exercise.repMin !== exercise.repMax ? exercise.repMax : null;
			weights.set(known.id, startingWeight(history, known, top));
		})
	);
	return weights;
}

/** The builder's form, read; anything odd falls back to the defaults. */
export function askFromForm(form: FormData): BuildAsk {
	const minutes = Number(form.get('minutes'));
	const kit = String(form.get('kit') ?? '');
	const goal = String(form.get('goal') ?? '');
	return {
		text: String(form.get('text') ?? '')
			.trim()
			.slice(0, 300),
		minutes: (TIMES as readonly number[]).includes(minutes) ? minutes : 45,
		kit: kit in KITS ? (kit as Kit) : 'gym',
		goal: goal in GOALS ? (goal as Goal) : 'muscle',
		avoid: String(form.get('avoid') ?? '')
			.trim()
			.slice(0, 200),
		useHistory: form.get('history') === 'on'
	};
}
