// U-041: every picture the rooms are made of on one sheet, without a browser: npx tsx tools/visual/roomSheet.mjs [out.png]
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { PICTURE_IDS, PICTURE_PX as N, paintPicture } from '../../src/sim/render/roomPictures.ts';

const COLS = 8;
const rows = Math.ceil(PICTURE_IDS.length / COLS);
const [W, H] = [COLS * (N + 6), rows * (N + 6)];
const raw = Buffer.alloc((W * 3 + 1) * H, 0x60);
for (let y = 0; y < H; y++) raw[y * (W * 3 + 1)] = 0;
PICTURE_IDS.forEach((id, i) => {
  const px = paintPicture(id);
  const [x0, y0] = [(i % COLS) * (N + 6), Math.floor(i / COLS) * (N + 6)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = ((N - 1 - y) * N + x) * 4;
    const a = px[k + 3] / 255;
    const at = (y0 + y) * (W * 3 + 1) + 1 + (x0 + x) * 3;
    for (let q = 0; q < 3; q++) raw[at + q] = Math.min(255, px[k + q] + 0x60 * (1 - a));
  }
});
const chunk = (type, data) => {
  const b = Buffer.concat([Buffer.from(type), data]);
  const [len, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
  len.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(b) >>> 0);
  return Buffer.concat([len, b, crc]);
};
const head = Buffer.alloc(13);
head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
const out = process.argv[2] ?? 'room-sheet.png';
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(`${out}: ${PICTURE_IDS.map((id, i) => `${i + 1} ${id}`).join(', ')}`);
