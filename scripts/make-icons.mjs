// Renders the toolbar icon (an arrow dropping into a tray) to public/icon/*.png.
// No image libraries: shapes are rasterised with supersampling and written as raw PNG.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const BG = [79, 70, 229]; // indigo-600
const FG = [255, 255, 255];
const STROKE = 0.1;
const SEGMENTS = [
  // tray
  [0.2, 0.56, 0.2, 0.8],
  [0.2, 0.8, 0.8, 0.8],
  [0.8, 0.8, 0.8, 0.56],
  // arrow
  [0.5, 0.16, 0.5, 0.62],
  [0.32, 0.45, 0.5, 0.63],
  [0.68, 0.45, 0.5, 0.63],
];

function distToSegment(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function inRoundedSquare(x, y, r = 0.22) {
  const cx = Math.min(Math.max(x, r), 1 - r);
  const cy = Math.min(Math.max(y, r), 1 - r);
  return Math.hypot(x - cx, y - cy) <= r;
}

/** `pad` is transparent margin in pixels on each side (the artwork fills the rest). */
function render(size, pad = 0) {
  const ss = 4;
  const art = size - 2 * pad;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [0]; // filter: none
    for (let x = 0; x < size; x++) {
      let bg = 0;
      let fg = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x - pad + (sx + 0.5) / ss) / art;
          const v = (y - pad + (sy + 0.5) / ss) / art;
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          if (!inRoundedSquare(u, v)) continue;
          bg++;
          if (SEGMENTS.some((s) => distToSegment(u, v, s) <= STROKE / 2)) fg++;
        }
      }
      const n = ss * ss;
      const a = bg / n;
      const f = bg ? fg / bg : 0;
      row.push(...BG.map((c, i) => Math.round(c * (1 - f) + FG[i] * f)), Math.round(a * 255));
    }
    rows.push(Buffer.from(row));
  }
  return png(size, Buffer.concat(rows));
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icon', { recursive: true });
for (const size of SIZES) writeFileSync(`public/icon/${size}.png`, render(size));
// The Chrome Web Store wants 96×96 artwork centred in a 128×128 image with transparent padding.
mkdirSync('store', { recursive: true });
writeFileSync('store/icon-128.png', render(128, 16));
console.log(
  `Wrote ${SIZES.map((s) => `public/icon/${s}.png`).join(', ')} and store/icon-128.png`,
);
