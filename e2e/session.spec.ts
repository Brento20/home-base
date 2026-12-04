import { expect, test } from '@playwright/test';

/**
 * The sign-in gate in app.html: with the sign-in about to run out, requests sent together wait
 * for one renewal (/session) rather than each renewing with the same token, which Supabase
 * treats as theft and answers by ending the session (seen live as refresh_token_already_used).
 * Sample data has no real sign-in, so the test plants a Supabase-shaped cookie and plays the
 * renewal itself. The service worker is kept out so every request is seen here.
 */
test.use({ serviceWorkers: 'block' });

interface Gate {
	hbSessionLeft(): number;
}

const cookieFor = (expiresAt: number) =>
	'base64-' +
	Buffer.from(JSON.stringify({ access_token: 'x', expires_at: expiresAt })).toString('base64url');

test('requests sent together near the end of a sign-in wait for one renewal', async ({
	page,
	context,
	baseURL
}) => {
	await page.goto('/');
	await expect(page.locator('[data-page]')).toBeVisible();
	// Fetching ahead finishes first: what it sent before the cookie isn't the gate's to hold.
	await page.waitForLoadState('networkidle');
	await page.waitForTimeout(1500);
	await page.waitForLoadState('networkidle');

	const now = Math.floor(Date.now() / 1000);
	const order: string[] = [];
	await page.route('**/session', async (route) => {
		order.push('session');
		await new Promise((resolve) => setTimeout(resolve, 300));
		await route.fulfill({
			status: 200,
			contentType: 'application/json',
			headers: { 'set-cookie': `sb-test-auth-token=${cookieFor(now + 3600)}; Path=/` },
			body: JSON.stringify({ expiresAt: now + 3600 })
		});
	});
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path === '/data' || path === '/realtime' || path.endsWith('__data.json')) order.push(path);
	});

	await context.addCookies([
		{ name: 'sb-test-auth-token', value: cookieFor(now + 60), url: baseURL! }
	]);
	expect(await page.evaluate(() => (window as unknown as Gate).hbSessionLeft())).toBeLessThan(120);

	// What opening the app does at once: data, the live-updates pass, a page's data.
	await page.evaluate(() =>
		Promise.all([
			fetch('/data?d=lists%3Aactive'),
			fetch('/data?d=notes'),
			fetch('/realtime'),
			fetch('/home/__data.json')
		])
	);

	// One renewal, and everything else after it (fetching ahead may add requests of its own).
	expect(order.filter((name) => name === 'session')).toHaveLength(1);
	expect(order[0], JSON.stringify(order)).toBe('session');
	expect(order.length).toBeGreaterThanOrEqual(5);
	expect(await page.evaluate(() => (window as unknown as Gate).hbSessionLeft())).toBeGreaterThan(
		3000
	);

	// With the sign-in fresh again, nothing waits and nothing renews.
	await page.evaluate(() => Promise.all([fetch('/data?d=notes'), fetch('/realtime')]));
	expect(order.filter((name) => name === 'session')).toHaveLength(1);
});

test('signed out, the welcome page and sign up stay put: no reload loop', async ({ page }) => {
	// Signed out, any data request is sent to the welcome page. The welcome page used to fetch the
	// tabs' data ahead, get sent to itself, and reload every couple of seconds, which pulled you
	// off sign up or sign in mid-tap and cleared what you'd typed.
	await page.route('**/data?*', (route) =>
		route.fulfill({ status: 303, headers: { location: '/welcome' } })
	);
	let loads = 0;
	page.on('load', () => (loads += 1));
	await page.goto('/welcome');
	await page.waitForTimeout(4000);
	expect(loads).toBe(1);

	await page.getByRole('link', { name: 'Sign up' }).click();
	await expect(page).toHaveURL(/\/signup$/);
	await page.getByLabel('Email').fill('chris@example.com');
	await page.waitForTimeout(4000);
	await expect(page).toHaveURL(/\/signup$/);
	await expect(page.getByLabel('Email')).toHaveValue('chris@example.com');
	expect(loads).toBe(1);
});
