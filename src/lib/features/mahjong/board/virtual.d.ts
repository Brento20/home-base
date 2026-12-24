/** The table, loaded on its own (tools/lazy-game.ts). `progress` hears how much has arrived, 0..1. */
declare module 'virtual:mahjong-table' {
	export const load: (
		progress?: (fraction: number) => void
	) => Promise<typeof import('./table.js')>;
}
