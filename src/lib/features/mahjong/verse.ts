/**
 * A passage's Chinese as verse columns, or null. Classical verse is set the traditional way, in
 * columns read top to bottom and right to left (CSS writing-mode: vertical-rl), one line to a
 * column and without punctuation, as poems are often printed. Only regular verse qualifies (every
 * line the same length, eight characters at most, eight lines at most); prose and uneven lines stay
 * across the page, where narrow columns would be hard to read.
 */
export function verseColumns(chinese: string): string[] | null {
	const lines = chinese
		.split(/[，。！？；、：,.!?;:]/)
		.map((line) => line.trim())
		.filter(Boolean);
	if (lines.length < 2 || lines.length > 8) return null;
	const length = [...lines[0]].length;
	if (length > 8 || !lines.every((line) => [...line].length === length)) return null;
	return lines;
}
