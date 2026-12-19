/** Who's bringing what: the shape and limits shared by the plan page and the server. */
export const BRING_LABEL_MAX = 80;

export interface BringItem {
	id: string;
	label: string;
	/** Who's bringing it, or null while it's up for grabs. */
	claimedBy: string | null;
	/** Who put it on the list. */
	addedBy: string | null;
}
