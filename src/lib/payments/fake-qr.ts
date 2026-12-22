import 'server-only';
import { createHash } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';

// Simulated Pix only: a QR-looking PNG (NOT scannable) derived from the payload, so the page and the email look real.
export function fakeQrPngBase64(payload: string, modules = 29, scale = 8): string {
  const seed = createHash('sha256').update(payload).digest();
  const quiet = 4;
  const n = modules + quiet * 2;
  const size = n * scale;
  const dark = (x: number, y: number): boolean => {
    const mx = x - quiet, my = y - quiet;
    if (mx < 0 || my < 0 || mx >= modules || my >= modules) return false;
    for (const [fx, fy] of [[0, 0], [modules - 7, 0], [0, modules - 7]]) {
      const dx = mx - fx, dy = my - fy;
      if (dx >= -1 && dx <= 7 && dy >= -1 && dy <= 7) {
        if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
        return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
      }
    }
    const bit = (mx * 31 + my * 17 + mx * my) % (seed.length * 8);
    return ((seed[bit >> 3] >> (bit & 7)) & 1) === 1;
  };
  const raw = Buffer.alloc((size + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size + 1)] = 0;
    for (let x = 0; x < size; x++) raw[y * (size + 1) + 1 + x] = dark(Math.floor(x / scale), Math.floor(y / scale)) ? 0 : 255;
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0; // 8-bit grayscale
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
  return png.toString('base64');
}
