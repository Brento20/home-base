/** The table, loaded on its own (tools/mahjong-table.ts). `progress` hears how much has arrived, 0..1. */
declare module 'virtual:mahjong-table' {
	export const loadTable: (
		progress?: (fraction: number) => void
	) => Promise<typeof import('./table.js')>;
}
