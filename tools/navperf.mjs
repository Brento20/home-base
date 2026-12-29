/**
 * How smooth the app is on a phone-ish machine: a 4× slower CPU, an iPhone-sized screen and a
 * 300 ms wait on every screen's data (about what a phone on 4G sees). Run against a local
 * build in sample mode:
 *
 *   npm run build && npx wrangler dev --port 8787 --ip 127.0.0.1
 *   node tools/navperf.mjs [--snow] [--delay 300] [--base http://127.0.0.1:8787]
 *
 * Reports, per tab change: how long from the tap until the slide starts (waiting on data and
 * code), and until it has finished. Then, sitting still on Today for five seconds: how busy
 * the main thread is and how much the page repaints (the snow and the backdrop drift).
 */
import { devices } from '@playwright/test';
import { launchBrowser } from './browser.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const at = args.indexOf(`--${name}`);
	return at < 0 ? fallback : args[at + 1];
};
const BASE = flag('base', 'http://127.0.0.1:8787');
const DELAY = Number(flag('delay', '300'));
const SNOW = args.includes('--snow');
const ROUNDS = Number(flag('rounds', '2'));

const { defaultBrowserType: _, ...phone } = devices['iPhone 15'];
const browser = await launchBrowser();
// The service worker fetches for itself, out of reach of page.route's delay, so it's off here.
const context = await browser.newContext({ ...phone, hasTouch: true, serviceWorkers: 'block' });
await context.addCookies([
	{
		name: 'hb-display',
		value: encodeURIComponent(JSON.stringify({ snowGlobe: SNOW })),
		url: BASE
	}
]);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

// Every screen's data waits DELAY ms, as it would on a phone.
await page.route(/\/data\?|\/__data\.json/, async (route) => {
	await new Promise((resolve) => setTimeout(resolve, DELAY));
	await route.continue();
});

// Times each navigation: when the slide starts (startViewTransition is called once the data is
// in) and when it ends.
await page.addInitScript(() => {
	const log = (window.__nav = []);
	const start = document.startViewTransition?.bind(document);
	if (!start) return;
	document.startViewTransition = (update) => {
		const entry = log[log.length - 1];
		if (entry) entry.start = performance.now();
		const transition = start(update);
		transition.finished.finally(() => entry && (entry.end = performance.now()));
		return transition;
	};
	// From the moment a finger lands (which is when the link starts loading its data).
	addEventListener(
		'touchstart',
		(event) => {
			if (event.target.closest?.('a')) log.push({ tap: performance.now() });
		},
		{ capture: true, passive: true }
	);
});

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(4500); // past the launch screen, with every tab's data in

const tabs = ['/plans', '/lists', '/money', '/home', '/'];
const rows = [];
for (let round = 0; round < ROUNDS; round++) {
	for (const href of tabs) {
		// A finger: down, a moment (a real tap takes about 90 ms), then up and the click.
		const box = await page.locator(`nav a[href="${href}"]`).first().boundingBox();
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
		await page.waitForTimeout(90);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await page.waitForFunction(
			() => {
				const last = window.__nav.at(-1);
				return last?.end;
			},
			null,
			{ timeout: 10_000 }
		);
		const last = await page.evaluate(() => window.__nav.at(-1));
		rows.push({
			round: round + 1,
			to: href,
			'tap→slide': Math.round(last.start - last.tap),
			'tap→settled': Math.round(last.end - last.tap)
		});
		await page.waitForTimeout(700);
	}
}
console.log(`\nTab changes (CPU 4×, data ${DELAY} ms, snow ${SNOW ? 'on' : 'off'})`);
console.table(rows);

// Sitting still on Today.
await page.waitForTimeout(1000);
await browser.startTracing(page, {
	categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline']
});
await page.waitForTimeout(5000);
const trace = JSON.parse((await browser.stopTracing()).toString());
const events = trace.traceEvents;
const main = events.find(
	(event) => event.name === 'thread_name' && event.args?.name === 'CrRendererMain'
);
const total = (names, onMain = true) =>
	events
		.filter(
			(event) =>
				names.includes(event.name) &&
				event.ph === 'X' &&
				(!onMain || (main && event.tid === main.tid && event.pid === main.pid))
		)
		.reduce((sum, event) => sum + (event.dur ?? 0), 0) / 1000;
const busy = total(['RunTask']);
console.log(`\nStill on Today for 5 s (CPU 4×, snow ${SNOW ? 'on' : 'off'})`);
console.table({
	'main thread busy (ms)': Math.round(busy),
	'busy %': Math.round(busy / 50),
	'script (ms)': Math.round(total(['FunctionCall', 'FireAnimationFrame'])),
	'style + layout (ms)': Math.round(total(['UpdateLayoutTree', 'Layout'])),
	'paint (ms)': Math.round(total(['Paint', 'PrePaint'])),
	'raster, all threads (ms)': Math.round(total(['RasterTask'], false))
});

await browser.close();
