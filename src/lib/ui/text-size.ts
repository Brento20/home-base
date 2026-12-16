/**
 * Larger Text: when the phone's text size is well past the default (XXL and up: body at 21px or
 * more, against 17px), the root gets data-text-size="large", and layouts that set things side by
 * side or cut words off with an ellipsis let them wrap and stack instead (base.css and the
 * components that need it). 1rem is the phone's body size (base.css), so a hidden 1rem box is
 * measured, and watched: iOS changes it live when Text Size changes.
 */
export const LARGE_TEXT_PX = 21;

export function isLargeText(rootPx: number) {
	return rootPx >= LARGE_TEXT_PX;
}

export function watchTextSize(root = document.documentElement) {
	const probe = document.createElement('div');
	probe.setAttribute('aria-hidden', 'true');
	probe.style.cssText =
		'position:absolute;visibility:hidden;pointer-events:none;width:1rem;height:0;top:0;left:0';
	document.body.append(probe);
	const apply = () => {
		if (isLargeText(probe.getBoundingClientRect().width)) root.dataset.textSize = 'large';
		else delete root.dataset.textSize;
	};
	apply();
	const observer = new ResizeObserver(apply);
	observer.observe(probe);
	return () => {
		observer.disconnect();
		probe.remove();
	};
}
