/**
 * The tray's sizes, in tile widths, shared by the tray itself, the physics (its walls are the
 * timber's inner edge, so nothing slides over the wood) and the landings. Kept apart so the tests
 * can read it without loading three.js.
 */

export const TRAY = {
	/** The middle of the felt the tiles wash in (the rack takes the front of the tray). */
	z: -0.605,
	/** From that middle to the timber, across and along. */
	halfWidth: 1.81,
	halfLength: 3.345,
	/** The middle of the whole tray, for the camera. */
	middle: -0.26,
	rack: { z: 3.1, step: 0.53, floor: 0.08, scale: 0.34 }
};

/** Where the nth pair found (from 0) stands on the rack. */
export const rackX = (n: number) => (n - 2.5) * TRAY.rack.step;
