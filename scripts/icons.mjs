// Draws the app icons (PNG) with no dependencies: a navy tile with a gold-and-cream target at the top
// and two cream number tiles below, joined by a gold plus: two tiles forging toward the target.
// Run it only when the icon design changes, then run scripts/build.mjs.
//
//   node scripts/icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/icons');

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BG = hex('#F5F3EF'), TILE = hex('#2E3A59'), CREAM = hex('#FFFDF8'), EDGE = hex('#C9C2B4'), GOLD = hex('#F5B301'), RED = hex('#D93A3F');

// Signed distance helpers (negative inside), in a 0..1 design space.
const sdCircle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
function sdRoundRect(x, y, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2 - r, hh = (y1 - y0) / 2 - r;
  const dx = Math.abs(x - cx) - hw, dy = Math.abs(y - cy) - hh;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}
// A bar of half-length h and half-width w centred on (cx, cy), turned by angle a.
function sdBar(x, y, cx, cy, h, w, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c;
  return sdRoundRect(u, v, -h, -w, h, w, w * 0.6);
}
const union = (...fs) => (x, y) => Math.min(...fs.map((f) => f(x, y)));


// The picture: list of [sdf, colour] painted in order. `s` scales the content toward the centre.
function scene(full, s) {
  const k = (v) => 0.5 + (v - 0.5) * s;
  const layers = [];
  if (full) layers.push([() => -1, BG]);
  layers.push([(x, y) => sdRoundRect(x, y, k(0.06), k(0.06), k(0.94), k(0.94), 0.2 * s), TILE]);
  // The target: rings around a bullseye.
  const cx = k(0.5), cy = k(0.33);
  [[0.2, GOLD], [0.155, CREAM], [0.11, RED], [0.065, CREAM], [0.03, RED]].forEach(([r, c]) => layers.push([(x, y) => sdCircle(x, y, cx, cy, r * s), c]));
  // Two tiles with a plus between them.
  const tile = (x0) => {
    const X0 = k(x0), Y0 = k(0.6), X1 = k(x0 + 0.27), Y1 = k(0.87);
    layers.push([(x, y) => sdRoundRect(x, y - 0.018 * s, X0, Y0, X1, Y1, 0.06 * s), EDGE]);
    layers.push([(x, y) => sdRoundRect(x, y, X0, Y0, X1, Y1, 0.06 * s), CREAM]);
  };
  tile(0.13); tile(0.6);
  const px = k(0.5), py = k(0.735);
  layers.push([union((x, y) => sdBar(x, y, px, py, 0.06 * s, 0.018 * s, 0), (x, y) => sdBar(x, y, px, py, 0.06 * s, 0.018 * s, Math.PI / 2)), GOLD]);
  // Dots on the tiles stand in for numbers: three on the left, two on the right.
  [[0.205, 0.68], [0.265, 0.735], [0.325, 0.79]].forEach(([dx, dy]) => layers.push([(x, y) => sdCircle(x, y, k(dx), k(dy), 0.026 * s), TILE]));
  [[0.69, 0.68], [0.78, 0.79]].forEach(([dx, dy]) => layers.push([(x, y) => sdCircle(x, y, k(dx), k(dy), 0.026 * s), TILE]));
  return layers;
}

function render(size, layers, opaque) {
  const px = Buffer.alloc(size * size * 4);
  const N = 4; // 4 x 4 samples per pixel for smooth edges
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < N; sj++) for (let si = 0; si < N; si++) {
        const x = (i + (si + 0.5) / N) / size, y = (j + (sj + 0.5) / N) / size;
        let c = null;
        for (const [sd, col] of layers) if (sd(x, y) <= 0) c = col;
        if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }
      }
      const n = N * N, o = (j * size + i) * 4;
      if (a) { px[o] = Math.round(r / (a / 255)); px[o + 1] = Math.round(g / (a / 255)); px[o + 2] = Math.round(b / (a / 255)); }
      px[o + 3] = opaque ? 255 : Math.round(a / n);
    }
  }
  return png(size, px);
}

// Minimal PNG encoder (RGBA, 8 bit).
function png(size, px) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xFFFFFFFF; for (const x of buf) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon-192.png'), render(192, scene(false, 1)));
fs.writeFileSync(path.join(out, 'icon-512.png'), render(512, scene(false, 1)));
// Maskable: full-bleed background, content inside the central safe zone.
fs.writeFileSync(path.join(out, 'icon-maskable-512.png'), render(512, scene(true, 0.78), true));
// iPhone home screen: opaque, iOS rounds the corners itself.
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), render(180, scene(true, 0.9), true));
console.log('Icons written to docs/icons/');
