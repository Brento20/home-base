import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { PAGES, SETTINGS } from './feature-map.js';

/**
 * Nothing gets lost: the app checked against the feature map (feature-map.ts). Every page file
 * is on the map; every page the map says you can tap your way to, you still can, starting from
 * the five tabs; old addresses still land somewhere; every setting still shows on its page.
 *
 * The walk follows links in each page's HTML (fast, and what a person can tap), two pages of each
 * kind at most. It runs twice: as sample mode starts, then with Hevy connected and a training plan
 * built and running, which is when the Training pages appear. FEATURE_MAP_OUT=<file> writes which
 * pages link to which, for the feature map sheet.
 *
 * It leaves a training profile behind (there's no way to clear one), so it runs after the
 * journeys, which start training from scratch: keep this file's name after journeys.spec.ts.
 */

const TABS = ['/', '/plans', '/lists', '/money', '/home'];
// Opened from outside the app, or signing you out: listed, never followed.
const OUTSIDE =
	/^\/(login|signup|forgot|welcome|setup|join|friend|sitter|account\/(password|delete))\b/;

/** Every page file under src/routes, as its address pattern ("/lists/[id]"). */
function pageFiles() {
	const found: string[] = [];
	const walk = (dir: string) => {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) walk(full);
			else if (entry.name === '+page.svelte') {
				const parts = path
					.relative('src/routes', dir)
					.split(path.sep)
					.filter((part) => part && !/^\(.*\)$/.test(part));
				found.push('/' + parts.join('/'));
			}
		}
	};
	walk('src/routes');
	return found;
}

// Static segments win over [params]: /lists/tasks before /lists/[id].
const MATCHERS = PAGES.map((page) => ({
	route: page.route,
	params: (page.route.match(/\[/g) ?? []).length,
	pattern: new RegExp('^' + page.route.replace(/\[[^\]]+\]/g, '[^/]+') + '/?$')
})).sort((a, b) => a.params - b.params);
const routeOf = (pathname: string) =>
	MATCHERS.find((matcher) => matcher.pattern.test(pathname))?.route ?? null;

