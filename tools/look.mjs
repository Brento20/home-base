/**
 * Photographs of pages as an iPhone shows them, on sample data, side by side in one picture.
 *
 *   npm run look -- /plans /money               light and dark
 *   npm run look -- / --dark --full             one mode, the whole page's length
 *   npm run look -- /lists --text 23 --width 320  Larger Text on a small phone
 *
 * Writes test-results/look/sheet.png (and each page on its own beside it), and prints any page
 * that errored or is wider than the screen. It starts its own server, always in sample mode, so
 * it never touches the real home. Addresses with an id: open the list page first and copy one.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const value = (name, fallback) =>
	has(name) ? Number(args[args.indexOf(`--${name}`) + 1]) : fallback;
const pages = args.filter((arg) => arg.startsWith('/'));
if (!pages.length) {
	console.log('Which pages? npm run look -- /plans /money [--dark|--light] [--full] [--text 23]');
	process.exit(1);
}
const width = value('width', 393);
const text = value('text', 0);
const modes = has('dark') ? ['dark'] : has('light') ? ['light'] : ['light', 'dark'];

const PORT = 5199;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = 'test-results/look';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const server = spawn(
	'npx',
	['vite', 'dev', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
	{
		stdio: 'ignore',
		detached: true,
		// Sample mode, whatever .env says.
		env: { ...process.env, SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', ANTHROPIC_API_KEY: '' }
	}
);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const shots = [];
try {
	for (let tries = 0; ; tries++) {
		if (
			await fetch(`${BASE}/health`).then(
				() => true,
				() => false
			)
		)
			break;
		if (tries > 120) throw new Error('The dev server never answered');
		await new Promise((done) => setTimeout(done, 500));
	}
	for (const mode of modes) {
		const context = await browser.newContext({
			viewport: { width, height: 852 },
			deviceScaleFactor: 2,
			hasTouch: true,
			isMobile: true,
			colorScheme: mode,
			reducedMotion: 'reduce',
			serviceWorkers: 'block'
		});
		const page = await context.newPage();
		page.on('pageerror', (error) => console.log(`ERROR ${page.url()} ${error.message}`));
		for (const path of pages) {
			const answer = await page.goto(BASE + path, { waitUntil: 'networkidle' });
			if ((answer?.status() ?? 200) >= 400) console.log(`${answer.status()} ${path}`);
			if (text)
				await page.evaluate((size) => {
					document.documentElement.style.setProperty('font-size', `${size}px`, 'important');
					if (size >= 23) document.documentElement.dataset.textSize = 'large';
				}, text);
			await page.waitForTimeout(600);
			const wide = await page.evaluate(() => document.documentElement.scrollWidth);
			if (wide > width) console.log(`WIDE  ${path} is ${wide}px across`);
			const file = `${OUT}/${String(shots.length).padStart(2, '0')}-${mode}.png`;
			await page.screenshot({ path: file, fullPage: has('full') });
			shots.push({ file, label: `${path} ${mode}` });
		}
		await context.close();
	}

	// The sheet: small enough to look at in one go, up to six across.
	const across = Math.min(6, pages.length > 1 ? pages.length : shots.length);
	const sheet = await browser.newPage({ viewport: { width: across * 330 + 10, height: 600 } });
	await sheet.setContent(
		`<style>body{margin:5px;background:#777;display:grid;grid-template-columns:repeat(${across},320px);gap:10px;font:13px sans-serif;color:#fff}img{display:block;width:320px}</style>` +
			shots
				.map(
					({ file, label }) =>
						`<div>${label}<img src="data:image/png;base64,${readFileSync(file).toString('base64')}"></div>`
				)
				.join('')
	);
	await sheet.screenshot({ path: `${OUT}/sheet.png`, fullPage: true });
	console.log(`${shots.length} pictures: ${OUT}/sheet.png`);
} finally {
	await browser.close();
	try {
		process.kill(-server.pid);
	} catch {
		server.kill();
	}
}
