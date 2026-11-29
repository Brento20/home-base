/**
 * A zip file, written as it streams: each entry is fetched, written and let go before the next,
 * so a year of receipts never sits in a Worker's memory at once. Entries are stored, not
 * compressed: photos and PDFs are already compressed, so deflating them saves nothing and costs
 * time. Names are UTF-8 (flag bit 11), which every current unzipper reads.
 */

export interface ZipEntry {
	name: string;
	/** The file's bytes, or null to leave it out (it couldn't be read). */
	load: () => Promise<Uint8Array | null>;
}

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let n = 0; n < 256; n += 1) {
		let c = n;
		for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		table[n] = c >>> 0;
	}
	return table;
})();

export function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

/** The time in the old DOS format zip files use, in local (Sydney-ish) terms the files were made. */
function dosTime(date: Date) {
	const time =
		(date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
	const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
	return { time, day };
}

const UTF8_NAMES = 0x0800;

export function zipStream(entries: ZipEntry[], made = new Date()): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	const { time, day } = dosTime(made);
	const central: Uint8Array[] = [];
	let offset = 0;
	let count = 0;
	let index = 0;

	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			// One entry per pull, so the reader's pace sets how much is in memory.
			while (index < entries.length) {
				const entry = entries[index++];
				const bytes = await entry.load().catch(() => null);
				if (!bytes) continue;
				const name = encoder.encode(entry.name);
				const crc = crc32(bytes);

				const local = new Uint8Array(30 + name.length);
				const head = new DataView(local.buffer);
				head.setUint32(0, 0x04034b50, true);
				head.setUint16(4, 20, true); // version needed: 2.0
				head.setUint16(6, UTF8_NAMES, true);
				head.setUint16(8, 0, true); // stored
				head.setUint16(10, time, true);
				head.setUint16(12, day, true);
				head.setUint32(14, crc, true);
				head.setUint32(18, bytes.length, true);
				head.setUint32(22, bytes.length, true);
				head.setUint16(26, name.length, true);
				head.setUint16(28, 0, true);
				local.set(name, 30);

				const record = new Uint8Array(46 + name.length);
				const dir = new DataView(record.buffer);
				dir.setUint32(0, 0x02014b50, true);
				dir.setUint16(4, 20, true); // made by
				dir.setUint16(6, 20, true); // needed
				dir.setUint16(8, UTF8_NAMES, true);
				dir.setUint16(10, 0, true);
				dir.setUint16(12, time, true);
				dir.setUint16(14, day, true);
				dir.setUint32(16, crc, true);
				dir.setUint32(20, bytes.length, true);
				dir.setUint32(24, bytes.length, true);
				dir.setUint16(28, name.length, true);
				dir.setUint32(42, offset, true);
				record.set(name, 46);
				central.push(record);

				offset += local.length + bytes.length;
				count += 1;
				controller.enqueue(local);
				controller.enqueue(bytes);
				return;
			}

			// The directory, then its end record.
			let size = 0;
			for (const record of central) {
				controller.enqueue(record);
				size += record.length;
			}
			const end = new Uint8Array(22);
			const tail = new DataView(end.buffer);
			tail.setUint32(0, 0x06054b50, true);
			tail.setUint16(8, count, true);
			tail.setUint16(10, count, true);
			tail.setUint32(12, size, true);
			tail.setUint32(16, offset, true);
			controller.enqueue(end);
			controller.close();
		}
	});
}
