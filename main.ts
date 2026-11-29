// The World in One Day — 28 November 2026
// A program that draws a one-page newspaper front page summing up seven
// verified world-news stories from Saturday 28 November 2026 and writes it
// as a 1024x1024 PNG to $MAKEFUN_OUTPUT_DIR/entry.png.
// Node standard library only. No network, no image files, fully
// deterministic: the same bytes come out of every run.
//
// Stories (all verified against AP / Reuters / ABC / AFP reporting):
//  1. Kunar, Afghanistan — school blast kills 10, wounds 110 (AP, 28 Nov)
//  2. Ukraine — record drone night; Kyiv offers Black Sea ceasefire (28 Nov)
//  3. Taiwan — local elections and nuclear referendum; 33 Chinese warplanes
//  4. Victoria, Australia — Coalition landslide ends 12 years of Labor
//  5. Spain — final rallies before Sunday's snap general election
//  6. Kenya — cult leader Mackenzie guilty over 123 Shakahola deaths
//  7. Germany — Bundestag passes record EUR 556bn 2027 budget

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER: RGB = [247, 242, 231];
const INK: RGB = [22, 22, 22];
const RED: RGB = [164, 31, 31];
const BLUE: RGB = [28, 77, 143];
const GREY: RGB = [112, 106, 92];
const PANEL: RGB = [238, 232, 216];
const CREAM: RGB = [255, 252, 244];

type RGB = [number, number, number];

// ------------------------------------------------------------- framebuffer
const fb = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  fb[i * 3] = PAPER[0];
  fb[i * 3 + 1] = PAPER[1];
  fb[i * 3 + 2] = PAPER[2];
}

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  fb[o] = c[0];
  fb[o + 1] = c[1];
  fb[o + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
  }
}

function frame(x: number, y: number, w: number, h: number, c: RGB, t: number): void {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}

function hline(x: number, y: number, w: number, c: RGB, t = 1): void {
  rect(x, y, w, t, c);
}

function vline(x: number, y: number, h: number, c: RGB, t = 1): void {
  rect(x, y, t, h, c);
}

// Bresenham line.
function line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (t === 1) setPx(x, y, c);
    else rect(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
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

function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r) setPx(cx + x, cy + y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
  for (let a = 0; a < 360; a += 1) {
    const rad = (a * Math.PI) / 180;
    for (let k = 0; k < t; k++) {
      setPx(Math.round(cx + (r - k) * Math.cos(rad)), Math.round(cy + (r - k) * Math.sin(rad)), c);
    }
  }
}

