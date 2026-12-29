/**
 * The browser the tools drive: Playwright's own when it's been installed, otherwise the Chrome
 * already on this computer. (The journeys pick the same way, in playwright.config.ts.)
 */
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

export const launchBrowser = (options = {}) =>
	chromium.launch({
		...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
		...options
	});
