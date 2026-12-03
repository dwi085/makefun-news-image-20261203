// main.ts — News Image, 3 December 2026.
// Draws one 1024x1024 editorial front page that sums up the day's world
// news (Buffett dies at 96; Kim Jong Un in Beijing; Congress votes to force
// the Epstein files release; plus Kyiv struck, LA storm, oil above $96),
// using only the Node standard library. No network. Deterministic:
// the same bytes are written on every run.
//
// News of Thursday 3 December 2026 (from public news sources that day):
//   1. Warren Buffett, the legendary Berkshire Hathaway investor, died
//      aged 96; tributes poured in from world leaders and markets.
//   2. North Korea's Kim Jong Un arrived in Beijing for his first state
//      visit to China in fifteen years, welcomed by Xi Jinping.
//   3. The US Congress passed a bill forcing the release of the Epstein
//      files; it headed to the President's desk.
//   Also: Russian strikes hit Kyiv (24 killed, German embassy damaged);
//   a powerful storm threatened Los Angeles with flash floods; Brent
//   crude climbed above $96 on Strait of Hormuz shipping fears.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

// ---------------------------------------------------------------- palette
const CREAM: RGB = [246, 241, 227];
const INK: RGB = [22, 22, 22];
const RED: RGB = [166, 30, 36];
const GOLD: RGB = [217, 164, 65];
const GOLD_DARK: RGB = [166, 124, 46];
const NAVY: RGB = [27, 42, 74];
const SLATE: RGB = [34, 48, 60];
const SKIN: RGB = [232, 185, 138];
const SKIN_DARK: RGB = [201, 143, 95];
const HAIR: RGB = [213, 213, 213];
const SUIT: RGB = [35, 35, 42];
const WHITE: RGB = [255, 255, 255];
const PANEL_RED: RGB = [168, 28, 32];
const WALL_RED: RGB = [122, 31, 31];
const CLOUD: RGB = [223, 232, 239];
const STORM_BLUE: RGB = [58, 90, 120];
const RAIN: RGB = [127, 179, 213];
const ORANGE: RGB = [232, 130, 30];
const YELLOW: RGB = [244, 196, 66];
const KYIV_BG: RGB = [43, 43, 43];
const DOME: RGB = [239, 230, 207];

