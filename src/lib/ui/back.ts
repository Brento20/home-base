/** Where a screen's back link goes, and what it's called (BackLink.svelte). */
export interface Back {
	href?: string;
	name: string;
	onclick?: (event: MouseEvent) => void;
}
