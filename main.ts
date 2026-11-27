// The World in One Day — Friday 27 November 2026.
//
// A Node 22 program (standard library only, no network) that draws one
// 1024x1024 PNG summing up the world's news of Friday 27 November 2026.
// The design is a bold newspaper front page in teal and orange: a huge
// headline, a big 3D globe as the centrepiece, six colourful story panels
// (four stories each), a "more headlines" panel, paper planes flying around
// the globe, and an orange world-map strip with region labels at the bottom.
// Everything is drawn by code into an RGB buffer — no photographs, no system
// fonts, no external files. Running it twice writes identical bytes.
//
// Run it with: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// It writes out/entry.png.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------------------
// PNG output: signature, IHDR, a single IDAT (zlib), IEND. CRC32 per chunk.
// ---------------------------------------------------------------------------

const CRC: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC.push(c >>> 0);
}

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  const sum = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  out.writeUInt32BE(crc32(sum), 8 + data.length);
  return out;
}

function writePNG(width: number, height: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Canvas: a 1024x1024 RGB buffer and small drawing helpers.
// ---------------------------------------------------------------------------

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const TEAL: RGB = [10, 74, 90];
const TEAL_DARK: RGB = [7, 52, 64];
const TEAL_MID: RGB = [14, 96, 112];
const CREAM: RGB = [255, 244, 214];
const YELLOW: RGB = [255, 176, 32];
const ORANGE: RGB = [255, 122, 26];
const CORAL: RGB = [255, 107, 74];
const PANEL_Y: RGB = [255, 196, 66];
const PANEL_O: RGB = [255, 158, 44];
const PANEL_C: RGB = [255, 127, 80];
const INK: RGB = [16, 52, 74];
const WHITE: RGB = [255, 255, 255];
const OCEAN: RGB = [23, 105, 160];
const OCEAN_D: RGB = [16, 80, 128];
const OCEAN_L: RGB = [44, 140, 190];
const LAND: RGB = [96, 168, 92];
const LAND2: RGB = [196, 164, 96];
const CLOUD: RGB = [240, 248, 250];
const SHADOW: RGB = [0, 0, 0];

function put(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(i, j, c);
}

function hline(x0: number, x1: number, y: number, c: RGB): void {
  const a = Math.min(x0, x1);
  const b = Math.max(x0, x1);
  for (let x = a; x <= b; x++) put(x, y, c);
}

function vline(x: number, y0: number, y1: number, c: RGB): void {
  const a = Math.min(y0, y1);
  const b = Math.max(y0, y1);
  for (let y = a; y <= b; y++) put(x, y, c);
}

// Bresenham line.
function seg(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    put(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// Scanline fill of a polygon. Optional circular clip (globe).
function fillPoly(pts: [number, number][], c: RGB, clip?: { cx: number; cy: number; r: number }): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) {
        if (clip) {
          const dx = x - clip.cx;
          const dy = y - clip.cy;
          if (dx * dx + dy * dy > clip.r * clip.r) continue;
        }
        put(x, y, c);
      }
    }
  }
}

function outlinePoly(pts: [number, number][], c: RGB): void {
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    seg(x0, y0, x1, y1, c);
  }
}

function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) put(x, y, c);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, clip?: { cx: number; cy: number; r: number }): void {
  for (let y = cy - ry; y <= cy + ry; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (clip) {
        const gx = x - clip.cx;
        const gy = y - clip.cy;
        if (gx * gx + gy * gy > clip.r * clip.r) continue;
      }
      put(x, y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 720; a++) {
    const t = (a * Math.PI) / 360;
    put(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}

function shade(c: RGB, f: number): RGB {
  return [
    Math.max(0, Math.min(255, Math.round(c[0] * f))),
    Math.max(0, Math.min(255, Math.round(c[1] * f))),
    Math.max(0, Math.min(255, Math.round(c[2] * f))),
  ];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

// ---------------------------------------------------------------------------
// Type: a 5x7 bitmap font, drawn by hand. Each glyph is seven row masks;
// bit 4 is the leftmost column, bit 0 the rightmost. All text is capitals.
// ---------------------------------------------------------------------------

const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8],
  ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8],
  '-': [0, 0, 0, 14, 0, 0, 0],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '%': [25, 26, 2, 4, 8, 11, 19],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 6, 4, 0, 4],
  '&': [12, 18, 20, 8, 21, 18, 13],
  $: [4, 15, 20, 14, 5, 30, 4],
  '"': [10, 10, 0, 0, 0, 0, 0],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '•': [0, 0, 14, 14, 14, 0, 0],
  '*': [0, 4, 21, 14, 21, 4, 0],
};