// ---------------------------------------------------------------- PNG out
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePng(rgb: Uint8Array, w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- canvas
class Canvas {
  px: Uint8Array;
  constructor() {
    this.px = new Uint8Array(W * H * 3);
  }
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r * r) this.set(x, y, c);
      }
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
    for (let y = cy - ry; y <= cy + ry; y++) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
  }
  polygon(pts: Array<[number, number]>, c: RGB): void {
    let minY = H;
    let maxY = -1;
    for (const [, y] of pts) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
          xs.push(Math.round(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = xs[k]; x <= xs[k + 1]; x++) this.set(x, y, c);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    const half = Math.floor(t / 2);
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(x0 + (dx * s) / steps);
      const y = Math.round(y0 + (dy * s) / steps);
      for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) this.set(x + i, y + j, c);
    }
  }
  arc(cx: number, cy: number, r: number, a0: number, a1: number, t: number, c: RGB): void {
    const steps = Math.max(8, Math.round(((a1 - a0) * r) / 2));
    for (let s = 0; s <= steps; s++) {
      const a = a0 + ((a1 - a0) * s) / steps;
      this.circle(Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a)), Math.max(1, Math.floor(t / 2)), c);
    }
  }
  star(cx: number, cy: number, rOut: number, rIn: number, points: number, c: RGB): void {
    const pts: Array<[number, number]> = [];
    const n = points * 2;
    for (let i = 0; i < n; i++) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = (Math.PI * i) / points - Math.PI / 2;
      pts.push([Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))]);
    }
    this.polygon(pts, c);
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows of 5 cells, '#' = ink.
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#..##", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", ".###.", ".....", ".....", "....."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  $: ["..#..", ".####", "#.#.#", ".###.", "..#.#", "####.", "..#.."],
  "%": ["##..#", "##.#.", "...#.", "..#..", ".#...", "#.#.#", "#..##"],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "+": [".....", "..#..", "..#..", ".###.", "..#..", "..#..", "....."],
  "\u00b7": [".....", ".....", ".##..", ".##..", ".....", ".....", "....."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(cv: Canvas, s: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row][col] === "#") cv.rect(cx + col * scale, y + row * scale, scale, scale, c);
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentered(cv: Canvas, s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(cv, s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}

// ---------------------------------------------------------------- scene
function drawMasthead(cv: Canvas): void {
  cv.rect(0, 0, W, 150, INK);
  drawTextCentered(cv, "THE WORLD TODAY", W / 2, 30, 7, CREAM);
  drawTextCentered(cv, "THURSDAY \u00b7 3 DECEMBER 2026", W / 2, 100, 3, GOLD);
  cv.rect(0, 150, W, 6, RED);
}

// Warren Buffett portrait, flat editorial style: grey hair, round glasses,
// dark suit, red tie. Headline above, gold caption bar below.
function drawBuffett(cv: Canvas): void {
  const x = 24;
  const y = 176;
  const w = 588;
  const h = 524;
  cv.rect(x, y, w, h, NAVY);
  drawTextCentered(cv, "BUFFETT", x + w / 2, y + 20, 6, CREAM);
  drawTextCentered(cv, "DIES AT 96", x + w / 2, y + 68, 4, GOLD);

  const cx = x + w / 2; // 318
  // suit shoulders
  cv.polygon([[120, 668], [516, 668], [462, 548], [174, 548]], SUIT);
  // shirt + tie
  cv.polygon([[292, 548], [344, 548], [318, 600]], WHITE);
  cv.polygon([[310, 552], [326, 552], [323, 600], [318, 616], [313, 600]], RED);
  // neck
  cv.rect(300, 505, 36, 55, SKIN_DARK);
  // ears
  cv.circle(224, 435, 15, SKIN);
  cv.circle(412, 435, 15, SKIN);
  // grey hair, then face over it so a crescent of hair shows on top
  cv.ellipse(cx, 350, 100, 60, HAIR);
  cv.ellipse(222, 400, 18, 40, HAIR);
  cv.ellipse(414, 400, 18, 40, HAIR);
  cv.ellipse(cx, 435, 92, 105, SKIN);
  // round glasses
  cv.circle(272, 425, 34, INK);
  cv.circle(364, 425, 34, INK);
  cv.circle(272, 425, 28, SKIN);
  cv.circle(364, 425, 28, SKIN);
  cv.line(306, 425, 330, 425, 5, INK);
  cv.line(238, 425, 220, 420, 4, INK);
  cv.line(398, 425, 416, 420, 4, INK);
  // eyes
  cv.circle(272, 428, 5, INK);
  cv.circle(364, 428, 5, INK);
  // eyebrows
  cv.line(244, 384, 300, 380, 5, HAIR);
  cv.line(336, 380, 392, 384, 5, HAIR);
  // nose + gentle smile
  cv.line(318, 442, 313, 470, 4, SKIN_DARK);
  cv.line(313, 470, 322, 474, 4, SKIN_DARK);
  cv.arc(cx, 478, 30, Math.PI * 0.15, Math.PI * 0.85, 5, [138, 90, 59]);
  // gold caption bar
  cv.rect(x, 668, w, 32, GOLD);
  drawTextCentered(cv, "THE ORACLE OF OMAHA \u00b7 1930-2026", x + w / 2, 677, 2, INK);
}

// Kim Jong Un in Beijing: two flags above a Great Wall silhouette.
function drawBeijing(cv: Canvas): void {
  const x = 636;
  const y = 176;
  const w = 364;
  const h = 248;
  cv.rect(x, y, w, h, PANEL_RED);
  drawTextCentered(cv, "KIM IN BEIJING", x + w / 2, y + 12, 4, WHITE);
  drawTextCentered(cv, "FIRST STATE VISIT", x + w / 2, y + 46, 2, [255, 220, 180]);
  drawTextCentered(cv, "TO CHINA IN 15 YEARS", x + w / 2, y + 62, 2, [255, 220, 180]);
  // flag poles
  cv.line(692, 392, 692, 264, 4, [90, 20, 20]);
  cv.line(930, 392, 930, 264, 4, [90, 20, 20]);
  // China flag: red field, one big gold star + four small ones
  cv.rect(696, 268, 84, 52, [222, 0, 0]);
  cv.star(716, 286, 12, 5, 5, GOLD);
  cv.star(744, 278, 5, 2, 5, GOLD);
  cv.star(754, 290, 5, 2, 5, GOLD);
  cv.star(754, 304, 5, 2, 5, GOLD);
  cv.star(744, 314, 5, 2, 5, GOLD);
  // North Korea flag: blue / white / red / white / blue, white disc + red star
  cv.rect(846, 268, 84, 52, [2, 74, 174]);
  cv.rect(846, 277, 84, 5, WHITE);
  cv.rect(846, 282, 84, 24, [237, 0, 19]);
  cv.rect(846, 306, 84, 5, WHITE);
  cv.circle(888, 294, 12, WHITE);
  cv.star(888, 294, 9, 4, 5, [237, 0, 19]);
  // Great Wall silhouette with a watchtower between the flags
  cv.rect(x, 392, w, 32, WALL_RED);
  for (let bx = x; bx < x + w; bx += 22) cv.rect(bx, 380, 11, 12, WALL_RED);
  cv.rect(792, 340, 56, 52, WALL_RED);
  for (let bx = 792; bx < 848; bx += 14) cv.rect(bx, 328, 8, 12, WALL_RED);
  cv.polygon([[788, 328], [852, 328], [820, 308]], WALL_RED);
}

// Epstein files: US Capitol dome + a document stamped RELEASE.
function drawEpstein(cv: Canvas): void {
  const x = 636;
  const y = 448;
  const w = 364;
  const h = 252;
  cv.rect(x, y, w, h, SLATE);
  drawTextCentered(cv, "EPSTEIN FILES", x + w / 2, y + 14, 4, WHITE);
  drawTextCentered(cv, "CONGRESS VOTES TO", x + w / 2, y + 50, 2, [190, 205, 220]);
  drawTextCentered(cv, "FORCE RELEASE", x + w / 2, y + 68, 2, [190, 205, 220]);
  // Capitol dome
  cv.rect(700, 684, 200, 12, DOME);
  for (let i = 0; i < 6; i++) cv.rect(712 + i * 32, 648, 10, 36, DOME);
  cv.rect(700, 640, 200, 8, DOME);
  cv.rect(772, 612, 56, 28, DOME);
  cv.ellipse(800, 612, 62, 44, DOME);
  cv.rect(792, 552, 16, 16, DOME);
  cv.circle(800, 548, 5, DOME);
  // document with red RELEASE stamp
  cv.rect(884, 556, 86, 112, WHITE);
  cv.rect(896, 572, 62, 5, INK);
  cv.rect(896, 586, 62, 5, INK);
  cv.rect(896, 600, 44, 5, INK);
  cv.rect(880, 612, 96, 30, RED);
  cv.rect(884, 616, 88, 22, WHITE);
  drawTextCentered(cv, "RELEASE", 928, 621, 2, RED);
}

// Three small stories along the bottom.
function drawBottomStrip(cv: Canvas): void {
  const y = 724;
  const h = 236;
  const panels: Array<{ x: number; bg: RGB }> = [
    { x: 24, bg: KYIV_BG },
    { x: 354, bg: STORM_BLUE },
    { x: 684, bg: INK },
  ];
  for (const p of panels) cv.rect(p.x, y, 316, h, p.bg);

  // Kyiv: orange blast starburst
  cv.star(182, 800, 55, 22, 12, ORANGE);
  cv.circle(182, 800, 18, YELLOW);
  drawTextCentered(cv, "KYIV STRUCK", 182, 868, 3, WHITE);
  drawTextCentered(cv, "24 KILLED IN RUSSIAN", 182, 906, 2, [220, 220, 220]);
  drawTextCentered(cv, "STRIKES", 182, 928, 2, [220, 220, 220]);

  // Los Angeles storm: cloud + rain
  cv.circle(480, 800, 26, CLOUD);
  cv.circle(512, 786, 32, CLOUD);
  cv.circle(544, 800, 26, CLOUD);
  cv.rect(454, 800, 116, 26, CLOUD);
  cv.line(472, 834, 464, 858, 4, RAIN);
  cv.line(502, 834, 494, 858, 4, RAIN);
  cv.line(532, 834, 524, 858, 4, RAIN);
  drawTextCentered(cv, "LA STORM", 512, 868, 3, WHITE);
  drawTextCentered(cv, "FLOOD WARNING AS", 512, 906, 2, [205, 220, 235]);
  drawTextCentered(cv, "RAINS HIT", 512, 928, 2, [205, 220, 235]);

  // Oil: gold barrel with a dollar sign
  cv.rect(806, 758, 92, 86, GOLD);
  cv.ellipse(852, 758, 46, 10, GOLD);
  cv.rect(806, 772, 92, 8, GOLD_DARK);
  cv.rect(806, 822, 92, 8, GOLD_DARK);
  drawTextCentered(cv, "$", 852, 788, 4, INK);
  drawTextCentered(cv, "OIL ABOVE $96", 842, 868, 3, WHITE);
  drawTextCentered(cv, "BRENT SURGES ON", 842, 906, 2, [220, 220, 220]);
  drawTextCentered(cv, "STRAIT FEARS", 842, 928, 2, [220, 220, 220]);
}

function drawFooter(cv: Canvas): void {
  drawTextCentered(
    cv,
    "ALSO: INDIA PASSES DELIMITATION BILL \u00b7 GUKESH DRAWS GAME 7 \u00b7 MESSI'S MIAMI OUT",
    W / 2,
    976,
    2,
    INK,
  );
}

function main(): void {
  const cv = new Canvas();
  cv.rect(0, 0, W, H, CREAM);
  drawMasthead(cv);
  drawBuffett(cv);
  drawBeijing(cv);
  drawEpstein(cv);
  drawBottomStrip(cv);
  drawFooter(cv);
  const png = encodePng(cv.px, W, H);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/entry.png`, png);
}

main();
