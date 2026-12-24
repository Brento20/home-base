/** The game, loaded on its own (tools/lazy-game.ts). `progress` hears how much has arrived, 0..1. */
declare module 'virtual:bin-chicken' {
	export const load: (
		progress?: (fraction: number) => void
	) => Promise<typeof import('./engine.js')>;
}
