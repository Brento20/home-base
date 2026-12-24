import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { lazyGame } from './tools/lazy-game.js';

export default defineConfig({
	plugins: [
		// The games' own code, each as a file loaded only when it's opened.
		lazyGame('mahjong-table', 'src/lib/features/mahjong/board/table.ts'),
		lazyGame('bin-chicken', 'src/lib/features/binchicken/game/engine.ts'),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Hosted on Cloudflare Workers; wrangler.jsonc holds the deploy settings.
			adapter: adapter(),

			// The whole app as one script and one stylesheet (about 250 KB and 35 KB compressed):
			// opening it is a handful of requests, not ninety, and every page's code is on the phone
			// from then on, so moving between pages never waits for code. A phone's connection is
			// slow to start each request, not to carry the bytes.
			output: { bundleStrategy: 'single' },

			/*
			 * Content Security Policy: only this app's own scripts run, each page with a fresh
			 * nonce (SvelteKit adds it to its own scripts; app.html's inline scripts carry
			 * %sveltekit.nonce%). Styles allow inline, for Svelte's style: directives. Supabase and
			 * Claude are called from the server, so the page talks to itself, except for one
			 * Realtime socket to Supabase that only hears which data changed (src/lib/data/realtime.ts).
			 * 'wasm-unsafe-eval' lets the mahjong table's physics (Rapier, WebAssembly shipped with
			 * the app) compile; it allows WebAssembly only, never eval() of JavaScript.
			 */
			csp: {
				mode: 'nonce',
				directives: {
					'default-src': ['self'],
					'script-src': ['self', 'wasm-unsafe-eval'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:', 'blob:'],
					'font-src': ['self', 'data:'],
					'connect-src': ['self', 'wss://*.supabase.co'],
					'manifest-src': ['self'],
					'worker-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none'],
					'upgrade-insecure-requests': true
				}
			}
		})
	],
	// Unit tests sit beside the code they test (`*.test.ts`); the end-to-end walk is in e2e/.
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});
