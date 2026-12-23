import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: '' }));
const { askForJson, askWithSearch } = await import('./ai.js');

const answer = (message: unknown) => new Response(JSON.stringify(message), { status: 200 });
const fetcher = vi.fn<typeof fetch>();
const sent = (call = 0) => JSON.parse(String(fetcher.mock.calls[call][1]?.body));
const ask = { system: 's', content: 'c', schema: { type: 'object' } };

beforeEach(() => vi.stubGlobal('fetch', fetcher));
afterEach(() => {
	fetcher.mockReset();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('asking Claude', () => {
	it('leaves room to think on top of a short answer', async () => {
		fetcher.mockResolvedValue(
			answer({
				stop_reason: 'end_turn',
				content: [{ type: 'thinking' }, { type: 'text', text: '{"clue":"Boils the water"}' }]
			})
		);
		expect(await askForJson({ ...ask, maxTokens: 100 })).toEqual({ clue: 'Boils the water' });
		expect(sent().max_tokens).toBeGreaterThanOrEqual(4000);
		expect(sent().output_config).toEqual({
			effort: 'low',
			format: { type: 'json_schema', schema: ask.schema }
		});
		expect(sent()).not.toHaveProperty('maxTokens');
		expect(sent()).not.toHaveProperty('format');
	});

	it('is null, and says why in the log, when the answer’s cut off or refused', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		fetcher.mockResolvedValueOnce(answer({ stop_reason: 'max_tokens', content: [] }));
		expect(await askForJson(ask)).toBeNull();
		fetcher.mockResolvedValueOnce(new Response('overloaded', { status: 529 }));
		expect(await askForJson(ask)).toBeNull();
		expect(log).toHaveBeenCalledTimes(2);
	});

	it('carries a paused search on, and keeps the pages it cited', async () => {
		const paused = [{ type: 'server_tool_use' }];
		fetcher.mockResolvedValueOnce(answer({ stop_reason: 'pause_turn', content: paused }));
		fetcher.mockResolvedValueOnce(
			answer({
				stop_reason: 'end_turn',
				content: [{ type: 'text', text: '{"found":true}', citations: [{ url: 'https://a.au/' }] }]
			})
		);
		expect(await askWithSearch({ system: 's', content: 'c' })).toEqual({
			text: '{"found":true}',
			sources: ['https://a.au/']
		});
		expect(sent(1).messages[1]).toEqual({ role: 'assistant', content: paused });
	});
});
