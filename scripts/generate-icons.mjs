/**
 * Génère les icônes PNG de la PWA (192x192, 512x512, maskable 512x512)
 * sans aucune dépendance externe, uniquement via Node `zlib` + `fs`.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(__dirname, '../public');

// Table CRC32 standard PNG
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

const BG = hexToRgb('#0d0f14');
const GRID = hexToRgb('#1d2432');
const WHITE = hexToRgb('#f8fafc');
const CYAN = hexToRgb('#22d3ee');
const ORANGE = hexToRgb('#f97316');

function blend(dst, idx, rgb, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  const inv = 1 - a;
  dst[idx] = Math.round(dst[idx] * inv + rgb[0] * a);
  dst[idx + 1] = Math.round(dst[idx + 1] * inv + rgb[1] * a);
  dst[idx + 2] = Math.round(dst[idx + 2] * inv + rgb[2] * a);
  dst[idx + 3] = 255;
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - r;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function renderIcon(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.72 : 1.0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      buf[idx] = BG[0];
      buf[idx + 1] = BG[1];
      buf[idx + 2] = BG[2];
      buf[idx + 3] = 255;

      // Coordonnées normalisées centrées sur [0..1]
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Grille géométrique subtile
      const gStep = 0.125;
      const gx = Math.abs(((nx % gStep) + gStep) % gStep - gStep * 0.5) * size;
      const gy = Math.abs(((ny % gStep) + gStep) % gStep - gStep * 0.5) * size;
      if (Math.min(gx, gy) < Math.max(0.75, size * 0.0028)) {
        blend(buf, idx, GRID, 0.45);
      }

      // Espace interne mis à l'échelle pour l'icône maskable
      const u = (nx - 0.5) / scale + 0.5;
      const v = (ny - 0.5) / scale + 0.5;

      // Halo orange subtil central
      const ballDist = Math.hypot(u - 0.54, v - 0.37);
      const glow = Math.exp(-ballDist * ballDist * 40);
      if (glow > 0.01) {
        blend(buf, idx, ORANGE, glow * 0.42);
      }

      // Anneau d'onde de choc orange
      const ringDist = Math.abs(Math.hypot(u - 0.5, v - 0.5) - 0.23);
      const ringWidth = 0.012;
      if (ringDist < ringWidth + 0.008) {
        const a = 1 - Math.max(0, ringDist - ringWidth * 0.5) / 0.01;
        blend(buf, idx, ORANGE, a * 0.65);
      }

      // Traînée énergétique de la balle
      const seg1 = distToSegment(u, v, 0.38, 0.71, 0.54, 0.37);
      if (seg1 < 0.036) {
        const along = Math.max(0, Math.min(1, ((0.71 - v) / (0.71 - 0.37))));
        const a = (1 - seg1 / 0.036) * (0.15 + 0.65 * along);
        blend(buf, idx, ORANGE, a * 0.75);
      }

      // Bouclier / raquette boss (cyan + glow)
      const dTop = sdRoundedRect(u, v, 0.5, 0.22, 0.22, 0.025, 0.022);
      if (dTop < 0.045) {
        const cGlow = dTop > 0 ? Math.exp(-dTop * 75) * 0.55 : 1;
        blend(buf, idx, CYAN, cGlow);
      }

      // Raquette joueur (blanc pur + léger glow)
      const dBot = sdRoundedRect(u, v, 0.5, 0.78, 0.25, 0.028, 0.024);
      if (dBot < 0.04) {
        const wGlow = dBot > 0 ? Math.exp(-dBot * 90) * 0.42 : 1;
        blend(buf, idx, WHITE, wGlow);
      }

      // Balle (blanc pur)
      const dBall = ballDist - 0.046;
      if (dBall < 0.006) {
        const a = dBall <= 0 ? 1 : 1 - dBall / 0.006;
        blend(buf, idx, WHITE, a);
      }
    }
  }

  return encodePng(size, size, buf);
}

mkdirSync(PUBLIC_DIR, { recursive: true });
writeFileSync(resolve(PUBLIC_DIR, 'pwa-192x192.png'), renderIcon(192, false));
writeFileSync(resolve(PUBLIC_DIR, 'pwa-512x512.png'), renderIcon(512, false));
writeFileSync(resolve(PUBLIC_DIR, 'pwa-maskable-512x512.png'), renderIcon(512, true));
console.log('Icônes PWA générées dans public/');
