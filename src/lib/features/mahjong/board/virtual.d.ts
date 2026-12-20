/** The table, loaded on its own (tools/mahjong-table.ts). */
declare module 'virtual:mahjong-table' {
	export const loadTable: () => Promise<typeof import('./table.js')>;
}
