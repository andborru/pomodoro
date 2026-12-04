/**
 * Genererer PWA-ikoner for Focusly (192/512 + maskable) som rene PNG-er.
 * Kjøres med `npm run icons` – ingen eksterne avhengigheter.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- PNG-koding ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([length, typeAndData, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- Tegning ---------- */

function hex(color) {
  return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
}

const TOP = hex('#6366f1');
const BOTTOM = hex('#a855f7');

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mix(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

/** Signert avstand til avrundet rektangel (negativ = inni). */
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function inRing(px, py, cx, cy, r, w) {
  const d = Math.hypot(px - cx, py - cy);
  return Math.abs(d - r) < w / 2;
}

/**
 * Tegner Focusly-ikonet: avrundet kvadrat med indigo→fiolett gradient,
 * hvit ring og midtprikk (samme motiv som logoen).
 */
function drawIcon(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const SS = 4; // supersampling
  const hw = size / 2;
  const cornerRadius = size * 0.22;
  const contentScale = maskable ? 0.62 : 1;
  const ringR = size * 0.3 * contentScale;
  const ringW = size * 0.1 * contentScale;
  const dotR = size * 0.08 * contentScale;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = y + (sy + 0.5) / SS;
          // Bakgrunn
          let inside = true;
          if (!maskable) {
            inside = sdRoundRect(px, py, hw, hw, hw, hw, cornerRadius) < 0;
          }
          let color = null;
          if (inside) {
            const t = (px + py) / (2 * size);
            const base = mix(TOP, BOTTOM, t);
            const vignette = 1 - 0.1 * t;
            color = [base[0] * vignette, base[1] * vignette, base[2] * vignette];
            // Hvit ring + prikk
            if (
              inRing(px, py, hw, hw, ringR, ringW) ||
              Math.hypot(px - hw, py - hw) < dotR
            ) {
              color = [255, 255, 255];
            }
          }
          if (color != null) {
            rAcc += color[0];
            gAcc += color[1];
            bAcc += color[2];
            aAcc += 255;
          }
        }
      }
      const samples = SS * SS;
      const alpha = aAcc / samples;
      const index = (y * size + x) * 4;
      if (alpha > 0) {
        rgba[index] = Math.round(rAcc / samples);
        rgba[index + 1] = Math.round(gAcc / samples);
        rgba[index + 2] = Math.round(bAcc / samples);
        rgba[index + 3] = Math.round(alpha);
      }
    }
  }
  return encodePng(size, size, rgba);
}

const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'icon-192.png'), drawIcon(192));
writeFileSync(join(outDir, 'icon-512.png'), drawIcon(512));
writeFileSync(join(outDir, 'maskable-512.png'), drawIcon(512, { maskable: true }));
console.log('PWA-ikoner generert i', outDir);