/** Follows links from `starts`; records, for each page pattern, which pages link to it. */
async function walk(page: Page, starts: string[], links: Map<string, Set<string>>) {
	const queue = [...starts];
	const visited = new Set<string>();
	const perRoute = new Map<string, number>();
	while (queue.length && visited.size < 300) {
		const address = queue.shift()!;
		const route = routeOf(address);
		if (visited.has(address) || !route || (perRoute.get(route) ?? 0) >= 2) continue;
		visited.add(address);
		perRoute.set(route, (perRoute.get(route) ?? 0) + 1);
		const response = await page.request.get(address, { timeout: 20_000 }).catch(() => null);
		if (!response?.ok()) continue;
		const from = routeOf(new URL(response.url()).pathname) ?? address;
		const html = await response.text();
		for (const [, href] of html.matchAll(/<a\b[^>]*?\bhref="(\/[^"]*)"/g)) {
			if (href.startsWith('//')) continue;
			const target = href.replace(/&amp;/g, '&').split(/[?#]/)[0];
			const to = routeOf(target);
			if (!to) continue;
			if (!links.has(to)) links.set(to, new Set());
			links.get(to)!.add(from);
			if (!OUTSIDE.test(target)) queue.push(target);
		}
	}
}

async function connectHevy(page: Page) {
	await page.goto('/profile/preferences/hevy');
	await page.getByLabel('API key').fill('1a2b3c4d-0000-4000-8000-123456789abc');
	await page.getByRole('button', { name: 'Connect', exact: true }).click();
	await expect(page.getByText('Connected', { exact: true })).toBeVisible();
}

async function buildPlan(page: Page) {
	await page.goto('/training/setup');
	// Until the page wakes up, every question shows at once, Build my plan included.
	await page.waitForLoadState('networkidle');
	for (let step = 0; step < 8; step++) {
		if (await page.getByRole('button', { name: 'Build my plan' }).isVisible()) break;
		await page.getByRole('button', { name: 'Next' }).click();
	}
	await page.getByRole('button', { name: 'Build my plan' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your plan');
}

/** Put it back: sample data is shared by every journey. */
async function tidyUp(page: Page) {
	await page.goto('/training/plan');
	const end = page.getByRole('button', { name: 'End this block' });
	if (await end.isVisible()) {
		await end.click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Training');
	}
	await page.goto('/profile/preferences/hevy');
	await page.waitForLoadState('networkidle');
	if (await page.getByRole('button', { name: 'Disconnect', exact: true }).isVisible()) {
		await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
		await page.getByRole('button', { name: 'Disconnect Hevy?' }).click();
		await expect(page.getByLabel('API key')).toBeVisible();
	}
}

test.describe('the feature map', () => {
	test('every page file is on the map, and every page on the map has a file', () => {
		const files = pageFiles().sort();
		const mapped = PAGES.map((page) => page.route).sort();
		expect(
			files.filter((file) => !mapped.includes(file)),
			'pages missing from feature-map.ts'
		).toEqual([]);
		expect(
			mapped.filter((route) => !files.includes(route)),
			'feature-map.ts rows with no page'
		).toEqual([]);
	});

	test('every page you can tap your way to is still reachable from the tabs', async ({ page }) => {
		test.setTimeout(240_000);
		const links = new Map<string, Set<string>>();
		await walk(page, TABS, links);
		try {
			await connectHevy(page);
			await buildPlan(page);
			await walk(page, ['/training/plan'], links);
			// Change this session: inside a session's card on the plan, once it's opened.
			await page.goto('/training/plan');
			await page.waitForLoadState('networkidle');
			await page.locator('.session .head').first().click();
			const change = page.locator('a[href^="/training/plan/"]').first();
			await expect(change).toBeVisible();
			links.set('/training/plan/[key]', new Set(['/training/plan']));
			await page.getByRole('button', { name: 'Start · send to Hevy' }).click();
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Training');
			await walk(page, ['/training'], links);
		} finally {
			await tidyUp(page);
		}

		const tappable = PAGES.filter(
			(entry) => entry.reach === 'link' || (entry.reach === 'after' && entry.area === 'Training')
		);
		const lost = tappable.filter((entry) => !links.has(entry.route)).map((entry) => entry.route);
		expect(lost, 'pages you can no longer tap your way to').toEqual([]);

		if (process.env.FEATURE_MAP_OUT)
			fs.writeFileSync(
				process.env.FEATURE_MAP_OUT,
				JSON.stringify(
					Object.fromEntries(
						PAGES.map((entry) => [entry.route, [...(links.get(entry.route) ?? [])].sort()])
					),
					null,
					1
				)
			);
	});

	test('old addresses still land in the right place', async ({ page }) => {
		for (const entry of PAGES.filter((entry) => entry.reach === 'redirect')) {
			await page.goto(entry.route);
			await expect(page, `${entry.route} should land on ${entry.to}`).toHaveURL(
				new RegExp(`${entry.to}$`)
			);
		}
	});

	test('pages without a fixed way in still open', async ({ page }) => {
		// The ones with an address of their own (no id or token in it).
		const opened = PAGES.filter(
			(entry) => (entry.reach === 'after' || entry.reach === 'direct') && !entry.route.includes('[')
		).filter((entry) => entry.area !== 'Training');
		for (const entry of opened) {
			const response = await page.request.get(entry.route);
			expect(response.status(), entry.route).toBeLessThan(400);
		}
	});

	test('every setting and account action is still on its page', async ({ page }) => {
		test.setTimeout(120_000);
		const groups = [
			...new Set(SETTINGS.map((setting) => `${setting.page}|${setting.opens ?? ''}`))
		];
		for (const group of groups) {
			const [address, opens] = group.split('|');
			const real = address.replace('[groupId]', 'sample-group-place');
			await page.goto(real);
			await page.waitForLoadState('networkidle');
			let scope = page.getByRole('main');
			if (opens) {
				await page.getByRole('button', { name: new RegExp(`^${opens}\\b`) }).click();
				scope = page.getByRole('dialog');
			}
			for (const setting of SETTINGS.filter(
				(entry) => entry.page === address && (entry.opens ?? '') === opens
			))
				await expect(
					scope
						.getByText(setting.label, { exact: false })
						.or(scope.getByRole('link', { name: setting.label }))
						.first(),
					`${setting.label} on ${address}${opens ? ` (${opens})` : ''}`
				).toBeVisible();
		}
	});
});
