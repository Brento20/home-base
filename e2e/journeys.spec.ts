import { expect, test, type Page } from '@playwright/test';
import { puzzleDay, wordAt } from '../src/lib/features/letterbox/game.ts';
import { ANSWERS } from '../src/lib/features/letterbox/words.server.ts';

/** Skinny dip (the pool light) is out. Keep in step with SKINNY_DIP_READY in src/lib/display.ts. */
const SKINNY_DIP_READY = true;

/** Opens a page and waits for the app to be running (not just the HTML), as a person would. */
async function open(page: Page, path: string) {
	await page.goto(path);
	await page.waitForLoadState('networkidle');
}

/** A short tag so this run's items don't collide with an earlier run's on a reused server. */
const run = Date.now().toString(36).slice(-4);

/**
 * Notes the fields of each form the page sends from here on (a form's request body isn't readable
 * from the test when it carries files), for `sentFields`.
 */
async function recordFormFields(page: Page) {
	await page.evaluate(() => {
		const record = window as unknown as { sentFields?: string[][] };
		record.sentFields = [];
		const send = window.fetch;
		window.fetch = (input, init) => {
			if (init?.body instanceof FormData) {
				const names = [...new Set(init.body.keys())].filter((name) => name.startsWith('photo'));
				record.sentFields?.push(names);
			}
			return send(input, init);
		};
	});
}

/** The photo fields of each form sent since `recordFormFields`. */
const sentFields = (page: Page) =>
	page.evaluate(() => (window as unknown as { sentFields?: string[][] }).sentFields ?? []);

/** Home › your face: the You sheet (profile, preferences, home settings, help, your data). */
async function openYou(page: Page) {
	await open(page, '/home');
	await page.getByRole('button', { name: /^You\b/ }).click();
	const sheet = page.getByRole('dialog', { name: 'You' });
	await expect(sheet).toBeVisible();
	return sheet;
}

/** Fails the test on any uncaught error in the page. */
function watchErrors(page: Page) {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	return errors;
}

test('Today: hero cards, quick add to Shopping, and the feed pages in', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/');
	await expect(page.locator('.coming-up')).toBeVisible();

	const field = page.locator('.quick-add input');
	await field.fill(`Coffee beans ${run}`);
	await field.press('Enter');
	await expect(page).toHaveURL(/\/$/); // stays on Today
	await expect(page.locator('.shopping .count')).toContainText(`Coffee beans ${run}`);
	await expect(field).toBeFocused(); // keyboard stays up for the next thing

	// The same thing again is refused politely, not duplicated.
	await field.fill(`coffee beans ${run}`);
	await field.press('Enter');
	await expect(page.locator('.shopping .count')).toContainText('already on the list');

	// Three posts come with the page; older ones load as the end nears.
	await expect(page.locator('.posts > li')).toHaveCount(3);
	await page.locator('.feed .end').scrollIntoViewIfNeeded();
	await expect(page.locator('.posts > li')).not.toHaveCount(3);
	expect(errors).toEqual([]);
});

test('Today: the + adds anything, and the scores line opens Points', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/');
	// One + for every kind of thing, top right, as on every tab.
	await page.getByRole('button', { name: 'New task, plan, dinner, post or note' }).click();
	const sheet = page.getByRole('dialog');
	for (const choice of ['Task', 'Plan', 'Dinner', 'Post', 'Note'])
		await expect(sheet.getByRole('link', { name: new RegExp(`^${choice}\\b`) })).toBeVisible();
	await sheet.getByRole('link', { name: /^Task\b/ }).click();
	await expect(page).toHaveURL(/\/lists\/tasks\/new$/);

	// The week's scores, in words, highest first.
	await open(page, '/');
	const scores = page.getByRole('link', { name: /^Scores this week:/ });
	await expect(scores).toContainText(/\w+ \d+, \w+ \d+/);
	await scores.click();
	await expect(page).toHaveURL(/\/points$/);
	expect(errors).toEqual([]);
});

test('Lists: make a list, add, tick, clear; the Shopping list stays', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/lists');
	await page.locator('#new-list-name').fill(`Hardware store ${run}`);
	await page.locator('#new-list-name').press('Enter');
	await expect(page).toHaveURL(/\/lists\/[\w-]+$/);

	const add = page.locator('#new-item');
	for (const item of ['Screws', 'Sandpaper']) {
		await add.fill(item);
		await add.press('Enter');
		await expect(page.locator('.items')).toContainText(item);
	}
	await page.locator('.item-row button').first().click();
	await expect(page.getByText('1 ticked')).toBeVisible();
	await page.getByRole('button', { name: 'Clear' }).click();
	await expect(page.getByText('1 ticked')).toHaveCount(0);

	// The pinned Shopping list has no delete.
	await open(page, '/lists');
	await page.locator('.shopping .head').click();
	await page.getByRole('button', { name: 'Edit' }).click();
	await expect(page.getByText('Delete list')).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('Lists | Tasks switch keeps the heading and switch in place', async ({ page }) => {
	await open(page, '/lists');
	await page.evaluate(() => {
		(document.querySelector('[data-page] h1') as HTMLElement & { mark?: string }).mark = 'same';
	});
	await page.getByRole('link', { name: 'Tasks', exact: true }).click();
	await expect(page).toHaveURL(/\/lists\/tasks$/);
	await expect(page.locator('.task-row').first()).toBeVisible();
	const same = await page.evaluate(
		() => (document.querySelector('[data-page] h1') as HTMLElement & { mark?: string }).mark
	);
	expect(same).toBe('same');
});

test('Tasks: add one, tick it off, undo, and filter to mine', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/lists/tasks');
	await page.fill('#task-title', `Descale the kettle ${run}`);
	await page.locator('.add-button').click();
	const row = page.locator('.task-row').filter({ hasText: `Descale the kettle ${run}` });
	await expect(row).toBeVisible();
	await row.locator('button').first().click();
	await expect(page.getByText(`Ticked off: Descale the kettle ${run}`)).toBeVisible();
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(row).toBeVisible();

	await page.getByRole('link', { name: 'Mine', exact: true }).click();
	await expect(page).toHaveURL(/who=mine/);
	await expect(page.locator('.task-row').filter({ hasText: 'Chris' })).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('New task: the full form, like a new plan, then the same form to edit it', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/lists/tasks');

	// What's typed in the quick bar carries over to the full form.
	await page.fill('#task-title', `Clean the gutters ${run}`);
	await page.getByRole('link', { name: /Add who, when or a repeat/ }).click();
	await expect(page).toHaveURL(/\/lists\/tasks\/new\?title=/);
	await expect(page.locator('#task-form-title')).toHaveValue(`Clean the gutters ${run}`);

	// Who, when, then the extras behind their chips.
	await page.locator('fieldset', { hasText: 'Who’s on it?' }).getByText('Chris').click();
	await page.getByText('Tomorrow', { exact: true }).click();
	await expect(page.getByRole('group', { name: 'How often?' })).toBeHidden();
	await page.locator('label[for="task-add-repeat"]').click();
	await page.getByRole('group', { name: 'How often?' }).getByText('Weekly').click();
	await expect(page.getByLabel('Remind at what time?')).toBeHidden();
	await page.locator('label[for="task-add-reminder"]').click();
	await page.getByLabel('Remind at what time?').fill('18:00');
	await page.locator('label[for="task-add-notes"]').click();
	await page.getByLabel('Anything to add?').fill('Ladder is in the shed');
	await page.getByRole('button', { name: 'Add task' }).click();

	await expect(page).toHaveURL(/\/lists\/tasks$/);
	const row = page.locator('.task-row').filter({ hasText: `Clean the gutters ${run}` });
	await expect(row).toContainText('Chris');
	await row.locator('a').first().click();
	await expect(page.getByText('Ladder is in the shed')).toBeVisible();
	await expect(page.locator('.details')).toContainText('Weekly');
	await expect(page.locator('.details')).toContainText('6:00 pm on the day');

	// Editing opens the same form, with its extras already open.
	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(page.locator('#task-form-title')).toHaveValue(`Clean the gutters ${run}`);
	await expect(page.getByLabel('Anything to add?')).toHaveValue('Ladder is in the shed');
	await expect(page.getByRole('group', { name: 'How often?' })).toBeVisible();
	await expect(page.getByLabel('Remind at what time?')).toHaveValue('18:00');

	// A time that's already gone is turned back; clearing it takes the reminder off.
	const due = await page.getByLabel('Due date').inputValue();
	await page.getByLabel('Due date').fill('2026-01-05');
	await page.getByLabel('Remind at what time?').fill('09:00');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('That time’s already gone.')).toBeVisible();
	await page.getByLabel('Due date').fill(due);
	await page.getByLabel('Remind at what time?').fill('');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.locator('.details')).toContainText('Weekly');
	await expect(page.locator('.details')).not.toContainText('Reminder');

	// The header + on Tasks opens it too, and an empty form says what's missing.
	await open(page, '/lists/tasks');
	await page.getByRole('link', { name: 'New task' }).click();
	// Tasks' quick bar has an "Add task" button too, so wait for the form first.
	await expect(page).toHaveURL(/\/lists\/tasks\/new/);
	await expect(page.locator('#task-form-title')).toBeVisible();
	await page.getByRole('button', { name: 'Add task' }).click();
	await expect(page.getByText('Give the task a name.')).toBeVisible();
	expect(errors).toEqual([]);
});

test('Plans: list and calendar views', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/plans');

	// Later plans come a page at a time, without repeats.
	const first = await (await page.request.get('/plans/later?offset=0&limit=2')).json();
	const next = await (await page.request.get('/plans/later?offset=2&limit=2')).json();
	expect(first.plans).toHaveLength(2);
	expect(first.hasMore).toBe(true);
	const ids = [...first.plans, ...next.plans].map((plan: { id: string }) => plan.id);
	expect(new Set(ids).size).toBe(ids.length);

	await page.getByRole('link', { name: 'Calendar', exact: true }).click();
	await expect(page.locator('.weekdays')).toBeVisible();
	await expect(page.locator('.week')).toHaveCount(6);

	// The month's entries stream in after its grid; then a month on and back again.
	const grid = page.locator('.grid-card');
	await expect(grid).toHaveAttribute('aria-busy', 'false');
	const dots = await page.locator('.grid .dot').count();
	const month = page.locator('h2.month');
	const shown = await month.innerText();
	await page.getByLabel('Next month').click();
	await expect(month).not.toHaveText(shown);
	await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
	await expect(grid).toHaveAttribute('aria-busy', 'false');
	await page.getByLabel('Previous month').click();
	await expect(month).toHaveText(shown);
	await expect(grid).toHaveAttribute('aria-busy', 'false');
	await expect(page.locator('.grid .dot')).toHaveCount(dots);
	expect(errors).toEqual([]);
});

test('Money: reports draw their charts', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/money');
	await page.locator('.group-card').first().click();
	await page.waitForURL(/\/money\/[\w-]+$/);
	await open(page, `${new URL(page.url()).pathname.replace(/\/$/, '')}/reports`);
	// The ring at a glance (a slice focuses that category, tapping it again clears), then the
	// summary's six periods, the categories, and the day-by-day chart.
	const ring = page.getByRole('img', { name: 'Share of spending by category' });
	await expect(ring).toBeVisible();
	await expect(page.locator('.ring .middle')).toContainText('Spent');
	// Tap just clockwise of twelve o'clock, on the biggest slice (the ring's radius is 78 of 200).
	const tapBiggest = async () => {
		const box = (await ring.boundingBox())!;
		await page.mouse.click(box.x + box.width / 2 + 6, box.y + (box.height * 22) / 200);
	};
	await page.waitForTimeout(1200);
	await tapBiggest();
	await page.waitForURL(/category=/);
	await expect(page.locator('.ring .middle')).toContainText('of spending');
	await tapBiggest();
	await page.waitForURL((url) => !url.searchParams.has('category'));
	await expect(page.locator('.period-bars .bars li')).toHaveCount(6);
	await expect(page.getByRole('heading', { name: 'Categories' })).toBeVisible();
	await expect(page.locator('.category-list .grouped-row').first()).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Each day' })).toBeVisible();
	expect(errors).toEqual([]);
});

test('Home: jobs, Wi-Fi QR and contacts from notes', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/home');
	await expect(page.getByRole('heading', { name: 'This week’s jobs' })).toBeVisible();
	await page.getByRole('button', { name: 'Share' }).click();
	await expect(page.locator('.code svg')).toBeVisible();
	await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();
	expect(errors).toEqual([]);
});

test('Launch screen plays once from the Home Screen, never in a tab', async ({ browser }) => {
	const standalone = await browser.newContext();
	await standalone.addInitScript(() =>
		Object.defineProperty(navigator, 'standalone', { get: () => true })
	);
	const page = await standalone.newPage();
	await open(page, '/');
	await expect(page.locator('#launch svg.launch-logo')).toBeAttached();
	await expect(page.locator('#launch')).toHaveCount(0, { timeout: 6000 });
	await page.reload();
	await expect(page.locator('#launch')).toHaveCount(0);
	await standalone.close();

	const tab = await browser.newContext();
	const tabPage = await tab.newPage();
	await tabPage.goto('/');
	await expect(tabPage.locator('#launch')).toHaveCount(0);
	await tab.close();
});

test('Home settings: a home can change its time zone and currency', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/home/settings');
	const zone = page.locator('select[name="timeZone"]');
	const money = page.locator('select[name="currency"]');
	await expect(zone).toHaveValue('Australia/Sydney');
	await money.selectOption('GBP');
	// Saving reloads the page, so every date and amount redraws: wait for that.
	await Promise.all([
		page.waitForEvent('load'),
		page.getByRole('button', { name: 'Save', exact: true }).click()
	]);
	await open(page, '/money');
	await expect(page.locator('.group-card .balance').first()).toContainText('£');

	// Put it back: sample data is shared by every journey.
	await open(page, '/home/settings');
	await page.locator('select[name="currency"]').selectOption('AUD');
	// Saving reloads the page, so every date and amount redraws: wait for that.
	await Promise.all([
		page.waitForEvent('load'),
		page.getByRole('button', { name: 'Save', exact: true }).click()
	]);
	await open(page, '/money');
	await expect(page.locator('.group-card .balance').first()).toContainText('$');
	expect(errors).toEqual([]);
});

test('Weather: the temperature beside the date, its line, and picking a suburb', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/');
	// Sample mode: Sydney (the home's time zone), 24°, no call to Open-Meteo.
	const temperature = page.locator('.today-date .month button');
	await expect(temperature).toHaveText('· 24°');
	await expect(temperature).toHaveAccessibleName('24° in Sydney');
	// Only when it matters: the sample day has rain coming, so one line says when.
	await expect(page.locator('.heads-up')).toHaveText('Rain from 5pm');
	const line = page.locator('#today-weather');
	await expect(line).toBeHidden();
	await temperature.click();
	await expect(line).toContainText('Showers. High 27°, low 18°. 60% chance of rain.');
	await expect(line.getByRole('link', { name: 'Open-Meteo' })).toBeVisible();
	await temperature.click();
	await expect(line).toBeHidden();

	// A suburb, picked from what the search found: the one near Sydney, not Wellington's.
	await open(page, '/home/settings');
	await expect(page.getByText('Today shows the temperature in Sydney.')).toBeVisible();
	await page.locator('input[name="suburb"]').fill('Newt');
	await page.getByRole('button', { name: 'Find', exact: true }).click();
	const places = page.getByRole('list', { name: 'Places' });
	await expect(places.getByRole('button')).toHaveCount(2);
	await places.getByRole('button', { name: /New South Wales/ }).click();
	await expect(page.getByText('Today shows the temperature in Newtown.')).toBeVisible();

	await open(page, '/');
	await expect(page.locator('.today-date .month button')).toHaveAccessibleName('24° in Newtown');

	// Put it back: sample data is shared by every journey.
	await open(page, '/home/settings');
	await page.getByRole('button', { name: 'Use Sydney instead' }).click();
	await expect(page.getByText('Today shows the temperature in Sydney.')).toBeVisible();
	expect(errors).toEqual([]);
});

