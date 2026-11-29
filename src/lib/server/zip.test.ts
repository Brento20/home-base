import { describe, expect, it } from 'vitest';
import { crc32, zipStream } from './zip.js';

const bytes = (text: string) => new TextEncoder().encode(text);

async function collect(stream: ReadableStream<Uint8Array>) {
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads a stored zip back through its central directory, checking each file's CRC and size. */
function readZip(zip: Uint8Array) {
	const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
	const end = zip.length - 22;
	expect(view.getUint32(end, true)).toBe(0x06054b50);
	const count = view.getUint16(end + 10, true);
	let at = view.getUint32(end + 16, true);
	const files: { name: string; data: Uint8Array }[] = [];
	for (let i = 0; i < count; i += 1) {
		expect(view.getUint32(at, true)).toBe(0x02014b50);
		const crc = view.getUint32(at + 16, true);
		const size = view.getUint32(at + 24, true);
		const nameLength = view.getUint16(at + 28, true);
		const local = view.getUint32(at + 42, true);
		const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength));
		expect(view.getUint32(local, true)).toBe(0x04034b50);
		const start = local + 30 + view.getUint16(local + 26, true);
		const data = zip.subarray(start, start + size);
		expect(crc32(data)).toBe(crc);
		files.push({ name, data });
		at += 46 + nameLength;
	}
	return files;
}

describe('zipStream', () => {
	it('crc32 matches the standard check value', () => {
		expect(crc32(bytes('123456789'))).toBe(0xcbf43926);
	});

	it('writes every file it can read, skipping the ones that fail', async () => {
		const zip = await collect(
			zipStream([
				{ name: 'work expenses.csv', load: async () => bytes('Date,What\r\n2025-08-14,Ink\r\n') },
				{
					name: 'receipts/2025-08-14 Café ink 84.95.jpg',
					load: async () => new Uint8Array([1, 2, 3])
				},
				{ name: 'missing.jpg', load: async () => null },
				{ name: 'broken.jpg', load: async () => Promise.reject(new Error('gone')) }
			])
		);
		const files = readZip(zip);
		expect(files.map((file) => [file.name, file.data.length])).toEqual([
			['work expenses.csv', 27],
			['receipts/2025-08-14 Café ink 84.95.jpg', 3]
		]);
		expect(new TextDecoder().decode(files[0].data)).toContain('Ink');
	});

	it('an empty zip is still a zip', async () => {
		const zip = await collect(zipStream([]));
		expect(readZip(zip)).toEqual([]);
	});
});