const GW = 5;
const GH = 7;

function glyph(ch: string): number[] {
  return FONT[ch] ?? FONT['?'];
}

function drawText(x: number, y: number, text: string, s: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    const rows = glyph(ch);
    for (let r = 0; r < GH; r++) {
      const mask = rows[r];
      for (let col = 0; col < GW; col++) {
        if ((mask >> (4 - col)) & 1) rect(cx + col * s, y + r * s, s, s, c);
      }
    }
    cx += (GW + 1) * s;
  }
}

function textW(text: string, s: number): number {
  return text.length * (GW + 1) * s - s;
}

function centred(y: number, text: string, s: number, c: RGB): void {
  drawText(Math.round((W - textW(text, s)) / 2), y, text, s, c);
}

function drawTextRight(x: number, y: number, text: string, s: number, c: RGB): void {
  drawText(x - textW(text, s), y, text, s, c);
}

// Wrap a string to lines that fit maxW pixels at scale s (break at spaces).
function wrap(text: string, s: number, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur === '' ? w : cur + ' ' + w;
    if (textW(test, s) <= maxW) {
      cur = test;
    } else {
      if (cur !== '') lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// Continents: coarse longitude/latitude outlines, written from the map.
// Used twice: orthographic on the globe, equirectangular on the map strip.
// ---------------------------------------------------------------------------

type LonLat = [number, number];
const CONTINENTS: LonLat[][] = [
  // North America
  [[-168, 66], [-158, 58], [-145, 60], [-132, 56], [-125, 49], [-124, 41],
   [-118, 34], [-111, 26], [-104, 20], [-96, 16], [-90, 14], [-85, 11],
   [-80, 8], [-78, 7], [-83, 10], [-87, 13], [-91, 14], [-95, 17],
   [-97, 21], [-97, 26], [-93, 30], [-88, 30], [-82, 27], [-80, 32],
   [-76, 35], [-73, 40], [-69, 44], [-64, 45], [-59, 47], [-56, 50],
   [-61, 54], [-66, 59], [-73, 62], [-80, 63], [-88, 65], [-96, 67],
   [-105, 68], [-115, 69], [-125, 70], [-135, 70], [-148, 71], [-158, 71], [-168, 66]],
  // Greenland
  [[-55, 60], [-45, 60], [-36, 64], [-28, 68], [-20, 72], [-22, 76],
   [-32, 78], [-45, 78], [-55, 76], [-58, 70], [-55, 60]],
  // South America
  [[-79, 8], [-77, 3], [-80, -4], [-77, -12], [-71, -18], [-70, -25],
   [-72, -32], [-73, -40], [-74, -48], [-72, -53], [-68, -55], [-65, -50],
   [-62, -42], [-58, -35], [-52, -30], [-46, -24], [-40, -18], [-36, -10],
   [-35, -6], [-39, -3], [-44, -2], [-50, 0], [-55, 4], [-60, 7],
   [-66, 10], [-72, 11], [-76, 10], [-79, 8]],
  // Africa
  [[-17, 15], [-15, 21], [-10, 28], [-5, 35], [0, 36], [10, 37],
   [20, 32], [30, 31], [35, 28], [38, 22], [40, 18], [43, 12],
   [48, 10], [51, 11], [46, 5], [42, 0], [40, -6], [38, -12],
   [36, -18], [33, -25], [30, -30], [26, -33], [20, -35], [16, -30],
   [14, -22], [12, -16], [10, -8], [9, -2], [9, 4], [4, 6],
   [-5, 5], [-10, 7], [-15, 10], [-17, 15]],
  // Europe
  [[-10, 36], [-9, 38], [-9, 43], [-2, 44], [-4, 48], [-1, 50],
   [3, 52], [7, 54], [8, 57], [11, 59], [6, 61], [10, 64],
   [14, 67], [19, 70], [25, 71], [30, 70], [30, 66], [25, 63],
   [21, 59], [19, 56], [24, 57], [28, 59], [30, 61], [26, 63],
   [22, 64], [18, 66], [14, 67], [10, 64], [8, 60], [8, 57],
   [4, 53], [0, 50], [-4, 48], [-2, 44], [-9, 43], [-10, 36]],
  // United Kingdom
  [[-5, 50], [-3, 53], [-5, 56], [-3, 58], [-1, 57], [0, 53], [1, 51], [-2, 50], [-5, 50]],
  // Asia
  [[30, 36], [36, 36], [36, 32], [40, 30], [44, 29], [48, 30], [52, 28],
   [56, 26], [60, 25], [64, 25], [68, 23], [72, 20], [76, 17], [80, 13],
   [80, 9], [77, 8], [80, 7], [84, 12], [88, 18], [91, 22], [94, 18],
   [97, 14], [100, 8], [103, 2], [105, 2], [106, 8], [108, 12], [106, 16],
   [104, 20], [102, 24], [105, 28], [108, 32], [112, 34], [116, 36], [120, 38],
   [122, 40], [124, 42], [128, 44], [130, 46], [132, 48], [135, 50], [138, 52],
   [140, 55], [142, 58], [145, 60], [150, 60], [155, 60], [158, 62], [160, 65],
   [162, 68], [165, 69], [170, 66], [175, 65], [178, 65], [180, 66], [175, 68],
   [170, 70], [165, 70], [160, 71], [155, 72], [150, 72], [145, 73], [140, 73],
   [135, 74], [130, 73], [125, 74], [120, 74], [115, 74], [110, 75], [105, 75],
   [100, 76], [95, 76], [90, 75], [85, 75], [80, 74], [75, 73], [70, 72],
   [65, 70], [60, 69], [60, 65], [58, 60], [55, 55], [52, 50], [50, 46],
   [48, 42], [45, 40], [42, 38], [40, 36], [36, 36], [33, 36], [30, 36]],
  // Japan
  [[130, 31], [132, 33], [134, 34], [136, 35], [138, 35], [140, 36], [141, 38],
   [141, 40], [140, 42], [142, 44], [144, 44], [143, 42], [141, 40], [139, 38],
   [137, 36], [135, 34], [133, 33], [130, 31]],
  // Australia
  [[113, -22], [114, -30], [115, -35], [118, -35], [124, -33], [129, -32],
   [132, -32], [135, -35], [138, -35], [140, -38], [145, -38], [150, -37],
   [153, -32], [153, -27], [150, -23], [146, -19], [142, -15], [142, -11],
   [141, -13], [136, -12], [135, -15], [132, -11], [130, -13], [126, -14],
   [122, -17], [118, -20], [114, -22], [113, -22]],
  // New Zealand
  [[167, -45], [170, -44], [173, -42], [174, -41], [176, -38], [178, -38],
   [175, -40], [174, -41], [171, -42], [168, -44], [167, -45]],
  // Madagascar
  [[44, -16], [47, -15], [50, -16], [50, -20], [47, -24], [44, -25], [43, -20], [44, -16]],
  // Sumatra
  [[95, 5], [100, 0], [104, -3], [106, -6], [104, -6], [100, -2], [96, 3], [95, 5]],
  // Java
  [[105, -6], [110, -7], [114, -8], [114, -9], [108, -8], [105, -6]],
  // Borneo
  [[109, 1], [112, 3], [116, 4], [118, 2], [117, -2], [114, -4], [110, -3], [109, 1]],
  // New Guinea
  [[131, -1], [136, -2], [141, -3], [146, -6], [147, -9], [142, -8], [138, -7], [134, -4], [131, -1]],
];

// ---------------------------------------------------------------------------
// The globe: orthographic projection centred on the Atlantic, so the
// Americas show on the left and Europe/Africa on the right.
// ---------------------------------------------------------------------------

const GX = 512;
const GY = 415;
const GR = 190;
const LON0 = (-30 * Math.PI) / 180;
const LAT0 = (20 * Math.PI) / 180;
const SIN0 = Math.sin(LAT0);
const COS0 = Math.cos(LAT0);

function globePoint(lon: number, lat: number): [number, number, number] {
  const lo = (lon * Math.PI) / 180;
  const la = (lat * Math.PI) / 180;
  const cosC = SIN0 * Math.sin(la) + COS0 * Math.cos(la) * Math.cos(lo - LON0);
  const x = GX + GR * Math.cos(la) * Math.sin(lo - LON0);
  const y = GY - GR * (COS0 * Math.sin(la) - SIN0 * Math.cos(la) * Math.cos(lo - LON0));
  return [Math.round(x), Math.round(y), cosC];
}

function drawGlobe(): void {
  const clip = { cx: GX, cy: GY, r: GR };
  // Soft drop shadow.
  disc(GX + 10, GY + 12, GR, shade(TEAL_DARK, 0.55));
  // Ocean: vertical gradient, light at the top.
  for (let y = GY - GR; y <= GY + GR; y++) {
    const dy = y - GY;
    const half = Math.sqrt(Math.max(0, GR * GR - dy * dy));
    const t = (y - (GY - GR)) / (2 * GR);
    const c = mix(OCEAN_L, OCEAN_D, t);
    for (let x = Math.ceil(GX - half); x <= Math.floor(GX + half); x++) put(x, y, c);
  }
  // Faint graticule: a few meridians and parallels.
  for (let lon = -150; lon <= 150; lon += 30) {
    let prev: [number, number] | null = null;
    for (let lat = -80; lat <= 80; lat += 4) {
      const [x, y, cosC] = globePoint(lon, lat);
      if (cosC <= 0.02) {
        prev = null;
        continue;
      }
      if (prev) seg(prev[0], prev[1], x, y, shade(OCEAN, 0.85));
      prev = [x, y];
    }
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    let prev: [number, number] | null = null;
    for (let lon = -180; lon <= 180; lon += 4) {
      const [x, y, cosC] = globePoint(lon, lat);
      if (cosC <= 0.02) {
        prev = null;
        continue;
      }
      if (prev) seg(prev[0], prev[1], x, y, shade(OCEAN, 0.85));
      prev = [x, y];
    }
  }
  // Continents: keep only the visible points of each outline.
  for (const poly of CONTINENTS) {
    const pts: [number, number][] = [];
    for (const [lon, lat] of poly) {
      const [x, y, cosC] = globePoint(lon, lat);
      if (cosC > 0.03) pts.push([x, y]);
    }
    if (pts.length < 3) continue;
    fillPoly(pts, LAND, clip);
    outlinePoly(pts, shade(LAND, 0.72));
  }
  // A few tan desert patches on the visible land (Sahara, Arabia, Australia).
  // Kept small so they read as dry regions, not blobs.
  const deserts: [number, number, number, number][] = [
    [8, 22, 12, 5],
    [45, 24, 8, 4],
    [134, -25, 10, 5],
  ];
  for (const [lon, lat, rx, ry] of deserts) {
    const [x, y, cosC] = globePoint(lon, lat);
    if (cosC <= 0.05) continue;
    ellipse(x, y, rx, ry, LAND2, clip);
  }
  // Clouds: small white clusters, each a few overlapping puffs.
  const cloudPuffs: [number, number, number, number][] = [
    [455, 295, 26, 7],
    [478, 300, 20, 6],
    [500, 292, 16, 5],
    [600, 325, 28, 7],
    [622, 330, 18, 6],
    [425, 465, 24, 6],
    [448, 470, 16, 5],
    [585, 495, 26, 7],
    [608, 500, 18, 5],
    [515, 555, 22, 6],
    [535, 560, 14, 5],
    [650, 415, 20, 6],
    [668, 420, 13, 5],
    [380, 375, 18, 5],
    [398, 380, 12, 4],
    [560, 250, 20, 6],
    [580, 255, 14, 5],
  ];
  for (const [cx, cy, rx, ry] of cloudPuffs) ellipse(cx, cy, rx, ry, CLOUD, clip);
  // Rim.
  ring(GX, GY, GR, TEAL_DARK);
  ring(GX, GY, GR - 1, TEAL_DARK);
}

// ---------------------------------------------------------------------------
// The flat world-map strip at the bottom: orange band, dark map silhouette.
// ---------------------------------------------------------------------------

const STRIP_Y0 = 845;
const STRIP_Y1 = 980;
const MAP2_X0 = 30;
const MAP2_X1 = 994;
const MAP2_Y0 = 852;
const MAP2_Y1 = 938;

function flatPoint(lon: number, lat: number): [number, number] {
  const x = MAP2_X0 + ((lon + 180) / 360) * (MAP2_X1 - MAP2_X0);
  const y = MAP2_Y0 + ((78 - lat) / 138) * (MAP2_Y1 - MAP2_Y0);
  return [Math.round(x), Math.round(y)];
}

function drawMapStrip(): void {
  rect(0, STRIP_Y0, W, STRIP_Y1 - STRIP_Y0, ORANGE);
  // Diagonal facet shading on the band, like the concept.
  for (let x = 0; x < W; x += 4) {
    const shadeX = (x * 7) % 240;
    if (shadeX < 120) {
      for (let y = STRIP_Y0; y < MAP2_Y0; y++) put(x, y, shade(ORANGE, 0.94));
    }
  }
  for (const poly of CONTINENTS) {
    const pts = poly.map(([lon, lat]) => flatPoint(lon, lat));
    fillPoly(pts, TEAL_DARK);
  }
  hline(0, W - 1, STRIP_Y0, TEAL_DARK);
  hline(0, W - 1, STRIP_Y1 - 1, TEAL_DARK);
}

// ---------------------------------------------------------------------------
// Paper planes: a dart of two triangles, rotated and scaled.
// ---------------------------------------------------------------------------

function rotPoint(x: number, y: number, ang: number): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [x * c - y * s, x * s + y * c];
}

function plane(cx: number, cy: number, size: number, deg: number, cA: RGB, cB: RGB): void {
  const ang = (deg * Math.PI) / 180;
  const k = size / 14;
  const p = (x: number, y: number): [number, number] => {
    const [rx, ry] = rotPoint(x, y, ang);
    return [Math.round(cx + rx * k), Math.round(cy + ry * k)];
  };
  const nose = p(15, 0);
  const wl = p(-11, -10);
  const wr = p(-11, 10);
  const mid = p(1, 0);
  fillPoly([nose, wl, mid], cA);
  fillPoly([nose, mid, wr], cB);
}

// ---------------------------------------------------------------------------
// Story panels: a coloured card with a folded corner, a header, and stories
// each told in two short lines (headline + detail).
// ---------------------------------------------------------------------------

interface StoryLine {
  a: string;
  b: string;
}

function panel(
  x: number,
  y: number,
  w: number,
  h: number,
  fill: RGB,
  title: string,
  stories: StoryLine[],
  startNum: number,
): void {
  rect(x + 5, y + 6, w, h, shade(TEAL_DARK, 0.6));
  rect(x, y, w, h, fill);
  // Folded corner, top right.
  fillPoly(
    [
      [x + w - 24, y],
      [x + w, y],
      [x + w, y + 24],
    ],
    shade(fill, 0.72),
  );
  fillPoly(
    [
      [x + w - 24, y],
      [x + w, y + 24],
      [x + w - 24, y + 24],
    ],
    CREAM,
  );
  drawText(x + 12, y + 12, title, 2, INK);
  hline(x + 12, x + w - 14, y + 34, shade(fill, 0.62));
  let cy = y + 44;
  for (let i = 0; i < stories.length; i++) {
    const n = startNum + i;
    const s = stories[i];
    const numW = textW(`${n}. `, 1);
    drawText(x + 12, cy, `${n}.`, 1, CORAL);
    drawText(x + 12 + numW, cy, s.a, 1, INK);
    drawText(x + 12 + numW, cy + 11, s.b, 1, INK);
    cy += 28;
    if (i < stories.length - 1) hline(x + 12, x + w - 14, cy - 6, shade(fill, 0.82));
  }
}

// ---------------------------------------------------------------------------
// The 32 stories of Friday 27 November 2026, grouped into six panels plus
// a "more headlines" panel. Every one happened, or was first reported, on
// 27 November 2026 (see STORIES.md for sources).
// ---------------------------------------------------------------------------

const PANELS: { title: string; fill: RGB; stories: StoryLine[] }[] = [
  {
    title: 'WORLD',
    fill: PANEL_Y,
    stories: [
      { a: 'ZELENSKY: US TOO FOCUSED', b: 'ON MIDEAST, NOT RUSSIA' },
      { a: "TRUMP: PUTIN 'WANTS A DEAL'", b: 'TO END UKRAINE WAR' },
      { a: 'TWO ITALIANS KILLED', b: 'IN KUWAIT STRIKE; IRAN DENIES' },
      { a: 'HAMAS OFFICIAL AMONG 8', b: 'KILLED IN GAZA STRIKES' },
    ],
  },
  {
    title: 'EUROPE',
    fill: PANEL_O,
    stories: [
      { a: 'EU SUMMIT ENDS IN DISARRAY', b: 'BUDGET, UKRAINE LOAN STALLED' },
      { a: 'NEW UK-EU TREATY HAS', b: '10-YEAR TERMINATION CLAUSE' },
      { a: "GERMAN DEALER 'SUPPLIED", b: 'CHANNEL SMUGGLING GANGS' },
      { a: 'FRENCH STUDENTS PLAN', b: 'MASS PROTESTS OVER REFORMS' },
    ],
  },
  {
    title: 'ASIA-PACIFIC',
    fill: PANEL_C,
    stories: [
      { a: 'NZ COALITION ONE SEAT SHORT', b: 'OF MAJORITY IN FINAL COUNT' },
      { a: 'HASINA RETURN PUTS', b: 'BANGLADESH ON EDGE' },
      { a: 'JAPAN EYES $350B', b: 'FIVE-YEAR DEFENCE PLAN' },
      { a: 'TOKYO INFLATION HITS', b: '16-MONTH HIGH' },
    ],
  },
  {
    title: 'MARKETS',
    fill: PANEL_Y,
    stories: [
      { a: 'NIKKEI +0.7%, BRENT $96.14', b: 'DOLLAR SET FOR 3RD GAIN' },
      { a: 'UK CAR OUTPUT UP 4.8%', b: 'IN OCTOBER, SMMT SAYS' },
      { a: 'NVIDIA UNEASE AS S&P', b: 'PUTS RATING UNDER REVIEW' },
      { a: "ASIA'S BIG AI BET", b: 'ON NVIDIA; HUANG RETURNS' },
    ],
  },
  {
    title: 'AMERICAS & AFRICA',
    fill: PANEL_O,
    stories: [
      { a: 'ARGENTINA BARS CENTRAL BANK', b: 'FROM PRINTING MONEY' },
      { a: 'DR CONGO QUIZZES UGANDA', b: 'GENERAL OVER THREATS' },
      { a: 'NEPAL MOURNS CITIZEN KILLED', b: 'IN HOUTHI REFINERY STRIKE' },
      { a: 'MYANMAR DEFIES PART OF', b: 'ICJ GENOCIDE RULING' },
    ],
  },
  {
    title: 'WEATHER & HEALTH',
    fill: PANEL_Y,
    stories: [
      { a: 'THANKSGIVING STORM: 900K', b: 'LOSE POWER IN US' },
      { a: 'HIV JAB REACHES AFRICA', b: 'HOPE FOR MILLIONS' },
      { a: "NHS WARNS OF 'HORRIBLE", b: "FLU SPIKE' IN HOSPITALS" },
      { a: "CHINA FINDS 'SUPERGIANT'", b: 'GOLD HAUL, $300B' },
    ],
  },
];

const MORE: StoryLine[] = [
  { a: 'IBIZA TANKER CAPSIZES', b: 'ONE KILLED, 7,000T DIESEL' },
  { a: 'BANGKOK REFINERY BLAST', b: 'INJURES NINE, THREE CRITICAL' },
  { a: 'EGYPT ARRESTS DRIVER', b: 'IN TANKER CRASH, 31 DEAD' },
  { a: 'DEPARDIEU TO STAND TRIAL', b: 'FOR ALLEGED RAPE' },
  { a: 'SRI LANKA A BEAT INDIA A', b: 'REACH ASIA CUP FINAL' },
  { a: 'NZ 77-1 AT LUNCH IN', b: '2ND TEST V INDIA' },
  { a: 'PALACE BEAT REAL SOCIEDAD', b: '2-1 IN EUROPA LEAGUE' },
  { a: 'JUVENTUS BEAT OMONIA', b: '4-1 IN EUROPA LEAGUE' },
];

// ---------------------------------------------------------------------------
// Compose the front page.
// ---------------------------------------------------------------------------

function drawPage(): void {
  rect(0, 0, W, H, TEAL);
  // Subtle dot grid on the teal field.
  for (let y = 8; y < H; y += 26) {
    for (let x = 8 + ((y / 26) % 2) * 13; x < W; x += 26) {
      put(x, y, TEAL_MID);
      put(x + 1, y, TEAL_MID);
    }
  }

  // Headline, with a hard offset shadow for depth.
  const head = 'THE WORLD IN ONE DAY';
  drawText(Math.round((W - textW(head, 7)) / 2) + 4, 22, head, 7, TEAL_DARK);
  drawText(Math.round((W - textW(head, 7)) / 2), 18, head, 7, YELLOW);
  centred(92, '24 HOURS • 8 BILLION STORIES • 1 PLANET • FRIDAY, NOV 27, 2026', 2, CREAM);
  hline(60, W - 60, 118, shade(YELLOW, 0.75));

  // The globe, centre stage.
  drawGlobe();

  // Paper planes circling the globe, placed in the open gaps so the
  // panels never cover them. Two also overlap the globe's edge, flying
  // in front of it.
  plane(310, 185, 42, -28, ORANGE, YELLOW);
  plane(715, 185, 42, 28, YELLOW, ORANGE);
  plane(335, 350, 34, -60, CORAL, YELLOW);
  plane(690, 350, 34, 60, ORANGE, CORAL);
  plane(512, 210, 28, 90, YELLOW, ORANGE);
  plane(150, 780, 38, -150, ORANGE, YELLOW);
  plane(870, 780, 38, 150, YELLOW, ORANGE);

  // Six story panels: three left, three right.
  const px0 = 26;
  const px1 = 732;
  const pw = 266;
  const py = [150, 342, 534];
  const ph = 180;
  let n = 1;
  for (let i = 0; i < 3; i++) {
    const p = PANELS[i];
    panel(px0, py[i], pw, ph, p.fill, p.title, p.stories, n);
    n += p.stories.length;
  }
  for (let i = 3; i < 6; i++) {
    const p = PANELS[i];
    panel(px1, py[i - 3], pw, ph, p.fill, p.title, p.stories, n);
    n += p.stories.length;
  }

  // "More headlines" panel, centred below the globe.
  const mx = 308;
  const my = 648;
  const mw = 408;
  const mh = 182;
  rect(mx + 5, my + 6, mw, mh, shade(TEAL_DARK, 0.6));
  rect(mx, my, mw, mh, PANEL_O);
  fillPoly(
    [
      [mx + mw - 24, my],
      [mx + mw, my],
      [mx + mw, my + 24],
    ],
    shade(PANEL_O, 0.72),
  );
  fillPoly(
    [
      [mx + mw - 24, my],
      [mx + mw, my + 24],
      [mx + mw - 24, my + 24],
    ],
    CREAM,
  );
  drawText(mx + 12, my + 12, 'MORE HEADLINES', 2, INK);
  hline(mx + 12, mx + mw - 14, my + 34, shade(PANEL_O, 0.62));
  const colW = Math.floor((mw - 24 - 14) / 2);
  for (let col = 0; col < 2; col++) {
    let cy = my + 44;
    const cx = mx + 12 + col * (colW + 14);
    for (let i = 0; i < 4; i++) {
      const idx = col * 4 + i;
      const s = MORE[idx];
      const num = 25 + idx;
      const numW = textW(`${num}. `, 1);
      drawText(cx, cy, `${num}.`, 1, CORAL);
      drawText(cx + numW, cy, s.a, 1, INK);
      drawText(cx + numW, cy + 11, s.b, 1, INK);
      cy += 28;
      if (i < 3) hline(cx, cx + colW, cy - 6, shade(PANEL_O, 0.82));
    }
  }

  // World-map strip, region labels, and the markets footer.
  drawMapStrip();
  const regions = ['ASIA', 'EUROPE', 'AFRICA', 'AMERICAS', 'OCEANIA'];
  for (let i = 0; i < regions.length; i++) {
    const cx = Math.round(((i + 0.5) * W) / regions.length);
    const t = regions[i];
    drawText(cx - Math.round(textW(t, 2) / 2), 950, t, 2, TEAL_DARK);
    if (i > 0) vline(Math.round((i * W) / regions.length), 946, 972, TEAL_DARK);
  }
  centred(992, 'NIKKEI +0.7% • BRENT $96.14 • DOLLAR UP • TOKYO INFLATION 16-MO HIGH', 2, CREAM);
}

// ---------------------------------------------------------------------------
// Entry point: draw, then write entry.png next to the output directory.
// ---------------------------------------------------------------------------

function main(): void {
  drawPage();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? 'out';
  mkdirSync(outDir, { recursive: true });
  const png = writePNG(W, H, px);
  writeFileSync(join(outDir, 'entry.png'), png);
}

main();