test('Workouts: connect Hevy, build one by hand, send it, and tick it off', async ({ page }) => {
	const errors = watchErrors(page);
	const title = `Push day ${run}`;

	// Not connected yet: the new workout page says to connect, and Preferences connects.
	await open(page, '/workout/new');
	await page.getByRole('link', { name: 'Connect Hevy' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hevy');
	await page.getByLabel('API key').fill('not a key');
	await page.getByRole('button', { name: 'Connect', exact: true }).click();
	await expect(page.getByText(/Hevy keys look like/)).toBeVisible();
	await page.getByLabel('API key').fill('1a2b3c4d-0000-4000-8000-123456789abc');
	await page.getByRole('button', { name: 'Connect', exact: true }).click();
	await expect(page.getByText('Connected', { exact: true })).toBeVisible();

	// From Tasks' new task form, on to building a workout from the exercise list.
	await open(page, '/lists/tasks/new');
	await page.getByRole('link', { name: /Build a workout instead/ }).click();
	await page.locator('#workout-title').fill(title);
	const search = page.getByPlaceholder('Search your Hevy exercises');
	await search.fill('bench barbell');
	await page.getByRole('list', { name: 'Exercises' }).getByRole('button').first().click();
	await search.fill('plank');
	await search.press('Enter');
	await expect(page.locator('.exercise h3')).toHaveText(['Bench Press (Barbell)', 'Plank']);

	// Weights and a rep range on the bench, one set fewer, the plank first.
	await page.getByLabel('Bench Press (Barbell), set 1, kilograms').fill('60');
	await page.getByLabel('Bench Press (Barbell), set 1, reps').fill('8-12');
	await page.getByLabel('Bench Press (Barbell), set 1, reps').blur();
	await page.getByRole('button', { name: 'Remove set 3 of Bench Press (Barbell)' }).click();
	await page.getByRole('button', { name: 'Move Plank up' }).click();
	await expect(page.locator('.exercise h3')).toHaveText(['Plank', 'Bench Press (Barbell)']);
	await page.getByRole('button', { name: 'Add workout' }).click();

	// Its page: the exercises in a line each, then Send to Hevy.
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	await expect(page.locator('.exercises li')).toHaveCount(2);
	await expect(page.locator('.exercises li').nth(1)).toContainText('8–12 · 60 kg');
	await page.getByRole('button', { name: 'Send to Hevy' }).click();
	await expect(page.getByText('In your Hevy routines. Open Hevy to start it.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Update in Hevy' })).toBeVisible();

	// On Today as a workout, and done from its page.
	await open(page, '/');
	await expect(page.locator('.task-card', { hasText: title })).toContainText('Workout · Today');
	await page.locator('.task-card', { hasText: title }).locator('a.cover').click();
	await page.getByRole('button', { name: 'Done' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.locator('.task-card', { hasText: title })).toHaveCount(0);

	// Put it back: sample data is shared by every journey.
	await open(page, '/profile/preferences/hevy');
	await page.getByRole('button', { name: 'Disconnect' }).click();
	await page.getByRole('button', { name: 'Disconnect Hevy?' }).click();
	await expect(page.getByLabel('API key')).toBeVisible();
	expect(errors).toEqual([]);
});

test('Training: set up, plan, start in Hevy, see the week and past workouts', async ({ page }) => {
	const errors = watchErrors(page);

	// Today's tile is Training now; it leads to connecting Hevy first.
	await open(page, '/');
	await page
		.getByRole('link', { name: /Training|Rest day|Set up/ })
		.first()
		.click();
	await expect(page.getByRole('heading', { name: 'Connect Hevy' })).toBeVisible();
	await page.getByRole('link', { name: 'Connect', exact: true }).click();
	await page.getByLabel('API key').fill('1a2b3c4d-0000-4000-8000-123456789abc');
	await page.getByRole('button', { name: 'Connect', exact: true }).click();
	await expect(page.getByText('Connected', { exact: true })).toBeVisible();

	// A question a screen, then body measurements if you like.
	await open(page, '/training');
	await page.getByRole('link', { name: 'Start' }).click();
	await expect(
		page.getByText(/What are we training for\?|What’s the goal\?|What are you after\?/)
	).toBeVisible();
	await page.getByText('Get stronger').click();
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(
		page.getByText(/Which days suit\?|When can you get there\?|Which days are gym days\?/)
	).toBeVisible();
	await expect(page.getByText('3 days a week')).toBeVisible();
	for (let step = 0; step < 4; step++) await page.getByRole('button', { name: 'Next' }).click();
	await expect(
		page.getByText(/Anything to go easy on\?|Anything we should work around\?/)
	).toBeVisible();
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(
		page.getByText(/Track your body too\?|Want to track the rest of you\?/)
	).toBeVisible();
	await page.getByRole('textbox', { name: 'Height cm' }).fill('180');
	await page.getByRole('textbox', { name: 'Weight kg' }).fill('82.4');
	await page.getByRole('button', { name: 'Build my plan' }).click();

	// The plan (the standard split here: sample mode has no AI, and it says so), with the body
	// lit where the work goes.
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your plan');
	await expect(page.getByText('here’s a solid standard split')).toBeVisible();
	await expect(page.getByRole('img', { name: /^Works the / })).toBeVisible();
	await expect(page.locator('.session')).toHaveCount(3);
	await page.locator('.session .head').first().click();
	await expect(page.locator('.session .exercises li').first()).toContainText('Squat (Barbell)');

	// Plan it again, saying what to change; bin it takes two taps.
	await page.getByRole('button', { name: 'Plan it again' }).click();
	await page.getByLabel('What should change?').fill('Shorter sessions');
	await page.getByRole('button', { name: 'Plan again', exact: true }).click();
	await expect(page.locator('.session')).toHaveCount(3);
	await page.getByRole('button', { name: 'Bin this plan' }).click();
	await expect(page.getByRole('button', { name: 'Tap again to bin it' })).toBeVisible();
	await page.getByRole('button', { name: 'Tap again to bin it' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Training');
	await page.getByRole('link', { name: 'Build plan' }).click();
	await page.getByRole('button', { name: 'Build my plan' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your plan');
	await page.getByRole('button', { name: 'Start · send to Hevy' }).click();

	// Training: the week as seven days, the main lifts with targets from history, past workouts.
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Training');
	await expect(page.getByRole('list', { name: 'This week' }).locator('li')).toHaveCount(7);
	await expect(page.getByRole('heading', { name: 'Main lifts' })).toBeVisible();
	await expect(page.locator('.lift', { hasText: 'Squat (Barbell)' })).toContainText('kg ×');
	await page.locator('a', { hasText: 'Upper' }).first().click();
	await expect(page.locator('.sets li').first()).toContainText('×');

	// A session: targets, and last time's sets.
	await open(page, '/training/session/A');
	await expect(page.locator('.lifts li').first()).toContainText('Last time');

	// Body: the weight from setup, and a measurement logged for today.
	await open(page, '/training/body');
	await expect(page.locator('.figure')).toContainText('82.4');
	await page.getByRole('textbox', { name: 'Waist cm' }).fill('86');
	await page.getByRole('button', { name: 'Save to Hevy' }).click();
	await expect(page.getByText('In Hevy. Nice one.')).toBeVisible();

	// Put it back: sample data is shared by every journey.
	await open(page, '/training/plan');
	await page.getByRole('button', { name: 'End this block' }).click();
	await open(page, '/profile/preferences/hevy');
	await page.getByRole('button', { name: 'Disconnect' }).click();
	await page.getByRole('button', { name: 'Disconnect Hevy?' }).click();
	await expect(page.getByLabel('API key')).toBeVisible();
	expect(errors).toEqual([]);
});

test('Apple Health: a key for the Shortcut, readings in, a workout’s heart rate', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/profile/preferences');
	await page.getByRole('link', { name: 'Apple Health' }).click();
	await page.getByRole('button', { name: 'Make my key' }).click();
	// The prompt for the Shortcuts app's AI carries the address and the key, a day at least.
	const prompt = (await page.getByLabel('Prompt for the Shortcuts app').textContent()) ?? '';
	expect(prompt).toMatch(/\/health with Method POST/);
	expect(prompt).toMatch(/in the last 1 day/);
	expect(prompt).not.toMatch(/hours/);
	const header = prompt.match(/Authorization set to (Bearer [A-Za-z0-9_-]+)/)?.[1] ?? '';
	expect(header).toMatch(/^Bearer [A-Za-z0-9_-]{20,}$/);

	// The Upper workout in sample mode: two days ago, 7 am UTC, about 52 minutes.
	const start = new Date(Date.now() - 2 * 86_400_000);
	start.setUTCHours(7, 0, 0, 0);
	const lines = Array.from({ length: 25 }, (_, index) =>
		[new Date(start.getTime() + index * 2 * 60_000).toISOString(), 100 + index * 2].join(' | ')
	).join('\n');
	const refused = await page.request.post('/health', {
		headers: { authorization: 'Bearer not-the-right-key-at-all-x' },
		data: { heart_rate: lines }
	});
	expect(refused.status()).toBe(401);
	// Typing Bearer and then pasting the copied value still works.
	const doubled = await page.request.post('/health', {
		headers: { authorization: `Bearer ${header}` },
		data: { heart_rate: '' }
	});
	expect(doubled.status()).toBe(200);
	const sent = await page.request.post('/health', {
		headers: { authorization: header },
		data: {
			heart_rate: lines,
			active_energy: `${new Date(start.getTime() + 60_000).toISOString()} | 1046 | kJ`
		}
	});
	expect(await sent.json()).toEqual({ received: 26, kept: 26 });

	await open(page, '/profile/preferences/health');
	await expect(page.getByText('Nothing yet')).toHaveCount(0);
	await open(page, '/training/workouts/sample-w3');
	await expect(page.getByRole('heading', { name: 'From your watch' })).toBeVisible();
	await expect(page.locator('.heart-tiles')).toContainText('124');
	await expect(page.locator('.heart-tiles')).toContainText('250');

	// Put it back: sample data is shared by every journey.
	await open(page, '/profile/preferences/health');
	await page.getByRole('button', { name: 'Delete my health readings' }).click();
	await page.getByRole('button', { name: 'Delete every reading?' }).click();
	await expect(page.getByText('Gone. Nothing’s kept now.')).toBeVisible();
	expect(errors).toEqual([]);
});

test('Invite links: make one, open it, revoke it', async ({ page, context }) => {
	const errors = watchErrors(page);
	await open(page, '/home/settings');
	await expect(page.getByText('home password')).toHaveCount(0);

	await page.getByLabel('Who it’s for').selectOption('5');
	await page.getByRole('button', { name: 'Create invite link' }).click();
	const field = page.getByLabel('Invite link', { exact: true });
	await expect(field).toHaveValue(/\/join\/[\w-]{32}$/);
	const link = await field.inputValue();
	await expect(page.locator('.invite').first()).toContainText('Works for 5 more people');

	// Copy puts it on the clipboard.
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.getByRole('button', { name: 'Copy link' }).click();
	await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();

	// The sample person already has a home, so the link says so rather than joining.
	const other = await context.newPage();
	await open(other, new URL(link).pathname);
	await expect(other.getByRole('heading', { level: 1 })).toContainText('Join');
	await expect(other.getByText('already in a home')).toBeVisible();

	// Revoked, it stops working.
	const count = await page.locator('.invite').count();
	await page.locator('.invite').first().getByRole('button', { name: 'Revoke' }).click();
	await expect(page.locator('.invite')).toHaveCount(count - 1);
	await open(other, new URL(link).pathname);
	await expect(other.getByRole('heading', { level: 1 })).toHaveText('This invite has run out');

	// Nonsense links get the same answer, not an error.
	await open(other, '/join/not-a-real-invite-token-at-all');
	await expect(other.getByRole('heading', { level: 1 })).toHaveText('This invite has run out');
	expect(errors).toEqual([]);
});

test('Help & privacy: privacy page, release notes, data download, leaving', async ({ page }) => {
	const errors = watchErrors(page);
	await (await openYou(page)).getByRole('link', { name: 'Privacy' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy');
	await expect(page.getByText('No ads, no analytics, no trackers.')).toBeVisible();
	await expect(page.getByRole('cell', { name: 'hb-theme' })).toBeVisible();

	// Release notes sit under Privacy, with the Home Screen guide and the version's notes.
	await (await openYou(page)).getByRole('link', { name: 'Release notes' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Release notes');
	await expect(
		page.getByRole('heading', { name: 'Add home base to your Home Screen' })
	).toBeVisible();
	await expect(page.getByRole('heading', { name: /^Version 1 ·/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: /^Version 1\.1 ·/ })).toBeVisible();
	await page.getByRole('link', { name: 'Home', exact: true }).first().click();
	await expect(page).toHaveURL(/\/home$/);

	const you = await openYou(page);
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		you.getByRole('link', { name: 'Download my data' }).click()
	]);
	expect(download.suggestedFilename()).toMatch(/^home-base-\d{4}-\d{2}-\d{2}\.json$/);
	const file = JSON.parse(
		await new Promise<string>((resolve) =>
			download.createReadStream().then((stream) => {
				let text = '';
				stream.on('data', (chunk) => (text += chunk));
				stream.on('end', () => resolve(text));
			})
		)
	);
	expect(file.home.name).toBeTruthy();
	expect(file.notes.length).toBeGreaterThan(0);
	// Nothing in the file works as a key: secret notes carry their title only.
	for (const note of file.notes) if (note.secret) expect(note.body).toBeNull();
	for (const phone of file.push_subscriptions ?? []) expect(phone).not.toHaveProperty('auth');

	// The sample home can't be left; the two-tap button explains rather than leaving.
	await open(page, '/home/settings');
	const leave = page.getByRole('button', { name: /^Leave / });
	await leave.click();
	await page.getByRole('button', { name: /Tap again/ }).click();
	await expect(page.getByText('only a preview')).toBeVisible();
	expect(errors).toEqual([]);
});

test('Live refresh: Today reloads its own data each minute, other screens nothing', async ({
	page
}) => {
	await page.clock.install();
	// Page data, and the pieces of the tabs' data each /data request asks for.
	const loads: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname.endsWith('__data.json')) loads.push(url.pathname);
		if (url.pathname === '/data') loads.push(...(url.searchParams.get('d') ?? '').split(','));
	});

	await open(page, '/');
	// The other tabs are fetched ahead once the app has settled; let that finish first.
	await page.clock.runFor(5_000);
	await page.waitForLoadState('networkidle');
	loads.length = 0;
	await page.clock.runFor(61_000);
	await expect.poll(() => loads.length).toBeGreaterThan(0);
	// Only Today's own pieces that have gone stale come again; nothing above it reloads.
	const today = [
		'plans:upcoming',
		'tasks:week',
		'lists:active',
		'scores',
		'money:groups',
		'start',
		'letterbox',
		'baoyu',
		'binchicken',
		'goals:mine',
		'feed'
	];
	expect(loads.every((key) => today.includes(key))).toBe(true);

	await page.locator('nav').getByRole('link', { name: 'Plans' }).click();
	await expect(page).toHaveURL(/\/plans/);
	// Plans' links are fetched ahead once it's settled, as on Today; let that finish first.
	await page.clock.runFor(5_000);
	await page.waitForLoadState('networkidle');
	loads.length = 0;
	await page.clock.runFor(125_000);
	await page.waitForTimeout(300);
	expect(loads).toEqual([]);
});

test.describe(() => {
	// The service worker fetches for itself, out of reach of page.route's delay.
	test.use({ serviceWorkers: 'block' });

	test('Tabs open at once: from a copy fetched ahead, then from the last visit', async ({
		page
	}) => {
		const errors = watchErrors(page);
		const warmed: string[] = [];
		page.on('request', (request) => warmed.push(new URL(request.url()).pathname));
		await open(page, '/');
		// Once the app has settled, the other tabs' data is fetched ahead, in one request.
		await expect.poll(() => warmed.includes('/data'), { timeout: 20_000 }).toBe(true);
		await page.waitForLoadState('networkidle');

		// From now on the server takes four seconds to answer. Each tab still opens straight away,
		// whole (no placeholders), from the phone's copy, and updates when the answer comes.
		await page.route('**/data?**', async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 4_000));
			await route.continue().catch(() => {});
		});
		warmed.length = 0;
		const tabs = [
			{
				name: 'Plans',
				url: /\/plans/,
				loading: 'Loading plans',
				content: '[data-page] a[href^="/plans/"]:not([href="/plans/new"])'
			},
			{ name: 'Lists', url: /\/lists$/, loading: 'Loading lists', content: '#my-lists' },
			{ name: 'Money', url: /\/money/, loading: 'Loading money', content: '.group-card' },
			{ name: 'Home', url: /\/home/, loading: 'Loading home', content: 'article.note' },
			{ name: 'Today', url: /\/$/, loading: 'Loading today', content: '.coming-up' }
		];
		for (const tab of tabs) {
			const tapped = Date.now();
			await page.locator('nav').getByRole('link', { name: tab.name }).click();
			await expect(page).toHaveURL(tab.url, { timeout: 1_500 });
			await expect(page.locator(tab.content).first()).toBeVisible({ timeout: 1_500 });
			expect(Date.now() - tapped).toBeLessThan(2_000);
			await expect(page.getByRole('status', { name: tab.loading })).toHaveCount(0);
		}

		// Lists | Tasks too.
		await page.locator('nav').getByRole('link', { name: 'Lists' }).click();
		await page.locator('[data-page]').getByRole('link', { name: 'Tasks', exact: true }).click();
		await expect(page).toHaveURL(/\/lists\/tasks/, { timeout: 1_500 });
		await expect(page.locator('.task-row').first()).toBeVisible({ timeout: 1_500 });
		// And none of it asked the server for page data: nothing to hold a tab change up. (A build
		// knows the tabs' +page.server.ts files only hold actions; dev mode asks anyway.)
		if (process.env.E2E_WORKER) {
			expect(warmed.filter((path) => path.endsWith('__data.json'))).toEqual([]);
		}
		await page.unrouteAll({ behavior: 'ignoreErrors' });
		expect(errors).toEqual([]);
	});
});

test('Friends and postcards: profile, friends, a friend link, a postcard and a reply', async ({
	page,
	context
}) => {
	const errors = watchErrors(page);
	// Your face, top right on the Home tab, opens the You sheet; your card there, You & friends.
	await (await openYou(page)).getByRole('link', { name: /^You & friends/ }).click();
	await expect(page).toHaveURL(/\/profile$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('You & friends');
	await expect(page.locator('.friend', { hasText: 'Sam' })).toContainText('The Terrace');

	// Edit profile: what others see, the public answers included, shown on your card.
	await page.getByRole('link', { name: 'Edit profile' }).click();
	await expect(page.getByLabel('Nickname')).toBeVisible();
	await expect(page.getByLabel('First name')).toHaveCount(0); // private: under Details
	await expect(page.getByLabel('Pronouns')).toHaveCount(0);
	await page.getByLabel('About you').fill(`Waters plants ${run}`);
	await page.getByLabel('Known for').fill(`Lasagne ${run}`);
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page).toHaveURL(/\/profile$/);
	await expect(page.locator('.profile-header')).toContainText(`Waters plants ${run}`);
	await expect(page.locator('.public-fields')).toContainText(`Lasagne ${run}`);

	// A friend link: shown once, listed until it's used or cancelled.
	await page.getByRole('button', { name: 'Make a friend link' }).click();
	const field = page.getByLabel('Friend link', { exact: true });
	await expect(field).toHaveValue(/\/friend\/[\w-]{32}$/);
	const link = await field.inputValue();
	const other = await context.newPage();
	await open(other, new URL(link).pathname);
	await expect(other.getByRole('heading', { level: 1 })).toHaveText('This is your friend link');
	// Links waiting to be opened are under Manage friends.
	await page.getByRole('link', { name: /Manage friends/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Manage friends');
	await page.getByRole('button', { name: 'Cancel' }).first().click();
	await expect(page.getByText('Links waiting to be opened')).toHaveCount(0);
	await open(other, new URL(link).pathname);
	await expect(other.getByRole('heading', { level: 1 })).toHaveText('This friend link has run out');

	// A friend's page, and a postcard to their home.
	await open(page, '/profile');
	await page.locator('.friend', { hasText: 'Sam' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sam');
	await expect(page.locator('.profile-header')).toContainText('Fig tree custodian');
	await page.getByRole('link', { name: 'Send a postcard' }).click();
	await expect(page.locator('select[name="to"]')).toHaveValue('sample-sam');
	// A photo and a few lines, through the same composer as a feed post.
	await page.locator('input[type="file"]').setInputFiles({
		name: 'figs.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
			'base64'
		)
	});
	await expect(page.locator('.preview img')).toBeVisible();
	await page.getByLabel('Message').fill(`Wish you were here ${run}`);
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	await expect(page).toHaveURL(/\/profile\/sample-sam\?sent/);
	await expect(page.getByRole('status')).toContainText('Postcard sent');
	// It's in the postcards between you, and opens as yours, with Take it back.
	const sent = page.locator('.postcard-list .grouped-row', {
		hasText: `Wish you were here ${run}`
	});
	await expect(sent).toContainText('To Sam');
	await sent.click();
	await expect(page.locator('.postcard')).toContainText('Your postcard to Sam');
	await expect(page.getByRole('button', { name: 'Take it back' })).toBeVisible();

	// Sam's postcard to this home sits in the feed: react on the card, reply on its page.
	await open(page, '/');
	const postcard = page.locator('.postcard', { hasText: 'The figs are finally ripe' });
	if (await postcard.count()) {
		await expect(postcard).toContainText('Postcard from Sam');
		const love = postcard.getByRole('button', { name: /^Love/ });
		const pressed = await love.getAttribute('aria-pressed');
		await love.click();
		await expect(love).toHaveAttribute('aria-pressed', pressed === 'true' ? 'false' : 'true');
		await postcard.locator('.open').click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Postcard');
		await expect(page.getByRole('link', { name: 'Send one back' })).toHaveAttribute(
			'href',
			'/postcards/new?to=sample-sam'
		);
		await page.locator('textarea#reply').fill(`Count me in ${run}`);
		await page.getByRole('button', { name: 'Send', exact: true }).click();
		await expect(page.locator('.reply', { hasText: `Count me in ${run}` })).toContainText('You');
		await page.getByRole('button', { name: 'Take it down' }).click();
		await page.getByRole('button', { name: 'Tap again to take it down' }).click();
		await expect(page).toHaveURL(/\/$/);
	}
	expect(errors).toEqual([]);
});

test('House-sitter link: pick what to share, open it signed out, stop it', async ({
	page,
	browser
}) => {
	const errors = watchErrors(page);
	await (await openYou(page)).getByRole('link', { name: 'House-sitter link' }).click();
	await page.getByLabel('Who it’s for').fill(`Sam ${run}`);
	await page.getByLabel('A message for them').fill('Feed Pickles twice a day.');
	await page.locator('.switch-row', { hasText: 'Wifi' }).click();
	await expect(page.getByRole('switch', { name: /Wifi/ })).toBeChecked();
	await page.getByRole('button', { name: 'Make a sitter link' }).click();
	const field = page.getByLabel('House-sitter link', { exact: true });
	await expect(field).toHaveValue(/\/sitter\/[\w-]{32}$/);
	const link = new URL(await field.inputValue()).pathname;
	await expect(page.locator('.grouped-row', { hasText: `Sam ${run}` })).toContainText('1 note');

	// A stranger's browser: no cookies, no account.
	const sitterContext = await browser.newContext();
	const sitter = await sitterContext.newPage();
	await open(sitter, link);
	await expect(sitter.getByRole('heading', { level: 1 })).toContainText('Looking after');
	await expect(sitter.getByText('Feed Pickles twice a day.')).toBeVisible();
	await expect(sitter.locator('.wifi, [class*="wifi"]').first()).toBeVisible();
	// Only what was picked: no money, no other notes.
	await expect(sitter.getByText('Plumber')).toHaveCount(0);
	await expect(sitter.getByText(/owes|\$\d/)).toHaveCount(0);
	await expect(sitter.locator('nav[aria-label="Main"]')).toHaveCount(0);

	// Stopped, it ends at once.
	await page
		.locator('.grouped-row', { hasText: `Sam ${run}` })
		.getByRole('button', { name: 'Stop' })
		.click();
	await expect(page.locator('.grouped-row', { hasText: `Sam ${run}` })).toHaveCount(0);
	await open(sitter, link);
	await expect(sitter.getByRole('heading', { level: 1 })).toHaveText('This link has ended');
	await sitterContext.close();
	expect(errors).toEqual([]);
});

test('Calendars: events from Apple Calendar show their calendar, and one day of a series can be changed', async ({
	page
}) => {
	const errors = watchErrors(page);
	// One event: edited and shared like any plan.
	await open(page, '/plans/sample-plan-calendar-single');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Haircut');
	await expect(page.locator('.from-calendar')).toHaveText('Chris & Brenton');
	// It was changed here and in Calendar, and Calendar's was newer: it says so, quietly.
	await expect(page.locator('.calendar-note')).toContainText('Calendar’s change was newer');
	await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Invite friends' })).toBeVisible();

	// An Only me event: editable, never shared with friends' homes.
	await open(page, '/plans/sample-plan-calendar-private');
	await expect(page.locator('.from-calendar')).toHaveText('Work · Only you');
	await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Invite friends' })).toHaveCount(0);

	// One day of a series: changed or deleted on its own, never shared.
	await open(page, '/plans/sample-plan-calendar');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pilates');
	await expect(page.locator('.from-calendar')).toHaveText('Chris & Brenton · Repeats');
	await expect(page.getByRole('heading', { name: 'Invite friends' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(page).toHaveURL(/\/plans\/sample-plan-calendar\/edit$/);
	await expect(page.getByText('changes here are just for this day')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Delete this day' })).toBeVisible();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page).toHaveURL(/\/plans\/sample-plan-calendar$/);

	// Preferences › Calendars (off on sample data).
	await open(page, '/profile/preferences');
	await page.getByRole('link', { name: 'Apple Calendar' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Calendars');
	await expect(page.getByText('Calendar sync is off on sample data.')).toBeVisible();
	expect(errors).toEqual([]);
});

test('Plans calendar: the day you picked is still picked when you come back from a plan', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/plans?view=calendar');
	// A day with a plan on it, not today.
	const day = page.locator('button.day:not(.today):not(.outside)[aria-label*="plan"]').first();
	const name = (await day.getAttribute('aria-label'))!;
	await day.click();
	const picked = page.getByRole('button', { name, exact: true });
	await expect(picked).toHaveAttribute('aria-pressed', 'true');
	await expect(page).toHaveURL(/[?&]day=\d{4}-\d{2}-\d{2}/);

	// Into one of its plans, and back with the Plans link.
	await page.locator('.calendar a[href^="/plans/"]').first().click();
	await expect(page).toHaveURL(/\/plans\/[^/?]+$/);
	await page.locator('a.back-link', { hasText: 'Plans' }).click();
	await expect(picked).toHaveAttribute('aria-pressed', 'true');
	expect(errors).toEqual([]);
});

test('Plan invites: answer for yourself, see who is going, invite a friend, add someone you went with', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/plans');
	const invite = page.locator('a', { hasText: 'Long lunch at The Terrace' }).first();
	await expect(invite).toContainText('Sam invited you');

	// Another home's plan: no Edit, and your answer is yours alone.
	await invite.click();
	await expect(page.getByText('Sam invited your home')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
	const going = page.getByRole('button', { name: 'Going', exact: true });
	if ((await going.getAttribute('aria-pressed')) === 'true') await going.click(); // a rerun
	await going.click();
	await expect(going).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.summary-line').first()).toContainText('you are going');
	await expect(page.locator('.guest', { hasText: 'Chris' })).toContainText('Hasn’t replied');

	// Your own plan: invite a friend, and their home turns up on the guest list.
	await open(page, '/plans');
	await page.locator('a', { hasText: 'Saturday markets' }).first().click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Saturday markets');
	// Its spot came from OpenStreetMap, which asks to be credited.
	await expect(page.getByRole('link', { name: 'OpenStreetMap contributors' })).toBeVisible();
	const inviteSam = page.locator('.grouped-row', { hasText: 'The Terrace' }).getByRole('button', {
		name: 'Invite'
	});
	if (await inviteSam.count()) await inviteSam.click();
	await expect(page.locator('.home-title', { hasText: 'The Terrace' })).toBeVisible();
	await expect(page.locator('.guest', { hasText: 'Brenton (you)' })).toContainText('Going');

	// A plan you went to together: add Alex as a friend without a link.
	await open(page, '/plans/sample-plan-trivia');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trivia night');
	const alex = page.locator('.guest', { hasText: 'Alex' });
	// Not a friend yet: their name opens their public profile.
	if (await alex.getByRole('button', { name: 'Add friend' }).count()) {
		await alex.locator('.guest-link').click();
		await expect(page).toHaveURL(/\/people\/sample-alex$/);
		await expect(page.locator('.public-fields')).toContainText('Pub trivia');
		await expect(
			page.getByRole('button', { name: /Send friend request|Cancel request|Accept/ })
		).toBeVisible();
		await page.goBack();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trivia night');
	}
	const add = alex.getByRole('button', { name: 'Add friend' });
	if (await add.count()) {
		await add.click();
		await expect(page.getByRole('status')).toContainText('You’re friends now');
		await open(page, '/profile');
		await expect(page.locator('.friend', { hasText: 'Alex' })).toBeVisible();
	}
	expect(errors).toEqual([]);
});

test('You & friends: Edit profile, Preferences, Details and account, and old links', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/profile');
	await expect(page.getByRole('link', { name: 'Edit details' })).toHaveCount(0);

	// Preferences: Appearance, which saves as you tap.
	await page.getByRole('link', { name: /Preferences/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Preferences');
	await expect(page.getByRole('radiogroup', { name: 'Light or dark' })).toBeVisible();
	await page.getByRole('link', { name: 'You & friends' }).click();

	// Details and account: the private half saves without touching the nickname.
	await page.getByRole('link', { name: /Details and account/ }).click();
	await expect(page.getByLabel('Nickname')).toHaveCount(0);
	await page.getByLabel('Pronouns').fill('he/him');
	await page.getByLabel('Date of birth').fill('1990-05-14');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page).toHaveURL(/\/profile$/);
	const nickname = await page
		.locator('.profile-header h1, .profile-header .name')
		.first()
		.textContent();
	expect(nickname?.trim()).toBeTruthy();
	// Pronouns are private: not on your card.
	await expect(page.locator('.profile-header')).not.toContainText('he/him');
	await page.getByRole('link', { name: /Details and account/ }).click();
	await expect(page.getByLabel('Pronouns')).toHaveValue('he/him');

	// Old addresses land on the new pages.
	await open(page, '/home/profile');
	await expect(page).toHaveURL(/\/profile\/details$/);
	await open(page, '/profile/public');
	await expect(page).toHaveURL(/\/profile\/edit$/);
	expect(errors).toEqual([]);
});

test('Delete my account: from the You sheet, says what goes and stays, and asks for a password', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/home');
	await page.getByRole('button', { name: /^You/ }).click();
	await page.getByRole('link', { name: 'Delete my account' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Delete my account');
	await expect(page.getByText(/without your name/)).toBeVisible();
	await expect(page.getByText(/under “Former housemate”/)).toBeVisible();

	// Nothing happens without the password.
	const button = page.getByRole('button', { name: 'Delete my account for good' });
	await button.click();
	await expect(page).toHaveURL(/\/account\/delete/);
	await page.getByLabel('Your password').fill('sample password');
	await button.click();
	await expect(page).toHaveURL(/\/welcome\?deleted/);
	await expect(page.getByText('Your account is deleted.')).toBeVisible();

	// Sample data: everyone's still here.
	await open(page, '/profile/details');
	await expect(page.getByRole('link', { name: 'Delete my account' })).toBeVisible();
	expect(errors).toEqual([]);
});

test('Display preferences: glow, steady placeholders, summary, cards shown and a list', async ({
	page
}) => {
	const errors = watchErrors(page);
	const reset = () =>
		page.request.post('/account/display', { data: { prefs: {} } }).then((r) => r.ok());
	expect(await reset()).toBe(true);

	// As designed until you change something.
	await open(page, '/');
	await expect(page.locator('html')).toHaveAttribute('data-glow', 'full');
	await expect(page.locator('.week')).toHaveCount(1);
	const allCards = await page
		.locator(
			'.coming-up .slide:not(.slide-more):not(:has(.letterbox-card, .baoyu-card, .picnic-card, .goal-card))'
		)
		.count();
	expect(allCards).toBeGreaterThan(3);

	// Each change shows at once, without a reload.
	await open(page, '/profile/preferences');
	// Taps where a person would: the row of a switch, the segment of a choice.
	const row = (name: string) => page.locator('.switch-row', { hasText: name });
	const segment = (name: string) => page.locator('.segmented label', { hasText: name });
	await row('Reduce glow effects').click();
	await expect(page.locator('html')).toHaveAttribute('data-glow', 'low');
	await row('Steady placeholders').click();
	await row('Daily summary').click();
	await expect(page.getByRole('switch', { name: 'Daily summary' })).not.toBeChecked();
	await segment('3').click();
	await expect(page.getByRole('radio', { name: '3', exact: true })).toBeChecked();
	await page.locator('.tab-bar a', { hasText: 'Today' }).first().click();
	await expect(page.locator('.week')).toHaveCount(0);
	await expect(
		page.locator(
			'.coming-up .slide:not(.slide-more):not(:has(.letterbox-card, .baoyu-card, .picnic-card, .goal-card))'
		)
	).toHaveCount(3);
	const more = page.getByRole('button', { name: `Show ${allCards - 3} more` });
	await expect(more).toBeVisible();

	// Nothing is lost: Show N more brings back every card, in the same order.
	await more.click();
	await expect(
		page.locator(
			'.coming-up .slide:not(.slide-more):not(:has(.letterbox-card, .baoyu-card, .picnic-card, .goal-card))'
		)
	).toHaveCount(allCards);

	// The compact list: the same items and their ticks; it stays after a full reload.
	await open(page, '/profile/preferences');
	await page.locator('.segmented label', { hasText: 'List' }).click();
	await page.waitForTimeout(800); // the save waits a moment for more taps
	await open(page, '/');
	await expect(page.locator('html')).toHaveAttribute('data-glow', 'low');
	await expect(page.locator('.coming-list > li')).toHaveCount(3);
	await expect(page.locator('.coming-list')).toContainText('Put the bins out');
	await expect(page.getByRole('button', { name: /Tick off Put the bins out/ })).toBeVisible();
	await page.getByRole('button', { name: /^Show \d+ more$/ }).click();
	await expect(page.locator('.coming-list > li')).toHaveCount(allCards);

	// Steady placeholders: the hint on a new plan stays put.
	await open(page, '/plans/new');
	const reel = page.locator('.placeholder-reel').first();
	const before = await reel.textContent();
	await page.waitForTimeout(4500);
	expect(await reel.textContent()).toBe(before);

	expect(await reset()).toBe(true);
	expect(errors).toEqual([]);
});

test('Shop for dinners: the week’s dinners, merged, onto Shopping', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/lists');
	await page.getByRole('link', { name: /Shop for this week’s dinners/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shop for dinners');

	// Both sample dinners, ticked; garlic is needed by both, so it's one line.
	await expect(page.locator('input[name="dinner"]:checked')).toHaveCount(2);
	const garlic = page.locator('.tick-row', { hasText: 'Garlic' });
	await expect(garlic).toHaveCount(1);
	await expect(garlic).toContainText('For 2 dinners');
	// To taste and pantry things start unticked, in their own group.
	await expect(page.locator('#got-heading')).toBeVisible();
	await expect(page.locator('.tick-row', { hasText: 'Salt' }).locator('input')).not.toBeChecked();

	// Untick a dinner and its things leave the list.
	const before = await page.locator('input[name="need"]').count();
	await page.locator('.tick-row', { hasText: 'Lemon and herb' }).click();
	await expect(page.locator('input[name="need"]')).not.toHaveCount(before);
	await page.locator('.tick-row', { hasText: 'Lemon and herb' }).click();
	await expect(page.locator('input[name="need"]')).toHaveCount(before);

	// Add: everything ticked goes on Shopping, and you land on it.
	const add = page.locator('.shop-act');
	const count = Number((await add.textContent())?.match(/\d+/)?.[0]);
	expect(count).toBeGreaterThan(5);
	await add.click();
	await expect(page).toHaveURL(/\/lists\/(?!dinners)/);
	await expect(page.getByText(/Garlic · /)).toBeVisible();

	// Back again: what's now on the list starts unticked, as already on Shopping.
	await open(page, '/lists/dinners');
	await expect(page.locator('.tick-row', { hasText: 'Garlic' })).toContainText(
		'Already on Shopping'
	);
	expect(errors).toEqual([]);
});

test('Recurring bills: repeat an expense, see it under Repeats, pause and stop it', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/money/sample-group-place/expenses/new');
	await page.locator('#expense-amount').fill('24.99');
	await page.locator('input[name="description"]').fill(`Streaming ${run}`);
	// Repeats are behind their chip, with the category and the day.
	await expect(page.locator('label[for="expense-pick-date"]')).toContainText('Today');
	await page.locator('label[for="expense-pick-repeat"]').click();
	await page.locator('label.choice-pill', { hasText: 'Monthly' }).click();
	await expect(page.getByText(/Adds itself every month from this date/)).toBeVisible();
	await page.locator('.expense-form button.button-primary').click();
	await expect(page).toHaveURL(/\/money\/sample-group-place$/);

	const bill = page.locator('.repeats .grouped-row', { hasText: `Streaming ${run}` });
	await expect(bill).toContainText('Monthly · next');
	await expect(bill).toContainText('$24.99');
	// This month's is in the activity, marked as a recurring bill.
	await expect(
		page.locator('.row', { hasText: `Streaming ${run}` }).getByLabel('Recurring bill')
	).toBeVisible();

	await bill.click();
	await page.getByRole('button', { name: 'Pause' }).click();
	await expect(page.getByText(/Paused\. It won’t add itself/)).toBeVisible();
	await page.getByRole('button', { name: 'Resume' }).click();
	await expect(page.getByText(/Monthly\. Next on/)).toBeVisible();
	// Two taps, like every delete.
	await page.getByRole('button', { name: 'Stop repeating' }).click();
	await page.getByRole('button', { name: 'Tap again to stop it' }).click();
	await expect(page).toHaveURL(/\/money\/sample-group-place$/);
	await expect(page.locator('.repeats .grouped-row', { hasText: `Streaming ${run}` })).toHaveCount(
		0
	);
	expect(errors).toEqual([]);
});

test('Settle-up nudge and the snow globe, from Preferences', async ({ page }) => {
	const errors = watchErrors(page);
	expect((await page.request.post('/account/display', { data: { prefs: {} } })).ok()).toBe(true);

	// Off by default: no nudge, even when you owe something.
	await open(page, '/');
	await expect(page.locator('.nudge')).toHaveCount(0);

	// Snow globe: switching it on shows a few seconds of snow, with a Shake button.
	await open(page, '/profile/preferences');
	await page.locator('.switch-row', { hasText: 'Snow globe' }).click();
	await expect(page.locator('canvas.snow')).toHaveCount(1);
	await page.getByRole('button', { name: /Shake it/ }).click();
	await page.locator('.switch-row', { hasText: 'Snow globe' }).click();
	await expect(page.locator('canvas.snow')).toHaveCount(0);

	if (!SKINNY_DIP_READY) {
		// Skinny dip: shown under the snow globe, but not out yet: its switch is off and can't be
		// pressed, and the water never shows, even for someone who switched it on before.
		const dip = page.locator('.switch-row', { hasText: /^\s*Skinny dip/ });
		await expect(dip).toContainText('Coming soon');
		await expect(dip.getByRole('switch')).toBeDisabled();
		await expect(dip.getByRole('switch')).not.toBeChecked();
		expect(
			(await page.request.post('/account/display', { data: { prefs: { poolLight: true } } })).ok()
		).toBe(true);
		await open(page, '/profile/preferences');
		await expect(page.locator('canvas.pool')).toHaveCount(0);
		await expect(page.locator('html')).not.toHaveAttribute('data-pool');
		await expect(page.getByLabel(/^Speed/)).toHaveCount(0);
		expect((await page.request.post('/account/display', { data: { prefs: {} } })).ok()).toBe(true);
		await open(page, '/profile/preferences');
	}

	// Choosing a nudge amount saves; Today shows it once you're that far behind.
	await page.locator('.segmented label', { hasText: /^\s*\$50\s*$/ }).click();
	await expect(page.getByRole('radio', { name: '$50', exact: true })).toBeChecked();
	await page.waitForTimeout(800);
	await open(page, '/');
	const nudge = page.locator('.nudge');
	if (await nudge.count()) {
		await expect(nudge).toContainText('behind');
		await nudge.getByRole('button', { name: 'Not now' }).click();
		await expect(nudge).toHaveCount(0);
	}

	expect((await page.request.post('/account/display', { data: { prefs: {} } })).ok()).toBe(true);
	expect(errors).toEqual([]);
});

test('Skinny dip: the pool light, its settings, and the snow pausing under it', async ({
	page
}) => {
	test.skip(!SKINNY_DIP_READY, 'Skinny dip is coming soon');
	// The water is drawn without a graphics card here, which on GitHub can take over 30 seconds.
	test.slow();
	const errors = watchErrors(page);
	expect((await page.request.post('/account/display', { data: { prefs: {} } })).ok()).toBe(true);
	await open(page, '/profile/preferences');

	// The snow pauses underneath rather than animate unseen.
	await page.locator('.switch-row', { hasText: 'Snow globe' }).click();
	await expect(page.locator('canvas.snow')).toHaveCount(1);
	await page.locator('.switch-row', { hasText: /^\s*Skinny dip/ }).click();
	await expect(page.locator('canvas.snow')).toHaveCount(0);
	await expect(page.getByText('Paused while Skinny dip is on.')).toBeVisible();
	await page.locator('.switch-row', { hasText: /^\s*Skinny dip/ }).click();
	await expect(page.locator('canvas.snow')).toHaveCount(1);
	await page.locator('.switch-row', { hasText: 'Snow globe' }).click();
	await expect(page.locator('canvas.snow')).toHaveCount(0);

	// Skinny dip: on any time of year. Switching it on brings the water in behind the page and
	// shows its light and sliders; a tap anywhere sends out a ripple; the settings keep; switching
	// it off takes it all away again.
	const pool = page.locator('canvas.pool');
	await page.locator('.switch-row', { hasText: /^\s*Skinny dip/ }).click();
	await expect(pool).toHaveCount(1);
	await expect(pool).toHaveCSS('opacity', '1');
	// The page dresses for the water: frostier cards, and no bottom edge fade.
	await expect(page.locator('html')).toHaveAttribute('data-pool', '');
	await expect(page.locator('.edge-fade.bottom')).toBeHidden();
	await page.evaluate(() =>
		document.dispatchEvent(new PointerEvent('pointerdown', { clientX: 40, clientY: 400 }))
	);
	const ripples = await page.evaluate(
		() => (window as unknown as { __pool?: { stats: { ripples: number } } }).__pool?.stats.ripples
	);
	// The development hook (not in a production build) shows the ripple went in.
	if (ripples !== undefined) expect(ripples).toBeGreaterThan(0);
	// Reduce Motion changing while it's on: a still frame, then moving water again, never a dead one.
	for (const reducedMotion of ['reduce', 'no-preference'] as const) {
		await page.emulateMedia({ reducedMotion });
		await expect(pool).toHaveCSS('opacity', '1');
		await expect
			.poll(() =>
				pool.evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl')?.isContextLost())
			)
			.toBe(false);
		await expect(pool).not.toHaveClass(/unavailable/);
	}

	await page.locator('.segmented label', { hasText: 'Night' }).click();
	await page.getByLabel(/^Speed/).fill('1.5');
	await expect(page.locator('output[for="poolSpeed"]')).toHaveText('1.5×');
	await expect(page.getByRole('button', { name: 'Back to as designed' })).toBeVisible();
	await page.waitForTimeout(800);
	await open(page, '/profile/preferences');
	await expect(page.getByRole('radio', { name: 'Night' })).toBeChecked();
	// Baoyu's table covers the screen, so the water stops there and is back afterwards.
	await open(page, '/games/baoyu');
	await expect(pool).toHaveCount(0);
	await open(page, '/profile/preferences');
	await expect(pool).toHaveCount(1);
	await expect(page.getByLabel(/^Speed/)).toHaveValue('1.5');
	await page.getByRole('button', { name: 'Back to as designed' }).click();
	await expect(page.getByLabel(/^Speed/)).toHaveValue('1');
	await expect(page.getByRole('radio', { name: 'Time of day' })).toBeChecked();
	await page.locator('.switch-row', { hasText: /^\s*Skinny dip/ }).click();
	await expect(pool).toHaveCount(0);
	await expect(page.getByLabel(/^Speed/)).toHaveCount(0);
	await expect(page.locator('html')).not.toHaveAttribute('data-pool');

	expect((await page.request.post('/account/display', { data: { prefs: {} } })).ok()).toBe(true);
	expect(errors).toEqual([]);
});

test('Friend requests: a dot on Home, accept one, send by code, send from a profile, cancel', async ({
	page
}) => {
	const errors = watchErrors(page);

	// Jo asked to be friends: a dot on the Home tab, and the request at the top of your profile.
	await open(page, '/home');
	const jo = page.locator('.request', { hasText: 'Jo' });
	if (await page.getByRole('button', { name: /friend request/ }).count()) {
		await (await openYou(page)).getByRole('link', { name: /^You & friends/ }).click();
		await expect(jo).toContainText('The Terrace');
		await jo.getByRole('button', { name: 'Accept' }).click();
		await expect(page.locator('.friend', { hasText: 'Jo' })).toBeVisible();
		await open(page, '/home');
		await expect(page.getByRole('button', { name: /friend request/ })).toHaveCount(0);
	}

	// Their code, typed loosely: lower case, no dash.
	await open(page, '/profile');
	await expect(page.locator('.code')).toHaveText(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
	await page.getByLabel('Their friend code').fill('nope');
	await page.getByRole('button', { name: 'Send request' }).click();
	await expect(page.getByRole('alert')).toContainText('six letters and numbers');
	await page.getByLabel('Their friend code').fill('alx7kp');
	await page.getByRole('button', { name: 'Send request' }).click();
	// Alex may be a friend already (the plan invites journey can add him): then it says so.
	const status = page.getByRole('status');
	await expect(status).toContainText(/Request sent to Alex|You and Alex are friends now/);
	if ((await status.textContent())?.includes('Request sent')) {
		// Requests you've sent are under Manage friends.
		await page.getByRole('link', { name: /Manage friends/ }).click();
		const sent = page.locator('.grouped-row', { hasText: 'Waiting for them to answer' });
		await expect(sent).toContainText('Alex');
		await sent.getByRole('button', { name: 'Cancel' }).click();
		await expect(sent).toHaveCount(0);

		// From Alex's public profile: send, then cancel.
		await open(page, '/people/sample-alex');
		await page.getByRole('button', { name: 'Send friend request' }).click();
		await expect(
			page.getByText('Request sent. You’ll be friends once Alex accepts.')
		).toBeVisible();
		await page.getByRole('button', { name: 'Cancel request' }).click();
		await expect(page.getByRole('button', { name: 'Send friend request' })).toBeVisible();
	}

	// A new code replaces the old one.
	await open(page, '/profile');
	const before = await page.locator('.code').textContent();
	await page.getByRole('button', { name: 'New code' }).click();
	await expect(page.locator('.code')).not.toHaveText(before ?? '');
	expect(errors).toEqual([]);
});

test('Recipe photos: add one to a library recipe, see it on its shelf, then remove it', async ({
	page
}) => {
	const errors = watchErrors(page);
	const photo = {
		name: 'dish.jpg',
		mimeType: 'image/jpeg',
		buffer: Buffer.from(
			'/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDWooor5U9oKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD/2Q==',
			'base64'
		)
	};
	// Thai green curry is on the sample Keen to try shelf, where tiles show their photos.
	await open(page, '/dinner/recipe_031');
	await expect(page.locator('.hero')).toHaveCount(0);
	// The camera button opens the phone's own picker; the photo saves as soon as it's picked,
	// with a small copy beside it for the list's thumbnail (src/lib/photo-sizes.ts).
	await recordFormFields(page);
	await page.locator('.page-header .trailing input[type="file"]').setInputFiles(photo);
	await expect.poll(() => sentFields(page)).toContainEqual(['photo', 'photoSmall']);
	await expect(page.locator('.hero img')).toBeVisible();

	await open(page, '/dinner');
	const tile = page.locator('.tile[href="/dinner/recipe_031"]');
	await expect(tile.locator('img')).toBeVisible();

	await tile.click();
	await page.getByRole('button', { name: 'Photo', exact: true }).click();
	await page.getByRole('button', { name: 'Remove photo' }).click();
	await page.getByRole('button', { name: 'Tap again to remove it' }).click();
	await expect(page.locator('.hero')).toHaveCount(0);
	expect(errors).toEqual([]);
});

/** Deletes the plan at a plan page's address, from its edit page. */
async function deletePlanAt(page: Page, planUrl: string) {
	await open(page, `${new URL(planUrl).pathname}/edit`);
	await page.getByRole('button', { name: 'Delete plan' }).click();
	await page.getByRole('button', { name: 'Tap again to delete' }).click();
	await expect(page).toHaveURL(/\/plans$/);
}

test('Plan extras: the vibe suggests itself, the screen wears it, and a link comes along', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/plans/new');
	const title = `Anniversary dinner ${run}`;
	await page.locator('#plan-title').fill(title);
	// The name gives it away: a date night, picked for you and shown before you save.
	await expect(page.locator('.vibe-chosen')).toContainText('Date night');
	await expect(page.locator('.suggested')).toHaveText('Picked from “anniversary”');
	await expect(page.locator('html')).toHaveAttribute('data-vibe', 'date');
	// Picking one yourself stops the guessing.
	await page.locator('.vibe-chosen').click();
	await page.locator('.vibe-option', { hasText: 'Celebrate' }).click();
	await page.locator('#plan-title').fill(`Anniversary drinks ${run}`);
	await expect(page.getByRole('radio', { name: 'Celebrate' })).toBeChecked();
	await page.locator('label[for="plan-add-link"]').click();
	await page.locator('input[name="link"]').fill('example.com/booking');
	// Late tonight, so it isn't over (and without weather) whatever time this runs.
	await page.locator('input[name="startTime"]').fill('23:59');
	await page.getByRole('button', { name: 'Lock it in' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Anniversary drinks ${run}`);
	await expect(page.locator('html')).toHaveAttribute('data-vibe', 'celebrate');
	await expect(page.locator('.days-away')).toContainText('Celebrate');
	await expect(page.locator('.link-card')).toHaveAttribute('href', 'https://example.com/booking');
	// Today's plan is within the week, so its weather shows.
	await expect(page.locator('.weather')).toContainText('°');

	// Leaving takes the vibe with it.
	const planUrl = page.url();
	await page.locator('.page-header .back-link').click();
	await expect(page).toHaveURL(/\/plans$/);
	await expect(page.locator('html')).not.toHaveAttribute('data-vibe', /.+/);

	// Tidy up: sample data is shared by every journey.
	await deletePlanAt(page, planUrl);
	expect(errors).toEqual([]);
});

test('Places: look one up, add it, and the plan gets its buttons, hours and a ticket', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/plans/new');
	const title = `Oysters ${run}`;
	await page.locator('#plan-title').fill(title);
	await page.locator('input[name="startTime"]').fill('21:00');
	await page.locator('label[for="plan-add-where"]').click();
	await page.locator('input[name="location"]').fill('The Oyster Room');
	await page.getByRole('button', { name: 'Look it up' }).click();
	// Found, but nothing goes on the plan until you say so.
	const found = page.locator('.found');
	await expect(found).toContainText('12 Crown St, Surry Hills');
	await expect(found).toContainText('Phone, menu and hours found');
	await expect(found).toContainText('From example.com');
	await found.getByRole('button', { name: 'Add to plan' }).click();
	await expect(page.locator('.added')).toContainText('The Oyster Room');
	await page.getByRole('button', { name: 'Lock it in' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
	const planUrl = page.url();
	// Only the buttons this place has, opening Google Maps and the phone.
	await expect(page.locator('a[href*="google.com/maps/dir/"]')).toHaveCount(1);
	await expect(page.locator('.action', { hasText: 'Call' })).toHaveAttribute(
		'href',
		'tel:0290001234'
	);
	await expect(page.locator('.action', { hasText: 'Menu' })).toBeVisible();
	await expect(page.locator('.place')).toContainText('The Oyster Room');
	await expect(page.locator('.place-address')).toHaveAttribute('href', /google\.com\/maps\/search/);
	await expect(page.locator('.place-source')).toHaveText('Found on example.com');

	// A ticket kept with it, shown full size at the door.
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
		'base64'
	);
	await page
		.locator('input[name="ticket"]')
		.setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
	await page.locator('.action', { hasText: 'Ticket' }).click();
	const sheet = page.locator('dialog.sheet');
	await expect(sheet.locator('img')).toBeVisible();
	await sheet.getByRole('button', { name: 'Take the ticket off' }).click();
	await expect(page.locator('.action', { hasText: 'Ticket' })).toHaveCount(0);

	// Another plan at the same time gets a heads-up under the time.
	await open(page, '/plans/new');
	await page.locator('input[name="startTime"]').fill('21:30');
	await expect(page.locator('.clash')).toContainText(`Same time as “${title}”, 9:00 pm`);

	// A reply reminder made from an invite shows on its plan.
	await open(page, '/plans/sample-plan-invite');
	await expect(page.locator('.plan-tasks')).toContainText('Reply about Long lunch at The Terrace');

	await deletePlanAt(page, planUrl);
	expect(errors).toEqual([]);
});

test('Who’s bringing what: claim something, take it back, add to the list', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/plans/sample-plan-invite');
	const bring = page.locator('.bring');
	await expect(bring).toContainText('3 of 5 sorted');
	const salad = bring.locator('.row', { hasText: 'A salad' });
	await salad.getByRole('button', { name: 'I’ll bring it' }).click();
	await expect(salad.locator('.who')).toContainText('You');
	await expect(bring).toContainText('4 of 5 sorted');
	// Someone else's claim isn't yours to undo.
	await expect(bring.locator('.row', { hasText: 'Ice' }).locator('.who')).toBeDisabled();
	await salad.locator('.who').click();
	await expect(salad.getByRole('button', { name: 'I’ll bring it' })).toBeVisible();

	const thing = `Ice cream ${run}`;
	await bring.getByLabel('Something to bring').fill(thing);
	await bring.getByRole('button', { name: 'Add' }).click();
	const added = bring.locator('.row', { hasText: thing });
	await expect(added).toBeVisible();
	await added.getByRole('button', { name: `Take ${thing} off the list` }).click();
	await expect(added).toHaveCount(0);

	// Two saves at once, the first one's answer coming back last: it was read before the second
	// went in, and mustn't take what that one added off the screen.
	let answerLate = () => {};
	const late = new Promise<void>((resolve) => (answerLate = resolve));
	await page.route(/bringClaim/, async (route) => {
		const response = await route.fetch();
		await late;
		await route.fulfill({ response });
	});
	const read = page.waitForRequest(/bringClaim/);
	await salad.getByRole('button', { name: 'I’ll bring it' }).click();
	await read;
	await page.waitForTimeout(300);
	await bring.getByLabel('Something to bring').fill(thing);
	await bring.getByRole('button', { name: 'Add' }).click();
	await expect(added).toBeVisible();
	const answered = page.waitForResponse(/bringClaim/);
	answerLate();
	await answered;
	await page.waitForTimeout(500);
	await expect(added).toBeVisible();
	await expect(salad.locator('.who')).toContainText('You');
	await page.unroute(/bringClaim/);
	await salad.locator('.who').click();
	await added.getByRole('button', { name: `Take ${thing} off the list` }).click();
	await expect(added).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('Surprises: the planner sees it all and can reveal it; whoever it’s for unwraps it', async ({
	page
}) => {
	const errors = watchErrors(page);
	// One you're planning: you see the real thing, with a note of who it's for.
	await open(page, '/plans/sample-plan-birthday');
	await expect(page.locator('.surprise-banner')).toContainText('A surprise for Chris');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chris’s birthday');
	await expect(page.getByText('Notes, just for you')).toBeVisible();

	// One Chris planned for you, whose time has come: unwrap it.
	await open(page, '/plans/sample-plan-booking');
	const unwrap = page.getByRole('button', { name: 'Unwrap it' });
	if (await unwrap.isVisible()) {
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('It’s time');
		await expect(page.locator('html')).toHaveAttribute('data-vibe', 'surprise');
		await unwrap.click();
	}
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dinner at Firedoor');
	await expect(page.locator('html')).toHaveAttribute('data-vibe', 'date');

	// Making one: it's "Surprise" to everyone else until you reveal it.
	await open(page, '/plans/new');
	const name = `Weekend away ${run}`;
	await page.locator('#plan-title').fill(name);
	await page.locator('label[for="plan-add-surprise"]').click();
	await page.locator('.surprise .switch-line').click();
	await page.locator('select[name="revealWhen"]').selectOption('morning');
	await page.locator('input[name="hint"]').fill('Pack for the beach');
	await page.getByRole('button', { name: 'Lock it in' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
	await expect(page.locator('.surprise-banner')).toContainText('Reveals itself');
	await page.getByRole('button', { name: 'Reveal now' }).click();
	await expect(page.locator('.surprise-banner')).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
	await deletePlanAt(page, page.url());
	expect(errors).toEqual([]);
});

test('Keen to try: mark a recipe, find it on its shelf and under its chip, then unmark it', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/dinner');
	const shelf = page.getByRole('region', { name: 'Keen to try' });
	await expect(shelf.locator('.tile[href="/dinner/recipe_008"]')).toHaveCount(0);

	await open(page, '/dinner/recipe_008');
	const keen = page.getByRole('button', { name: 'Keen to try' });
	await expect(keen).toHaveAttribute('aria-pressed', 'false');
	await keen.click();
	await expect(keen).toHaveAttribute('aria-pressed', 'true');

	await open(page, '/dinner');
	await expect(shelf.locator('.tile[href="/dinner/recipe_008"]')).toBeVisible();
	// Chris is keen on the curry too, so his face is on its tile.
	await expect(shelf.locator('.tile[href="/dinner/recipe_031"]')).toContainText(/Chris/);

	// The chip narrows the A to Z to what anyone's keen on; the shelves step aside.
	await page.getByRole('button', { name: 'Keen to try', exact: true }).click();
	await expect(shelf).toHaveCount(0);
	await expect(page.locator('.recipe-row')).toHaveCount(4);
	await expect(page.locator('.recipe-row[href="/dinner/recipe_008"]')).toBeVisible();

	await open(page, '/dinner/recipe_008');
	await keen.click();
	await expect(keen).toHaveAttribute('aria-pressed', 'false');
	expect(errors).toEqual([]);
});

test('Add expense: the category guesses itself until you pick one, and Save stays in reach', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/money/sample-group-place/expenses/new');
	const chip = page.locator('label[for="expense-pick-category"]');
	await page.locator('input[name="description"]').fill('Opal top up');
	await expect(chip).toContainText('Transport');
	await page.locator('input[name="description"]').fill('Dumplings in Haymarket');
	await expect(chip).toContainText('Eating out');
	// Pick one yourself and it stays put.
	await chip.click();
	await page.locator('label.choice-pill', { hasText: 'Other' }).click();
	await page.locator('input[name="description"]').fill('Uber Eats');
	await expect(page.locator('input[name="category"][value="other"]')).toBeChecked();
	// The save button is docked, on screen without scrolling.
	await expect(page.locator('.expense-form button.button-primary')).toBeInViewport();
	expect(errors).toEqual([]);
});

test('Notifications: what’s new on Home, the full list, and turning them on for this phone', async ({
	page
}) => {
	const errors = watchErrors(page);
	// Home: what's new in one row, and a bell; both open the full list.
	await open(page, '/home');
	await expect(page.getByRole('link', { name: /^Notifications/ })).toBeVisible();
	await page.getByRole('link', { name: /^What’s new: Chris loved your post/ }).click();
	await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible();
	await expect(page.getByText('Chris loved your post')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Accept' }).first()).toBeVisible();
	await expect(page.getByText('Chris added Groceries')).toBeVisible();

	// Tapping one goes where it's about.
	await page.getByText('Chris added Groceries').click();
	await expect(page).toHaveURL(/\/money\/sample-group-place/);

	await open(page, '/profile/preferences');
	await page.getByRole('button', { name: 'Turn on notifications' }).click();
	await expect(page.getByRole('switch', { name: /Money/ })).toBeChecked();
	await page.getByText('Quiet hours').click();
	await expect(page.getByRole('combobox').first()).toHaveValue('22');
	await page.getByRole('button', { name: 'Turn off on this phone' }).click();
	await expect(page.getByRole('button', { name: 'Turn on notifications' })).toBeVisible();
	expect(errors).toEqual([]);
});

test('Note photos: a note of named QR codes, hidden from Home until it’s opened', async ({
	page
}) => {
	const errors = watchErrors(page);
	const png = (name: string) => ({
		name,
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
			'base64'
		)
	});
	await open(page, '/home/notes/new');
	await page.getByLabel('Call it').fill(`Garden lights ${run}`);
	await page.locator('input[type="file"]').setInputFiles([png('front.png'), png('back.png')]);
	await expect(page.getByLabel('Name for photo 2')).toBeVisible();
	await page.getByLabel('Name for photo 1').fill('Front path');
	await page.getByLabel('Name for photo 2').fill('Back deck');
	// Move the second up, so it comes first.
	await page.getByRole('button', { name: 'Move photo 2 up' }).click();
	await recordFormFields(page);
	await page.getByRole('button', { name: 'Pin it up' }).click();
	// Each new photo goes with a small copy, for the form's little previews.
	await expect
		.poll(async () => (await sentFields(page)).flat())
		.toEqual(expect.arrayContaining(['photo_file_0Small', 'photo_file_1Small']));

	// Saved, it opens to show them, in that order, each with its name.
	await expect(page).toHaveURL(/\/home\/notes\/.+\/view/);
	await expect(page.locator('.photo-name')).toHaveText(['Back deck', 'Front path']);
	await page.getByRole('button', { name: 'Open Back deck' }).click();
	await expect(page.getByRole('dialog')).toContainText('Back deck');
	await page.getByRole('button', { name: 'Done' }).click();

	// On Home: the count, never the photos.
	await open(page, '/home');
	const card = page.locator('article.note', { hasText: `Garden lights ${run}` });
	await expect(card).toContainText('2 photos');
	await expect(card.locator('img')).toHaveCount(0);

	// Take one off.
	await card.getByRole('link', { name: `Garden lights ${run}` }).click();
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByRole('button', { name: 'Remove photo 2' }).click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.locator('.photo-name')).toHaveText(['Back deck']);
	expect(errors).toEqual([]);
});

test('Money: my own spending, a kept receipt, work for tax time, and reports by week', async ({
	page
}) => {
	const errors = watchErrors(page);
	const png = {
		name: `receipt-${run}.png`,
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
			'base64'
		)
	};

	// The first time, the card links to /money/personal, which makes the group: the app's own
	// navigation has to land there, not read "personal" as a group.
	await open(page, '/money');
	await page.evaluate(() => {
		const link = document.createElement('a');
		link.href = '/money/personal';
		link.textContent = 'first time';
		link.id = 'first-time';
		document.querySelector('[data-page]')?.append(link);
	});
	await page.locator('#first-time').click();
	await expect(page.getByText('Only you can see this.')).toBeVisible();

	// Your own spending: on the Money tab, just yours.
	await open(page, '/money');
	await page.getByRole('link', { name: /My spending/ }).click();
	await expect(page.getByText('Only you can see this.')).toBeVisible();
	const groupUrl = page.url();

	// Add some, with a receipt, marked as half for work. No "who paid" or dividing up.
	await page.getByRole('link', { name: 'Add spending' }).click();
	await expect(page.getByText('Who paid')).toHaveCount(0);
	await page.locator('#expense-amount').fill('42.00');
	await page.getByLabel('What was it for?').fill(`Desk lamp ${run}`);
	await page.locator('label[for="expense-pick-receipt"]').click();
	await page.locator('input[name="receipt_file"]').setInputFiles(png);
	await expect(page.getByText('Kept with this when you save')).toBeVisible();
	await page.locator('label[for="expense-pick-work"]').click();
	await page.locator('.work-switch').click();
	await expect(page.getByRole('switch', { name: /For work/ })).toBeChecked();
	await page.getByLabel('Percent for work').fill('50');
	await page
		.getByRole('button', { name: 'Save' })
		.or(page.getByRole('button', { name: 'Add it' }))
		.click();
	await expect(page).toHaveURL(groupUrl);

	const row = page.getByRole('link', { name: new RegExp(`Desk lamp ${run}`) });
	await expect(row.getByLabel('Receipt kept')).toBeVisible();
	await expect(row.getByLabel('Work expense')).toBeVisible();

	// Open it again: the receipt shows, and so does the work mark.
	await row.click();
	await expect(page.getByRole('button', { name: 'View the receipt' })).toBeVisible();
	const receipt = page.locator('.receipt-thumb img');
	await expect(receipt).toHaveJSProperty('complete', true);
	expect(await receipt.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
		0
	);
	await expect(page.getByRole('switch', { name: /For work/ })).toBeChecked();
	await expect(page.getByLabel('Percent for work')).toHaveValue('50');

	// Tax time: it's there at half, and the download is a zip with the spreadsheet and receipt.
	await open(page, '/money/work');
	const listed = page.getByRole('link', { name: new RegExp(`Desk lamp ${run}`) });
	await expect(listed).toContainText('$21.00');
	await expect(listed).toContainText('50% of $42.00');
	const href = await page.getByRole('link', { name: 'Download for tax' }).getAttribute('href');
	const download = await page.request.get(href!);
	expect(download.headers()['content-type']).toBe('application/zip');
	const zip = await download.body();
	expect(zip.subarray(0, 4).toString('hex')).toBe('504b0304');
	const text = zip.toString('latin1');
	expect(text).toContain('.csv');
	expect(text).toContain(`Desk lamp ${run} 42.00.jpg`);
	expect(text).toMatch(new RegExp(`Desk lamp ${run},\\w+,My spending,42.00,50,21.00`));

	// Reports: by the week, and without a category, remembered on this phone.
	await open(page, '/money/sample-group-place/reports');
	await page.getByRole('link', { name: 'Week', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
	// This week's bar: weeks start on Monday.
	const monday = new Date();
	monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
	const thisWeek = `week of ${monday.getDate()} ${monday.toLocaleString('en-AU', { month: 'short' })}`;
	await expect(page.getByRole('link', { name: new RegExp(`^${thisWeek}`) })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await page.getByRole('button', { name: 'Filter categories' }).click();
	await page.getByRole('dialog').getByText('Rent', { exact: true }).click();
	await expect(page.getByRole('dialog').getByRole('switch', { name: 'Rent' })).not.toBeChecked();
	await page.getByRole('dialog').getByRole('button', { name: 'Show' }).click();
	await expect(page.getByText(/Without Rent/)).toBeVisible();
	await open(page, '/money/sample-group-place/reports?period=month');
	await expect(page.getByText(/Without Rent/)).toBeVisible();
	await expect(page.getByRole('button', { name: /1 left out/ })).toBeVisible();
	await expect(page.locator('.category-list').getByText('Rent', { exact: true })).toHaveCount(0);

	// Picking a category: every figure in the summary is that category's.
	const groceries = page.locator('.category-list').getByRole('link', { name: /Groceries/ });
	const groceryTotal = (await groceries.locator('.amount').textContent())!.trim();
	await groceries.click();
	await expect(page.locator('.focus')).toContainText('Groceries');
	await expect(page.locator('.ring .middle')).toContainText('Groceries');
	await expect(page.locator('.category-list .selected .amount')).toHaveText(groceryTotal);
	await page.locator('.focus').getByRole('link', { name: 'Show all categories' }).click();
	await expect(page.locator('.focus')).toHaveCount(0);

	await page.getByRole('link', { name: 'Show all' }).click();
	await expect(page.getByRole('button', { name: 'Filter categories' })).toBeVisible();

	expect(errors).toEqual([]);
});

test('A stalled request is sent again rather than left hanging', async ({ page, context }) => {
	await open(page, '/');
	// Once the service worker is in charge of the page.
	await page.reload();
	await page.waitForLoadState('networkidle');
	await expect
		.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
		.toBe(true);

	// The first copy of each request hangs for eight seconds; a second gets straight through.
	let copies = 0;
	await context.route(/\/feed\/older/, async (route) => {
		copies += 1;
		if (copies === 1) await new Promise((resolve) => setTimeout(resolve, 8_000));
		await route.continue().catch(() => {});
	});
	const ms = await page.evaluate(async () => {
		const started = performance.now();
		const response = await fetch(
			`/feed/older?before=${encodeURIComponent(new Date().toISOString())}&limit=3`,
			{ headers: { accept: 'application/json' } }
		);
		await response.json();
		return performance.now() - started;
	});
	expect(copies).toBe(2);
	expect(ms).toBeLessThan(4_000);

	// And the phone's connection log says so, on its unlinked page (not in Preferences).
	await expect
		.poll(() =>
			page.evaluate(() =>
				(
					JSON.parse(localStorage.getItem('hb-slow-requests') ?? '[]') as { retried?: string }[]
				).some((entry) => entry.retried === 'second')
			)
		)
		.toBe(true);
	// Not shown in Preferences itself, only behind the quiet link at the foot.
	await open(page, '/profile/preferences');
	await expect(page.getByRole('heading', { name: 'Connection' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Connection log' }).click();
	await page.waitForURL(/\/profile\/preferences\/connection$/);
	await expect(page.getByText(/a second try got through/)).toBeVisible();
});

test('Saved data: a page seen a moment ago opens without asking the server, until something changes', async ({
	page
}) => {
	const errors = watchErrors(page);
	const group = '/money/sample-group-place';
	await open(page, group);

	// The reports page's data, each time the phone asks the server for it (src/lib/data).
	const asked: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname === '/data' && url.searchParams.get('d')?.includes(':page:reports:'))
			asked.push(url.href);
	});
	const reportsAsked = () => asked.length;
	const toReports = async () => {
		await page.getByRole('link', { name: 'Reports' }).first().click();
		await expect(page.getByRole('img', { name: 'Share of spending by category' })).toBeVisible();
	};
	const toGroup = async () => {
		await page.locator('header').getByRole('link', { name: 'Our Place' }).click();
		await page.waitForURL((url) => url.pathname === group);
	};

	// First time: from the server.
	await toReports();
	expect(reportsAsked()).toBe(1);
	// Back and in again a moment later: the phone's copy, nothing sent.
	await toGroup();
	await toReports();
	expect(reportsAsked()).toBe(1);

	// A money save marks money data changed: the next visit asks again.
	await open(page, `${group}/expenses/new`);
	await page.locator('input[name="description"]').fill(`Saved-data check ${run}`);
	await page.locator('input[name="amount"]').fill('4.20');
	await page.locator('.expense-form button.button-primary').click();
	await page.waitForURL((url) => url.pathname === group);
	await toReports();
	await expect.poll(reportsAsked).toBe(2);

	// Opening the app again brings back the phone's copy, shown at once but fetched again behind
	// it: it may predate a change made just before the app was closed.
	await open(page, group);
	await toReports();
	await expect.poll(reportsAsked).toBe(3);
	expect(errors).toEqual([]);
});

test('Saved data: tabs seen a moment ago open without asking the server', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/');
	// Tabs the same: back to one seen a moment ago, and nothing goes to the server.
	const listsAsked: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname === '/data' && url.searchParams.get('d')?.includes('lists:active'))
			listsAsked.push(url.href);
	});
	const tabs = page.getByRole('navigation', { name: 'Main' });
	await tabs.getByRole('link', { name: 'Lists' }).click();
	await page.waitForURL(/\/lists$/);
	await page.waitForLoadState('networkidle');
	const afterFirst = listsAsked.length;
	await tabs.getByRole('link', { name: 'Money' }).click();
	await page.waitForURL(/\/money$/);
	await tabs.getByRole('link', { name: 'Lists' }).click();
	await page.waitForURL(/\/lists$/);
	await page.waitForTimeout(1000);
	expect(listsAsked.length).toBe(afterFirst);

	expect(errors).toEqual([]);
});

test('Saving is one trip: the answer brings the page you land on, and a delete leaves no way back to it', async ({
	page
}) => {
	const errors = watchErrors(page);
	const group = '/money/sample-group-place';
	await open(page, `${group}/expenses/new`);
	const asked: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.pathname === '/data') asked.push(url.searchParams.get('d') ?? '');
	});

	// Save: straight to the group, its data in the save's own answer.
	const name = `One trip ${run}`;
	await page.locator('input[name="description"]').fill(name);
	await page.locator('input[name="amount"]').fill('7.70');
	await page.locator('.expense-form button.button-primary').click();
	await page.waitForURL((url) => url.pathname === group);
	await expect(page.getByText(name).first()).toBeVisible();
	expect(asked.filter((keys) => keys.includes(':page:group'))).toEqual([]);

	// Delete: the Delete button clears the docked Save, and lands back on the group.
	await page.getByText(name).first().click();
	await page.waitForURL(/\/expenses\//);
	const remove = page.getByRole('button', { name: 'Delete expense' });
	await remove.scrollIntoViewIfNeeded();
	await remove.click();
	await page.getByRole('button', { name: 'Tap again to delete' }).click();
	await page.waitForURL((url) => url.pathname === group);
	await expect(page.getByText(name)).toHaveCount(0);
	// Back goes where you were before the expense, not to a page that's gone.
	await page.goBack();
	await expect(page.getByRole('heading', { name: 'That isn’t here' })).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('Reports: the category stays picked across periods, filters match the figures, and the card keeps its height', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/money/sample-group-place/reports?period=week&hide=');
	const card = page.locator('.summary-head').locator('xpath=..');
	const heights = new Set<number>();
	for (let step = 0; step < 4; step++) {
		await page.getByRole('link', { name: /^Previous week/ }).click();
		await page.waitForTimeout(250);
		heights.add(Math.round((await card.boundingBox())!.height));
	}
	expect(heights.size).toBe(1);

	await open(page, '/money/sample-group-place/reports?period=month&hide=');
	await page.locator('.category-list').getByRole('link').first().click();
	await page.waitForURL(/category=/);
	const picked = new URL(page.url()).searchParams.get('category');
	await page.getByRole('link', { name: /^Previous month/ }).click();
	await page.waitForURL(/at=/);
	expect(new URL(page.url()).searchParams.get('category')).toBe(picked);

	// Taps in the filter that aren't applied are forgotten when it closes.
	await page.getByRole('button', { name: /^Filter/ }).click();
	await page.getByRole('dialog').getByText('Rent', { exact: true }).click();
	await expect(page.getByRole('dialog').getByRole('switch', { name: 'Rent' })).not.toBeChecked();
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: /^Filter/ }).click();
	await expect(page.getByRole('dialog').getByRole('switch', { name: 'Rent' })).toBeChecked();

	// Leave two out and step through periods: still exactly those two (the filter's fields used
	// to carry over into the arrows' links, one value short, hiding all but one category).
	await page.getByRole('dialog').getByText('Rent', { exact: true }).click();
	await page.getByRole('dialog').getByText('Groceries', { exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Show' }).click();
	await expect(page.getByRole('button', { name: 'Filter: 2 left out' })).toBeVisible();
	await page.getByRole('link', { name: /^Previous month/ }).click();
	await page.getByRole('link', { name: /^Next month/ }).click();
	await expect(page.getByRole('button', { name: 'Filter: 2 left out' })).toBeVisible();
	await page.getByRole('button', { name: /^Filter/ }).click();
	await expect(page.getByRole('dialog').getByRole('switch', { name: 'Utilities' })).toBeChecked();
	await page.keyboard.press('Escape');
	await page.getByRole('link', { name: 'Show all' }).click();
	await expect(page.getByRole('button', { name: 'Filter categories' })).toBeVisible();
	expect(errors).toEqual([]);
});

/** Sample mode's word for today (letterbox.server.ts makes it the same way from the date). */
function sampleLetterboxWord() {
	let hash = 0;
	for (const char of puzzleDay()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return wordAt(ANSWERS, hash % (ANSWERS.length / 5));
}

test('Letterbox: the card on Today, two guesses, a hint, solving it, sharing and a challenge', async ({
	page
}) => {
	test.setTimeout(90_000);
	const errors = watchErrors(page);
	await open(page, '/');
	// The second card in the row, with who's played (faces, never grids).
	// Second, or third while the first tile offers setting a goal.
	const card = page.locator('.coming-up .slide').locator('.letterbox-card');
	await expect(card).toContainText('Letterbox');
	await expect(card).toContainText('2 people played');
	await card.locator('.cover').click();
	await expect(page).toHaveURL(/\/games\/letterbox$/);
	// The tab bar steps aside for the keyboard.
	await expect(page.locator('.tab-bar-dock')).toHaveClass(/away/);

	const word = sampleLetterboxWord();
	const wrong = ['house', 'stair', 'crane'].filter((each) => each !== word).slice(0, 2);
	// Not a word: the row shakes and says so.
	await page.keyboard.type('qzqzq');
	await page.keyboard.press('Enter');
	await expect(page.locator('.toast')).toHaveText('Not in the word list.');
	for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
	// The first on the on-screen keyboard, the second typed.
	const keyboard = page.getByRole('group', { name: 'Keyboard' });
	for (const letter of wrong[0])
		await keyboard.getByRole('button', { name: letter.toUpperCase(), exact: true }).click();
	await keyboard.getByRole('button', { name: 'Enter' }).click();
	await expect(
		page.locator('.board .row').first().locator('.tile.c, .tile.p, .tile.a')
	).toHaveCount(5);
	await page.keyboard.type(wrong[1]);
	await page.keyboard.press('Enter');
	await expect(page.locator('.board .row').nth(1).locator('.tile.c, .tile.p, .tile.a')).toHaveCount(
		5
	);
	// From the third go, a hint: one letter in its place.
	await page.getByRole('button', { name: 'Need a hint?' }).click();
	await page.getByRole('button', { name: /Show me a letter/ }).click();
	await expect(page.locator('.hint-line')).toContainText(/Letter \d is [A-Z]/);
	await expect(page.getByRole('button', { name: 'Need a hint?' })).toHaveCount(0);

	await page.keyboard.type(word);
	await page.keyboard.press('Enter');
	await expect(page.locator('#result-title')).toHaveText('In three.', { timeout: 8000 });
	await expect(page.locator('.result')).toContainText(`The word was ${word.toUpperCase()}`);
	await expect(page.locator('.result')).toContainText('With a hint.');
	// Chris shared; Sam played but kept it quiet.
	const today = page.locator('.result .grouped');
	await expect(today.locator('.person', { hasText: 'Chris' })).toContainText('In three');
	await expect(today.locator('.person', { hasText: 'Sam' })).toContainText('keeping it quiet');

	// Show my score, then a challenge postcard to Sam.
	await page.locator('.share-row').click();
	await expect(page.getByRole('switch', { name: /Show my score/ })).toBeChecked();
	await page.getByRole('button', { name: 'Challenge a friend' }).click();
	const sheet = page.locator('dialog.sheet');
	await expect(sheet.locator('.paper-card')).toContainText('3/6');
	await sheet.getByLabel('A line with it').fill(`Beat that ${run}`);
	// Friends who haven't played come first; pick Sam.
	await sheet.locator('.pick', { hasText: 'Sam' }).click();
	await sheet.getByRole('button', { name: 'Send to Sam' }).click();
	await expect(page.locator('.toast')).toHaveText('Sent to Sam.');

	// Back on Today the card shows the result, at the end of the row.
	await open(page, '/');
	await expect(page.locator('.letterbox-card')).toContainText('In three.');
	// Sam's challenge in the feed: the head to head, now you've played.
	await page.getByRole('button', { name: 'Show older posts' }).click();
	const challenge = page
		.locator('.postcard')
		.filter({ has: page.locator('.paper-card', { hasText: 'Letterbox' }) })
		.first();
	await expect(challenge.locator('.verdict')).toHaveText('You win this one.');

	await open(page, '/games/letterbox/stats');
	await expect(page.locator('.numbers')).toContainText('Days in a row');
	expect(errors).toEqual([]);
});

test('bin chicken: a go from Home, walked out on, still counts', async ({ browser }) => {
	// Without the service worker, so opening the page can be held up below.
	const page = await browser.newPage({ serviceWorkers: 'block' });
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await open(page, '/home');
	await page.getByRole('link', { name: /Bin Chicken/ }).click();
	await expect(page).toHaveURL(/\/games\/bin-chicken$/);
	const card = page.locator('.box .card');
	await expect(card).toContainText('Today’s picnic');
	await expect(card).toContainText('Chris got away with $118. Beat that.');
	await card.getByRole('button', { name: 'Play', exact: true }).click();
	await expect(page.getByRole('timer')).toBeVisible();
	await expect(card).toHaveCount(0);

	// He goes where the thumb goes.
	await page.mouse.move(200, 500);
	await page.mouse.down();
	await page.mouse.move(120, 460, { steps: 4 });
	await expect(page.getByRole('timer')).toHaveText('28');
	await page.mouse.up();

	await page.getByRole('button', { name: 'Pause' }).click();
	await expect(card).toContainText('He’ll wait');
	// Straight back in, with the page read just before home base hears how the go ended: it
	// catches up by itself (the stamp, below).
	let pageRead = () => {};
	const read = new Promise<void>((resolve) => (pageRead = resolve));
	await page.route('**/games/bin-chicken/play', async (route) => {
		if (route.request().postDataJSON().op === 'finish') await read;
		await route.continue();
	});
	await page.route(/\/games\/bin-chicken$/, async (route) => {
		const response = await route.fetch();
		const heard = page.waitForResponse('**/games/bin-chicken/play');
		pageRead();
		await heard;
		await page.waitForTimeout(300);
		await route.fulfill({ response });
	});
	const sent = page.waitForRequest('**/games/bin-chicken/play');
	await card.getByRole('link', { name: 'Leave' }).click();
	await expect(page).toHaveURL(/\/$/);
	await sent;
	await page.goto('/games/bin-chicken');
	await page.unroute(/\/games\/bin-chicken$/);
	await page.unroute('**/games/bin-chicken/play');
	// Once the game's in, so the page is listening.
	await expect(card.getByRole('button', { name: 'Go 2 of 3' })).toBeEnabled();
	await expect(card).toContainText('Chris’s in front on $118.');
	await card.getByRole('button', { name: 'Stamps' }).click();
	const album = page.locator('dialog.sheet[open]');
	await expect(album.locator('.stamp')).toHaveCount(1);
	// Three pages: the arrows, then a swipe back.
	const where = album.getByRole('status');
	const first = await where.textContent();
	while (await album.getByRole('button', { name: 'Page before' }).isEnabled())
		await album.getByRole('button', { name: 'Page before' }).click();
	await expect(where).toHaveText('Page 1 of 3');
	expect(first).toMatch(/^Page \d of 3$/);
	await album.getByRole('button', { name: 'Next page' }).click();
	await expect(album.getByRole('heading', { name: 'Around Australia' })).toBeVisible();
	const box = (await album.locator('.book').boundingBox())!;
	await page.mouse.move(box.x + 90, box.y + 300);
	await page.mouse.down();
	await page.mouse.move(box.x + 320, box.y + 305, { steps: 6 });
	await page.mouse.up();
	await expect(where).toHaveText('Page 1 of 3');
	await expect(album.getByRole('heading', { name: 'Sydney', exact: true })).toBeVisible();
	await album.getByRole('button', { name: 'Close' }).click();

	// Offline, a go can't count, but he can still go for a wander.
	await page.route('**/games/bin-chicken/play', (route) => route.abort());
	await card.getByRole('button', { name: 'Go 2 of 3' }).click();
	await expect(card).toContainText('Couldn’t reach home base');
	await card.getByRole('button', { name: 'Play just for fun' }).click();
	await expect(page.getByRole('timer')).toBeVisible();
	// The start card is still on its way out for a moment, and pausing would make it two.
	await expect(card).toHaveCount(0);
	await page.unroute('**/games/bin-chicken/play');
	await page.getByRole('button', { name: 'Pause' }).click();
	await expect(card).toContainText('He’ll wait');
	await card.getByRole('link', { name: 'Leave' }).click();
	await expect(page).toHaveURL(/\/$/);

	// It's still go 2, and home base won't have a score nobody could get.
	await open(page, '/games/bin-chicken');
	await expect(card.getByRole('button', { name: 'Go 2 of 3' })).toBeVisible();
	await card.getByRole('button', { name: 'Today’s scores' }).click();
	const scores = page.locator('dialog.sheet[open]');
	await expect(scores.getByRole('listitem').first()).toContainText('Chris');
	const cheat = await page.request.post('/games/bin-chicken/play', {
		data: {
			op: 'finish',
			go: crypto.randomUUID(),
			seconds: 30,
			tally: { dollars: 900, best: { dollars: 900, kinds: ['chips'] }, left: 0 }
		}
	});
	expect(cheat.status()).toBe(400);
	expect(errors).toEqual([]);
});

test('bin chicken: a friend’s picnic from their postcard, then a challenge of your own', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const move = async (data: object) =>
		(await page.request.post('/games/bin-chicken/play', { data })).json();
	/** A whole go, without the thirty seconds. */
	const go = async (start: object, dollars: number) => {
		const { go } = await move(start);
		const tally = {
			dollars,
			best: { dollars: 30, kinds: ['pav', 'prawn', 'pie', 'roll', 'chips'] },
			left: 0
		};
		return move({ op: 'finish', go: go.id, seconds: 30, tally });
	};

	// Sam's postcard opens Sam's picnic, not today's.
	await open(page, '/feed');
	const postcard = page.locator('.postcard').filter({ hasText: 'Raid Sam’s picnic' });
	await postcard.getByRole('link', { name: 'Raid Sam’s picnic' }).click();
	await expect(page).toHaveURL(/\/games\/bin-chicken\/sample-postcard-binchicken$/);
	const card = page.locator('.box .card');
	await expect(card).toContainText('Sam’s picnic');
	await expect(card).toContainText('Sam got away with $96. Beat that.');
	await expect(card.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
	const answer = { op: 'answer', card: 'sample-postcard-binchicken' };
	await go(answer, 60);
	await go(answer, 120);
	await go(answer, 90);
	const fourth = await page.request.post('/games/bin-chicken/play', { data: answer });
	expect(fourth.status()).toBe(409);
	await open(page, '/postcards/sample-postcard-binchicken');
	await expect(page.locator('.postcard .verdict')).toHaveText('You got away with more than Sam.');
	await expect(page.locator('.postcard .play')).toHaveCount(0);

	// None of that touched the day's own three. Have them, get in front, and Today says so.
	const { day } = await move({ op: 'day' });
	const had = day.goes.length;
	expect(had).toBeLessThan(3);
	const start = { op: 'start', date: day.date, place: day.place };
	for (let n = had; n < 3; n++) await go(start, 150);
	await open(page, '/');
	const today = page.locator('.picnic-card');
	const sheet = page.locator('dialog.sheet[open]');
	if (day.date.endsWith('-12-30')) {
		// Tomorrow's New Year's Eve, which is on the harbour whoever's in front.
		await expect(today).toContainText('You got away with $150');
		await today.locator('.cover').click();
	} else {
		await expect(today).toContainText('Tomorrow’s yours to pick');
		await today.locator('.cover').click();
		await card.getByRole('button', { name: 'Pick tomorrow’s place' }).click();
		// Anywhere but today's place, which isn't offered twice running.
		const next = day.place === 'tokyo' ? 'Paris' : 'Tokyo';
		await sheet.getByRole('button', { name: next }).click();
		await expect(sheet).toContainText(`${next} it is.`);
		await sheet.getByRole('button', { name: 'Close' }).click();
	}

	// Then a postcard to Sam.
	await card.getByRole('button', { name: 'Challenge a friend' }).click();
	await expect(sheet.locator('.paper-card')).toContainText('$150');
	await sheet.getByLabel('A line with it').fill('Your turn, Sam.');
	await expect(sheet.locator('.paper-card')).toContainText('Your turn, Sam.');
	await sheet.getByRole('button', { name: 'Send to Sam' }).click();
	await expect(sheet).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('A goal: set in two screens, see it on Today, share it, ease it off, let it go', async ({
	page
}) => {
	const errors = watchErrors(page);
	// Goals live on Tasks, Plans and the You sheet, whatever the time of year.
	for (const path of ['/plans', '/lists/tasks']) {
		await open(page, path);
		await page.getByRole('link', { name: /^Set a goal/ }).click();
		await expect(page).toHaveURL(/\/goal$/);
	}
	await page.getByRole('link', { name: 'Start your goal' }).click();
	const heading = page.getByRole('heading', { level: 1 });
	await expect(heading).toHaveText('What’s your goal?');
	await page.waitForLoadState('networkidle');

	// Two screens: the goal, then one small step. The rest is behind chips.
	const next = page.getByRole('button', { name: 'Next' });
	await expect(next).toHaveCount(0);
	// Brushing the way back loads that page ahead. It mustn't be what's shown once this is saved.
	await page.getByRole('link', { name: 'Your goal' }).hover();
	await page.waitForTimeout(300);
	// An idea is an answer: one tap and it's on the next screen, step and all.
	await page.getByRole('button', { name: 'Need an idea?' }).click();
	await page.getByRole('button', { name: 'Move more' }).click();
	await expect(heading).toHaveText('Move more');
	await expect(page.getByLabel('One small step')).toHaveValue('Move for 20 minutes');
	await page.getByRole('button', { name: 'Back' }).click();
	// Typing a different goal over it leaves none of the first one behind.
	await page.locator('#goal-title').fill('lear lead light glass making');
	await next.click();
	await expect(page.getByLabel('One small step')).toHaveValue('');
	await expect(page.getByRole('button', { name: 'Sketch one idea' })).toBeVisible();
	await expect(page.locator('input[name=counts]')).toHaveValue('taps');
	await page.getByRole('button', { name: 'Sketch one idea' }).click();
	// The phone's own back goes to the first screen, and leaving altogether keeps what's there.
	await page.goBack();
	await expect(page.locator('#goal-title')).toHaveValue('lear lead light glass making');
	await page.getByRole('link', { name: 'Your goal' }).click();
	await page.getByRole('link', { name: 'Start your goal' }).click();
	await expect(page.locator('#goal-title')).toHaveValue('lear lead light glass making');
	await next.click();
	await expect(page.getByLabel('One small step')).toHaveValue('Sketch one idea');
	await page.getByRole('button', { name: 'Back' }).click();
	await page.locator('#goal-title').fill(`Swim a kilometre ${run}`);
	await next.click();
	await expect(heading).toHaveText(`Swim a kilometre ${run}`);
	await expect(heading).toBeFocused();
	// A blank step says so, until there's something in it.
	const ready = page.getByRole('button', { name: 'Next: get it ready' });
	await page.getByLabel('One small step').fill('');
	await ready.click();
	await expect(page.getByText('Give it one small step.')).toBeVisible();
	await page.getByLabel('One small step').fill('Swim ten laps');
	await expect(page.getByText('Give it one small step.')).toHaveCount(0);
	// More than one, if they like. A tapped one joins them, and any can go.
	await page.getByRole('button', { name: 'Add another step' }).click();
	await expect(page.getByLabel('Step 2', { exact: true })).toBeFocused();
	await page.getByLabel('Step 2', { exact: true }).fill('Stretch at the pool');
	await page.getByRole('button', { name: 'Walk around the block' }).click();
	await expect(page.getByLabel('Step 3', { exact: true })).toHaveValue('Walk around the block');
	await page.getByRole('button', { name: 'Remove Walk around the block' }).click();
	await expect(page.getByLabel('Step 3', { exact: true })).toHaveCount(0);
	await page.locator('label.day', { hasText: '2' }).first().click();
	await expect(page.getByText('Share with home')).toHaveCount(0);
	await ready.click();

	// Eyes still blank: whatever would help is added first, one thing at a time.
	await expect(page).toHaveURL(/\/goal$/);
	await expect(page.getByText(/^Eyes still blank/)).toBeVisible();
	await page.getByRole('link', { name: /^Days and reminder/ }).click();
	await expect(heading).toHaveText('When will you do it?');
	await expect(page.getByLabel('One small step')).toBeHidden();
	await page.getByLabel(/^Remind me at/).fill('07:00');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: /^Days and reminder.*nudge at 7/i })).toBeVisible();
	await page.getByRole('link', { name: /^First milestone/ }).click();
	await page.getByLabel(/^By the end of/).fill('Swim 500 metres');
	await page.getByRole('button', { name: 'Save' }).click();
	await page.getByRole('link', { name: /^Why it matters/ }).click();
	await page.getByLabel(/^Why it matters/).fill('For the lake at Easter');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: /For the lake at Easter/ })).toBeVisible();
	// Today only says it's waiting.
	await open(page, '/');
	await expect(page.locator('.goal-card')).toContainText('Ready when you are');
	// Made one: the first tile isn't offering another.
	await expect(page.getByText('Got a goal in mind?')).toHaveCount(0);
	await open(page, '/goal');

	// Painting the first eye is what starts it.
	// One eye opens, and never the other, not even for a moment while it saves.
	const hero = page.locator('.hero');
	await hero.evaluate((el) => {
		const most = () => el.querySelectorAll('.pupil.open').length;
		new MutationObserver(() => {
			el.setAttribute('data-most', String(Math.max(most(), Number(el.getAttribute('data-most')))));
		}).observe(el, { subtree: true, attributes: true, attributeFilter: ['class'] });
	});
	await page.getByRole('button', { name: 'Paint the first eye' }).click();
	await expect(page.getByText('Get it ready')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: `Swim a kilometre ${run}` })).toBeVisible();
	await expect(page.getByText('Just you')).toBeVisible();
	await expect(page.getByText('Any one of these, twice a week. Nudge at 7:00 am.')).toBeVisible();
	await expect(page.getByText('Stretch at the pool')).toBeVisible();
	await expect(page.getByText('Swim 500 metres')).toBeVisible();
	await expect(hero).toHaveAttribute('data-most', '1');

	// On Today, with nothing about it on Home until it's shared.
	await open(page, '/');
	const card = page.locator('.goal-card');
	await expect(card).toContainText('Swim ten laps');
	await expect(card).toContainText('or 1 other');
	await open(page, '/home');
	await expect(page.getByText(`Swim a kilometre ${run}`)).toHaveCount(0);

	await open(page, '/goal');
	// Set in December it starts in January; otherwise this week can be ticked.
	const today = page.getByRole('button', { name: /^Today, Swim ten laps/ });
	if (await today.count()) {
		await today.click();
		await expect(page.getByText('1 of 2 this week')).toBeVisible();
		await today.click();
		await expect(page.getByText('2 planned', { exact: true })).toBeVisible();
		// Not today, and maybe after all.
		await page.getByRole('button', { name: 'Not today' }).click();
		await expect(page.getByText('Skipped for today, and that’s fine.')).toBeVisible();
		await page.getByRole('button', { name: 'Maybe today after all' }).click();
		await expect(page.getByRole('button', { name: 'Not today' })).toBeVisible();
	}
	// Tip it over seven times and it gets up an eighth.
	const doll = page.getByRole('button', { name: 'Tip the Daruma over' });
	for (let tip = 0; tip < 8; tip++) await doll.click({ force: true });
	await expect(page.getByText(/^Seven times down, eight times up/)).toBeVisible();
	const paint = page.getByRole('button', { name: 'Paint the second eye' });
	if (await paint.count()) {
		await paint.click();
		await expect(page.getByText(/^Both eyes open/)).toBeVisible();
		await page.getByRole('button', { name: /Take the eye back/ }).click();
		await expect(paint).toBeVisible();
	}
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.waitForLoadState('networkidle');
	await expect(page.getByLabel('Small steps')).toHaveValue('Swim ten laps');
	await expect(page.getByLabel('Step 2', { exact: true })).toHaveValue('Stretch at the pool');
	await page.getByText('Share with home', { exact: false }).first().click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Shared with home')).toBeVisible();
	await open(page, '/home');
	await expect(page.getByText(`Swim a kilometre ${run}`)).toBeVisible();
	await expect(page.getByText('For the lake at Easter')).toHaveCount(0);
	await expect(page.getByText('Stretch at the pool')).toHaveCount(0);

	// From Today, back is Today, even after a look at another of its pages.
	await open(page, '/');
	if (await card.count()) {
		await card.getByRole('link').first().click();
		await page.getByRole('link', { name: 'Edit' }).click();
		await page.getByRole('link', { name: 'Your goal' }).click();
		await expect(page.getByRole('link', { name: 'Today' }).first()).toBeVisible();
	}

	await open(page, '/goal');
	await page.getByRole('button', { name: 'Let this goal go' }).click();
	await page.getByRole('button', { name: 'Tap again to let it go' }).click();
	// Not booted out: the first screen, ready to start again.
	await expect(page.getByText('That one’s let go')).toBeVisible();
	await page.getByRole('link', { name: 'Start a new goal' }).click();
	await expect(page).toHaveURL(/\/goal\/new$/);
	await open(page, '/');
	await expect(card).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('A goal counted by the year says so, and is filled in from its own words', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/goal/new');
	await page.waitForLoadState('networkidle');
	await page.locator('#goal-title').fill('Read 24 books');
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(page.getByLabel('What counts as one?')).toHaveValue('Finish a book');
	await expect(page.getByLabel(/^How many in \d{4}$/)).toHaveValue('24');
	// Already in parts of its own, so there are none to add.
	await expect(page.getByRole('button', { name: 'Add a part' })).toBeHidden();
	// Changed to by the month, it's asked again.
	await page.getByText('A month', { exact: true }).click();
	await expect(page.getByText('How many times a month?')).toBeVisible();
	await page.getByText(/^In \d{4}$/).click();
	await page.getByLabel(/^How many in \d{4}$/).fill('20');
	await page.getByRole('button', { name: 'Next: get it ready' }).click();
	await expect(page).toHaveURL(/\/goal$/);
	await expect(page.getByText('Finish a book, 20 times in the year.')).toBeVisible();
	await page.getByRole('button', { name: 'Paint the first eye' }).click();
	await expect(page.getByText('Get it ready')).toHaveCount(0);
	await page.getByRole('button', { name: 'Let this goal go' }).click();
	await page.getByRole('button', { name: 'Tap again to let it go' }).click();
	await expect(page.getByText('That one’s let go')).toBeVisible();
	expect(errors).toEqual([]);
});

test('A goal can be measured, by people who want to', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page, '/goal/new');
	await page.waitForLoadState('networkidle');
	await page.locator('#goal-title').fill('Run 5k');
	await page.getByRole('button', { name: 'Next' }).click();
	await page.getByRole('button', { name: 'Walk around the block' }).click();
	await page.getByRole('button', { name: 'Next: get it ready' }).click();
	await page.getByRole('link', { name: /^Measure it/ }).click();
	await page.waitForLoadState('networkidle');
	const start = page.getByRole('button', { name: 'Keep track of it' });
	await start.click();
	await expect(page.getByText('What are you keeping track of?')).toBeVisible();
	await page.getByRole('button', { name: 'Km without stopping' }).click();
	await page.getByLabel(/^Where I am now/).fill('1.5');
	await page.getByLabel(/^Where I’d like to be/).fill('5');
	await start.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Km without stopping');
	await expect(page.getByText('Your starting point')).toBeVisible();
	await expect(page.getByText('Heading for 5.')).toBeVisible();
	// Marked again the same day, it's changed rather than doubled.
	await page.getByLabel('Where I’m at').fill('lots');
	await page.getByRole('button', { name: 'Mark it' }).click();
	await expect(page.getByText('That number doesn’t look right.')).toBeVisible();
	await page.getByLabel('Where I’m at').fill('2');
	await page.getByLabel(/^Anything to remember/).fill('Hot day');
	await page.getByRole('button', { name: 'Mark it' }).click();
	await expect(page.getByText(/· Hot day/)).toBeVisible();
	await expect(page.getByText('Your starting point')).toBeVisible();
	await page.getByRole('button', { name: 'Change what I’m counting' }).click();
	await page.getByLabel(/^Where I’d like to be/).fill('10');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('Heading for 10.')).toBeVisible();
	await page.getByRole('link', { name: 'Your goal' }).click();
	await expect(page.getByRole('link', { name: /^Measure it.*Km without stopping/ })).toBeVisible();
	await open(page, '/goal/measure');
	await page.getByRole('button', { name: 'Stop keeping track' }).click();
	await page.getByRole('button', { name: 'Tap again to delete it all' }).click();
	await expect(
		page.getByRole('link', { name: /^Measure it.*A number or a feeling/ })
	).toBeVisible();
	await page.getByRole('button', { name: 'Let this goal go' }).click();
	await page.getByRole('button', { name: 'Tap again to let it go' }).click();
	await expect(page.getByText('That one’s let go')).toBeVisible();
	expect(errors).toEqual([]);
});

test('A goal with money: a savings pot only you can see, even once it’s shared', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, '/goal/new');
	await page.waitForLoadState('networkidle');
	const next = page.getByRole('button', { name: 'Next' });
	// One that needs finishing waits in the box, and isn't a goal yet.
	await page.getByRole('button', { name: 'Need an idea?' }).click();
	await page.getByRole('button', { name: 'Save up for…' }).click();
	await expect(page.locator('#goal-title')).toHaveValue('Save up for ');
	await expect(page.locator('#goal-title')).toBeFocused();
	await expect(next).toHaveCount(0);
	await page.locator('#goal-title').fill(`Japan ${run}`);
	await next.click();
	await expect(page.getByLabel('One small step')).toHaveValue('Put some money away');
	await page.getByRole('button', { name: 'Bring lunch from home' }).click();
	await expect(page.getByLabel('Step 2', { exact: true })).toHaveValue('Bring lunch from home');
	await page.getByRole('button', { name: 'Remove Put some money away' }).click();
	await expect(page.getByLabel('One small step')).toHaveValue('Bring lunch from home');
	await page.getByLabel(/^I’m saving up to/).fill('5,000');
	await expect(page.getByText(/a week by the end of December/)).toBeVisible();
	await page.getByRole('button', { name: 'Next: get it ready' }).click();
	await expect(page).toHaveURL(/\/goal$/);
	await expect(page.getByRole('link', { name: /Saving up to \$5,000/ })).toBeVisible();
	// Nobody else sees it until it's shared, from the change page.
	await expect(page.getByText(/· Just you/)).toBeVisible();
	await page.getByRole('link', { name: 'Edit' }).click();
	await expect(page.getByLabel(/^I’m saving up to/)).toHaveValue('5000');
	await expect(page.getByRole('switch', { name: /Share with home/ })).not.toBeChecked();
	await page.getByText('Share with home', { exact: false }).first().click();
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page).toHaveURL(/\/goal\?year=/);

	// In parts, and the step moves on with them.
	await page.getByRole('link', { name: /^Break it down/ }).click();
	await expect(page.getByLabel('Part 1')).toHaveValue('Look into it');
	await page.getByRole('button', { name: 'Remove Finish the first bit' }).click();
	await page.getByRole('button', { name: 'Save' }).click();
	// Shared, but not a word on Home until it's begun.
	await expect(page.getByRole('link', { name: /^Break it down.*Look into it/ })).toBeVisible();
	await open(page, '/home');
	await expect(page.getByText(`Japan ${run}`)).toHaveCount(0);
	await open(page, '/goal');
	await page.getByRole('button', { name: 'Paint the first eye' }).click();
	await page.getByRole('button', { name: /^Look into it/ }).click();
	await expect(page.getByText(/^Tick one thing off the list, /)).toBeVisible();
	await page.getByRole('button', { name: /^Look into it/ }).click();
	await expect(page.getByText(/^Bring lunch from home, /)).toBeVisible();

	// What it needs, added up without what's already there. The pot only follows when asked.
	await page.getByRole('link', { name: /^What you’ll need/ }).click();
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Thing 1', { exact: true }).fill('Suitcase');
	await page.getByLabel('Rough price of Suitcase').fill('150');
	await page.getByRole('button', { name: 'Add a thing' }).click();
	await page.getByLabel('Thing 2', { exact: true }).fill('Rail pass');
	await page.getByLabel('Rough price of Rail pass').fill('520');
	await expect(page.getByText('About $670 still to get')).toBeVisible();
	await page.getByText('Got it').first().click();
	await expect(page.getByText('About $520 still to get')).toBeVisible();
	// Slipping out before saving doesn't lose it.
	await page.getByRole('link', { name: 'Your goal' }).click();
	await page.getByRole('link', { name: /^What you’ll need/ }).click();
	await expect(page.getByText('About $520 still to get')).toBeVisible();
	await expect(page.getByRole('switch', { name: /Change my savings pot/ })).not.toBeChecked();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await page.getByRole('link', { name: /About \$520 still to get/ }).click();
	// What's left can go on a list, only when they say so. Twice doesn't double it up.
	for (let time = 0; time < 2; time++) {
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('switch', { name: /Add to Lists/ })).not.toBeChecked();
		await page.getByText('Add to Lists', { exact: false }).first().click();
		await expect(page.getByLabel('Which list?')).toHaveValue('Things to get');
		await page.getByLabel('Which list?').fill(`Trip ${run}`);
		await page.getByRole('button', { name: 'Save and add to Lists' }).click();
		// Back on the goal, with the way to the list.
		await expect(page).toHaveURL(/\/goal\?/);
		await page.getByRole('link', { name: 'See the list' }).click();
		await expect(page).toHaveURL(/\/lists\//);
		await expect(page.getByText('Rail pass')).toHaveCount(1);
		await expect(page.getByText('Suitcase')).toHaveCount(0);
		await open(page, time ? '/goal' : '/goal/gear');
	}

	const amount = page.getByLabel('Put away, or took out');
	await amount.fill('200');
	await page.getByRole('button', { name: 'Put in' }).click();
	await expect(page.getByText('$200.00 of $5,000')).toBeVisible();
	await expect(amount).toHaveValue('');
	await amount.fill('900');
	await page.getByRole('button', { name: 'Take out' }).click();
	await expect(page.getByText('There isn’t that much in the pot.')).toBeVisible();

	await open(page, '/money');
	await expect(page.locator('.goal-money')).toContainText('$200 of $5,000 saved');
	await open(page, '/home');
	await expect(page.getByText(`Japan ${run}`)).toBeVisible();
	await expect(page.getByText('$5,000')).toHaveCount(0);

	await open(page, '/goal');
	await page.getByRole('button', { name: 'Let this goal go' }).click();
	await expect(
		page.getByText(
			'The $200.00 in your savings pot stays in Money, with your list of what you need.'
		)
	).toBeVisible();
	await page.getByRole('button', { name: 'Tap again to let it go' }).click();
	// The goal's gone; the pot has a page of its own.
	await expect(page.getByText('That one’s let go')).toBeVisible();
	await page.getByRole('link', { name: 'Your savings are still in Money' }).click();
	await expect(page).toHaveURL(/\/goal\/pot/);
	await expect(page.getByText('Rail pass')).toBeVisible();
	await page.getByLabel('Put away, or took out').fill('50');
	await page.getByRole('button', { name: 'Put in' }).click();
	await expect(page.getByText('$250.00 of $5,000')).toBeVisible();
	await open(page, '/home');
	await expect(page.getByText(`Japan ${run}`)).toHaveCount(0);
	await open(page, '/money');
	await page.locator('.goal-money').click();
	await page.getByRole('button', { name: 'Delete this pot' }).click();
	await page.getByRole('button', { name: 'Tap again to delete it' }).click();
	await expect(page).toHaveURL(/\/money$/);
	await expect(page.locator('.goal-money')).toHaveCount(0);
	expect(errors).toEqual([]);
});