// ------------------------------------------------------------ 5x7 bitmap font
// Each glyph is 7 rows; each row is a 5-bit mask, bit 4 = leftmost pixel.
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "%": [0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "*": [0, 0x04, 0x15, 0x0e, 0x15, 0x04, 0],
  "#": [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  "@": [0x0e, 0x11, 0x17, 0x15, 0x16, 0x10, 0x0e],
};

const CHAR_W = 6; // 5 glyph pixels + 1 spacing, in font units
const CHAR_H = 7;

function textWidth(text: string, scale: number): number {
  return text.length * CHAR_W * scale;
}

function drawChar(x: number, y: number, ch: string, scale: number, c: RGB): void {
  const g = FONT[ch] ?? FONT[" "];
  for (let row = 0; row < 7; row++) {
    const bits = g[row];
    for (let col = 0; col < 5; col++) {
      if (bits & (1 << (4 - col))) {
        rect(x + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    drawChar(cx, y, ch, scale, c);
    cx += CHAR_W * scale;
  }
}

function drawTextCentered(y: number, text: string, scale: number, c: RGB, cx0 = 0, cx1 = W): void {
  const x = cx0 + Math.floor((cx1 - cx0 - textWidth(text, scale)) / 2);
  drawText(x, y, text, scale, c);
}

// Greedy word wrap to at most maxChars per line.
function wrap(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(" ").filter((w) => w.length > 0);
    let cur = "";
    for (const w of words) {
      if (cur.length === 0) {
        cur = w;
      } else if (cur.length + 1 + w.length <= maxChars) {
        cur += " " + w;
      } else {
        out.push(cur);
        cur = w;
      }
    }
    if (cur.length > 0) out.push(cur);
  }
  return out;
}

function drawPara(x: number, y: number, text: string, scale: number, maxChars: number, c: RGB, leading: number): number {
  const lines = wrap(text, maxChars);
  lines.forEach((ln, i) => drawText(x, y + i * leading, ln, scale, c));
  return y + lines.length * leading;
}

// --------------------------------------------------------------- pictograms
// Each draws a small line-art icon inside a 64x64 box at (x, y).
function iconBlast(x: number, y: number, c: RGB): void {
  const cx = x + 32;
  const cy = y + 32;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const r1 = i % 2 === 0 ? 30 : 16;
    line(cx, cy, Math.round(cx + r1 * Math.cos(a)), Math.round(cy + r1 * Math.sin(a)), c, 2);
  }
  disc(cx, cy, 9, RED);
  disc(cx - 20, cy + 20, 4, c);
  disc(cx + 22, cy - 18, 3, c);
}

function iconDrone(x: number, y: number, c: RGB): void {
  const cx = x + 32;
  const cy = y + 34;
  rect(cx - 12, cy - 6, 24, 12, c);
  line(cx - 12, cy - 4, cx - 26, cy - 14, c, 2);
  line(cx + 12, cy - 4, cx + 26, cy - 14, c, 2);
  line(cx - 12, cy + 4, cx - 26, cy + 14, c, 2);
  line(cx + 12, cy + 4, cx + 26, cy + 14, c, 2);
  ring(cx - 26, cy - 14, 6, c, 2);
  ring(cx + 26, cy - 14, 6, c, 2);
  ring(cx - 26, cy + 14, 6, c, 2);
  ring(cx + 26, cy + 14, 6, c, 2);
  disc(cx, cy, 3, RED);
}

function iconBallot(x: number, y: number, c: RGB): void {
  rect(x + 14, y + 34, 36, 22, c);
  rect(x + 17, y + 37, 30, 16, PAPER);
  hline(x + 22, y + 34, 20, RED, 3);
  rect(x + 20, y + 10, 24, 24, CREAM);
  frame(x + 20, y + 10, 24, 24, c, 2);
  line(x + 24, y + 22, x + 30, y + 28, RED, 2);
  line(x + 30, y + 28, x + 40, y + 14, RED, 2);
}

function iconParliament(x: number, y: number, c: RGB): void {
  line(x + 6, y + 24, x + 32, y + 6, c, 2);
  line(x + 58, y + 24, x + 32, y + 6, c, 2);
  hline(x + 6, y + 24, 52, c, 3);
  for (const px of [10, 22, 34, 46]) rect(x + px, y + 28, 5, 20, c);
  hline(x + 6, y + 48, 52, c, 3);
  hline(x + 4, y + 54, 56, c, 3);
}

function iconFlag(x: number, y: number, c: RGB): void {
  vline(x + 12, y + 8, 48, c, 3);
  rect(x + 15, y + 10, 36, 20, RED);
  line(x + 51, y + 10, x + 42, y + 20, PAPER, 2);
  line(x + 51, y + 30, x + 42, y + 20, PAPER, 2);
  disc(x + 28, y + 20, 4, CREAM);
  hline(x + 15, y + 38, 24, c, 2);
}

function iconScales(x: number, y: number, c: RGB): void {
  vline(x + 32, y + 8, 40, c, 3);
  hline(x + 10, y + 14, 44, c, 3);
  disc(x + 32, y + 8, 3, c);
  line(x + 10, y + 14, x + 10, y + 26, c, 2);
  line(x + 54, y + 14, x + 54, y + 26, c, 2);
  line(x + 10, y + 26, x + 2, y + 38, c, 2);
  line(x + 10, y + 26, x + 18, y + 38, c, 2);
  hline(x + 2, y + 38, 16, c, 3);
  line(x + 54, y + 26, x + 46, y + 38, c, 2);
  line(x + 54, y + 26, x + 62, y + 38, c, 2);
  hline(x + 46, y + 38, 16, c, 3);
  hline(x + 20, y + 50, 24, c, 3);
}

function iconCoin(x: number, y: number, c: RGB): void {
  ring(x + 32, y + 32, 26, c, 3);
  ring(x + 32, y + 32, 20, c, 2);
  drawText(x + 22, y + 21, "E", 3, RED);
  hline(x + 22, y + 27, 14, RED, 2);
  hline(x + 22, y + 33, 14, RED, 2);
}

// ------------------------------------------------------------------ stories
interface Story {
  kicker: string;
  headline: string;
  body: string;
  icon: (x: number, y: number, c: RGB) => void;
}

const LEAD: Story = {
  kicker: "LEAD STORY - KUNAR, AFGHANISTAN",
  headline: "SCHOOL BLAST KILLS 10,\n110 WOUNDED",
  body: "AN EXPLOSION AT A PRIMARY AND MIDDLE SCHOOL NEAR ASADABAD KILLED 10 PEOPLE AND WOUNDED 110, MOST OF THEM CHILDREN. OFFICIALS BLAME NEGLIGENCE AT A MINING EXPLOSIVES DEPOT BESIDE THE SCHOOL.",
  icon: iconBlast,
};

const STORIES: Story[] = [
  {
    kicker: "UKRAINE - THE WAR",
    headline: "RECORD DRONE NIGHT\nOVER THE WAR",
    body: "RUSSIA SAYS IT SHOT DOWN 1,246 UKRAINIAN DRONES OVERNIGHT, OVER 400 BOUND FOR MOSCOW. KYIV SAYS IT DOWNED 141 OF 162 RUSSIAN DRONES AND OFFERED A BLACK SEA CEASEFIRE.",
    icon: iconDrone,
  },
  {
    kicker: "TAIWAN - THE VOTE",
    headline: "TAIWAN VOTES AS\nCHINA SENDS JETS",
    body: "VOTERS CHOSE MAYORS IN 22 CITIES AND COUNTIES AND BACKED REVIVING NUCLEAR POWER IN A REFERENDUM, AS 33 CHINESE WARPLANES AND 8 WARSHIPS CIRCLED THE ISLAND.",
    icon: iconBallot,
  },
  {
    kicker: "AUSTRALIA - VICTORIA",
    headline: "LANDSLIDE ENDS 12\nYEARS OF LABOR",
    body: "THE LIBERAL-NATIONAL COALITION SWEPT VICTORIA'S STATE ELECTION. JESS WILSON, 36, BECOMES PREMIER AFTER PREMIER BEN CARROLL CONCEDED - AND LOST HIS OWN SEAT.",
    icon: iconParliament,
  },
  {
    kicker: "SPAIN - THE ELECTION",
    headline: "SPAIN HEADS TO\nSNAP ELECTION",
    body: "VOTERS GO TO THE POLLS ON SUNDAY AFTER FINAL RALLIES IN MADRID. LAST POLLS PUT THE CONSERVATIVE PEOPLE'S PARTY AHEAD OF PM PEDRO SANCHEZ'S SOCIALISTS, WITH VOX THIRD.",
    icon: iconFlag,
  },
  {
    kicker: "KENYA - JUSTICE",
    headline: "CULT LEADER GUILTY\nOVER 123 DEATHS",
    body: "A MOMBASA COURT CONVICTED PAUL MACKENZIE OF MANSLAUGHTER FOR 123 FOLLOWERS TOLD TO FAST TO DEATH IN SHAKAHOLA FOREST. HE IS ALREADY SERVING 200 YEARS FOR MURDER.",
    icon: iconScales,
  },
  {
    kicker: "GERMANY - THE BUDGET",
    headline: "BERLIN PASSES RECORD\nEUR 556BN BUDGET",
    body: "THE BUNDESTAG APPROVED 2027 SPENDING OF EUR 556 BILLION, WITH RECORD DEFENCE OUTLAYS AND EUR 210 BILLION IN NEW BORROWING - THE SECOND-HIGHEST SINCE WORLD WAR TWO.",
    icon: iconCoin,
  },
];

// ------------------------------------------------------------------- layout
const M = 30; // page margin
const CW = W - 2 * M; // content width

// Masthead
drawTextCentered(34, "THE WORLD IN ONE DAY", 5, INK);
hline(M, 84, CW, INK, 3);
drawTextCentered(96, "SATURDAY, 28 NOVEMBER 2026", 3, RED);
drawTextCentered(122, "SEVEN VERIFIED STORIES FROM AROUND THE GLOBE", 2, GREY);
hline(M, 146, CW, INK, 4);
hline(M, 152, CW, INK, 1);

// Lead story panel
const leadY = 164;
const leadH = 210;
rect(M, leadY, CW, leadH, CREAM);
frame(M, leadY, CW, leadH, INK, 2);
drawText(M + 18, leadY + 16, LEAD.kicker, 2, RED);
LEAD.icon(M + CW - 92, leadY + 18, INK);
{
  const lines = LEAD.headline.split("\n");
  lines.forEach((ln, i) => drawText(M + 18, leadY + 44 + i * 34, ln, 4, INK));
}
drawPara(M + 18, leadY + 120, LEAD.body, 2, 72, INK, 18);
drawText(M + 18, leadY + 186, "SOURCE: ASSOCIATED PRESS", 2, GREY);

// Six-story grid: 2 columns x 3 rows
const gridY = leadY + leadH + 14; // 388
const cellW = Math.floor((CW - 14) / 2); // 475
const cellH = 184;
const rowGap = 10;
STORIES.forEach((s, idx) => {
  const col = idx % 2;
  const row = Math.floor(idx / 2);
  const x = M + col * (cellW + 14);
  const y = gridY + row * (cellH + rowGap);
  rect(x, y, cellW, cellH, CREAM);
  frame(x, y, cellW, cellH, INK, 1);
  drawText(x + 14, y + 12, s.kicker, 2, RED);
  s.icon(x + cellW - 78, y + 8, INK);
  const lines = s.headline.split("\n");
  lines.forEach((ln, i) => drawText(x + 14, y + 36 + i * 26, ln, 3, INK));
  drawPara(x + 14, y + 96, s.body, 2, 37, INK, 17);
});

// Footer
const footY = gridY + 3 * cellH + 2 * rowGap + 12;
hline(M, footY, CW, INK, 2);
drawTextCentered(
  footY + 12,
  "SOURCES: AP - REUTERS - ABC - AFP - BBC  |  ALL EVENTS OF SATURDAY 28 NOVEMBER 2026",
  2,
  GREY,
);

// --------------------------------------------------------------- PNG encode
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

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
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = W * 3 + 1;
  const raw = Buffer.alloc(stride * H);
  for (let y = 0; y < H; y++) {
    raw[y * stride] = 0; // filter: none
    Buffer.from(fb.buffer, y * W * 3, W * 3).copy(raw, y * stride + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --------------------------------------------------------------------- main
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "entry.png");
fs.writeFileSync(outPath, encodePNG());
console.log("wrote " + outPath);
