// Deny Everything: The Cat on the Keyboard
// One 1024x1024 picture drawn in pure code (Node standard library only).
// A ginger cat sits on a keyboard, paw still planted on the keys, wearing
// its best innocent face while the monitor glows with the gibberish it
// typed -- ending, of course, with a denial.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const W = 1024, H = 1024, SS = 2; // supersample x2 for smooth edges
const img = new Float32Array(W * SS * H * SS * 3);

type Col = [number, number, number];
const hex = (s: string): Col => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mix = (a: Col, b: Col, t: number): Col => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Paint every supersampled pixel in a bbox where sdf(x,y) <= 0 (AA at edge).
function paint(x0: number, y0: number, x1: number, y1: number,
               sdf: (x: number, y: number) => number,
               col: Col | ((x: number, y: number) => Col), alpha = 1) {
  const ix0 = Math.max(0, Math.floor(x0 * SS)), ix1 = Math.min(W * SS - 1, Math.ceil(x1 * SS));
  const iy0 = Math.max(0, Math.floor(y0 * SS)), iy1 = Math.min(H * SS - 1, Math.ceil(y1 * SS));
  for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
    const x = (ix + 0.5) / SS, y = (iy + 0.5) / SS;
    const d = sdf(x, y);
    if (d > 1.2) continue;
    const a = alpha * Math.min(1, Math.max(0, 0.5 - d / 1.6));
    if (a <= 0) continue;
    const c = typeof col === "function" ? col(x, y) : col;
    const o = (iy * W * SS + ix) * 3;
    img[o] += (c[0] - img[o]) * a; img[o + 1] += (c[1] - img[o + 1]) * a; img[o + 2] += (c[2] - img[o + 2]) * a;
  }
}
const ell = (cx: number, cy: number, rx: number, ry: number, rot = 0) => (x: number, y: number) => {
  let dx = x - cx, dy = y - cy;
  if (rot) { const c = Math.cos(rot), s = Math.sin(rot); [dx, dy] = [dx * c + dy * s, -dx * s + dy * c]; }
  const q = Math.hypot(dx / rx, dy / ry);
  return (q - 1) * Math.min(rx, ry);
};
const circ = (cx: number, cy: number, r: number) => ell(cx, cy, r, r);
const rrect = (x0: number, y0: number, x1: number, y1: number, r: number) => (x: number, y: number) => {
  const dx = Math.max(x0 + r - x, x - (x1 - r), 0), dy = Math.max(y0 + r - y, y - (y1 - r), 0);
  return Math.hypot(dx, dy) - r + Math.min(0, Math.max(x0 - x, x - x1, y0 - y, y - y1));
};
const seg = (ax: number, ay: number, bx: number, by: number, r: number) => (x: number, y: number) => {
  const vx = bx - ax, vy = by - ay;
  const t = Math.min(1, Math.max(0, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - ax - vx * t, y - ay - vy * t) - r;
};
function poly(pts: [number, number][]) {
  return (x: number, y: number) => {
    let inside = false, d = 1e9;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      d = Math.min(d, seg(xi, yi, xj, yj, 0)(x, y));
    }
    return inside ? -d : d;
  };
}
const bboxOf = (pts: [number, number][], pad = 4): [number, number, number, number] =>
  [Math.min(...pts.map(p => p[0])) - pad, Math.min(...pts.map(p => p[1])) - pad,
   Math.max(...pts.map(p => p[0])) + pad, Math.max(...pts.map(p => p[1])) + pad];
function fillPoly(pts: [number, number][], col: Col | ((x: number, y: number) => Col), alpha = 1) {
  const [a, b, c, d] = bboxOf(pts); paint(a, b, c, d, poly(pts), col, alpha);
}
function fillEll(cx: number, cy: number, rx: number, ry: number, col: Col | ((x: number, y: number) => Col), alpha = 1, rot = 0) {
  const r = Math.max(rx, ry) + 4; paint(cx - r, cy - r, cx + r, cy + r, ell(cx, cy, rx, ry, rot), col, alpha);
}
function fillSeg(ax: number, ay: number, bx: number, by: number, r: number, col: Col, alpha = 1) {
  paint(Math.min(ax, bx) - r - 3, Math.min(ay, by) - r - 3, Math.max(ax, bx) + r + 3, Math.max(ay, by) + r + 3,
        seg(ax, ay, bx, by, r), col, alpha);
}
function strokeEll(cx: number, cy: number, rx: number, ry: number, w: number, col: Col, alpha = 1, arc?: [number, number]) {
  const r = Math.max(rx, ry) + w + 4;
  paint(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    if (arc) { let a = Math.atan2((y - cy) / ry, (x - cx) / rx); if (a < 0) a += Math.PI * 2;
      if (a < arc[0] || a > arc[1]) return 99; }
    return Math.abs(ell(cx, cy, rx, ry)(x, y)) - w / 2;
  }, col, alpha);
}

// ---- tiny 5x7 bitmap font (only what the screen needs) ----
const FONT: Record<string, string[]> = {
  A:["01110","10001","10001","11111","10001","10001","10001"], B:["11110","10001","10001","11110","10001","10001","11110"],
  C:["01110","10001","10000","10000","10000","10001","01110"], D:["11100","10010","10001","10001","10001","10010","11100"],
  E:["11111","10000","10000","11110","10000","10000","11111"], F:["11111","10000","10000","11110","10000","10000","10000"],
  G:["01110","10001","10000","10111","10001","10001","01111"], H:["10001","10001","10001","11111","10001","10001","10001"],
  I:["01110","00100","00100","00100","00100","00100","01110"], J:["00111","00010","00010","00010","00010","10010","01100"],
  K:["10001","10010","10100","11000","10100","10010","10001"], L:["10000","10000","10000","10000","10000","10000","11111"],
  M:["10001","11011","10101","10101","10001","10001","10001"], N:["10001","11001","10101","10011","10001","10001","10001"],
  O:["01110","10001","10001","10001","10001","10001","01110"], P:["11110","10001","10001","11110","10000","10000","10000"],
  Q:["01110","10001","10001","10001","10101","10010","01101"], R:["11110","10001","10001","11110","10100","10010","10001"],
  S:["01111","10000","10000","01110","00001","00001","11110"], T:["11111","00100","00100","00100","00100","00100","00100"],
  U:["10001","10001","10001","10001","10001","10001","01110"], V:["10001","10001","10001","10001","10001","01010","00100"],
  W:["10001","10001","10001","10101","10101","11011","10001"], X:["10001","01010","00100","00100","00100","01010","10001"],
  Y:["10001","01010","00100","00100","00100","00100","00100"], Z:["11111","00001","00010","00100","01000","10000","11111"],
  ";":["00000","00100","00100","00000","00100","00100","01000"], ".":["00000","00000","00000","00000","00000","01100","01100"],
  "!":["00100","00100","00100","00100","00100","00000","00100"], "'":["00100","00100","01000","00000","00000","00000","00000"],
  " ":["00000","00000","00000","00000","00000","00000","00000"],
};
function text(s: string, x: number, y: number, scale: number, col: Col, alpha = 1) {
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const g = FONT[ch] || FONT[" "];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++)
      if (g[r][c] === "1") {
        const px = cx + c * scale, py = y + r * scale;
        paint(px - 1, py - 1, px + scale + 1, py + scale + 1,
              rrect(px, py, px + scale * 0.92, py + scale * 0.92, scale * 0.28), col, alpha);
      }
    cx += scale * 6.2;
  }
  return cx - x;
}

// ============================ the picture ============================
const NAVY = hex("#141c33"), NAVY2 = hex("#232f52");
paint(0, 0, W, H, () => -10, (x, y) => {
  const t = y / H, glow = Math.max(0, 1 - Math.hypot(x - 512, y - 300) / 720);
  return mix(mix(NAVY2, NAVY, t), hex("#2e4a6b"), glow * 0.55);
});
// soft stars / dust in the dark room
for (let i = 0; i < 90; i++) {
  const x = (i * 379.7) % 1024, y = (i * 211.3) % 640, r = 1 + (i % 3);
  fillEll(x, y, r, r, hex("#9fc6e8"), 0.16 + (i % 4) * 0.05);
}

// ---- monitor ----
paint(56, 36, 968, 566, rrect(56, 36, 968, 566, 26), hex("#0b0f1c"));
paint(60, 40, 964, 562, rrect(60, 40, 964, 562, 24), (x, y) => mix(hex("#2a3350"), hex("#171e33"), (y - 40) / 522));
paint(88, 68, 936, 534, rrect(88, 68, 936, 534, 14), (x, y) =>
  mix(mix(hex("#bfefff"), hex("#5fb8dd"), Math.min(1, (y - 68) / 466)), hex("#e8fbff"),
      Math.max(0, 1 - Math.hypot(x - 300, y - 150) / 620) * 0.7));
// screen header bar + dots
paint(88, 68, 936, 112, (x, y) => Math.max(rrect(88, 68, 936, 534, 14)(x, y), y - 112), hex("#2b6f92"), 0.85);
for (const [dx, c] of [[118, "#ff7a6b"], [150, "#ffd166"], [182, "#7be495"]] as [number, string][])
  fillEll(dx, 90, 10, 10, hex(c));
// the gibberish it typed, left column (cat covers the right)
const INK = hex("#0d3a52");
text("ASDFGHJK", 122, 132, 6.4, INK, 0.92);
text("QWERTYUI", 122, 196, 6.4, INK, 0.92);
text("ZXCVBNM.", 122, 260, 6.4, INK, 0.92);
text("HJKLASDF", 122, 324, 6.4, INK, 0.92);
// ...and the denial, highlighted like a sent message (kept clear of the head)
paint(108, 392, 428, 512, rrect(108, 392, 428, 512, 16), hex("#fff3b0"));
paint(108, 392, 428, 512, (x, y) => Math.abs(rrect(108, 392, 428, 512, 16)(x, y)) - 2.5, hex("#e8a13a"));
text("IT WAS", 128, 408, 6.4, hex("#7a3b06"));
text("THE DOG!", 128, 458, 6.4, hex("#7a3b06"));
// monitor neck + base (behind keyboard/cat)
fillPoly([[468, 562], [556, 562], [572, 700], [452, 700]], hex("#171e33"));
fillEll(512, 712, 190, 26, hex("#10172a"));

// ---- desk ----
paint(0, 742, W, H, (x, y) => 742 - y, (x, y) => mix(hex("#8a5a34"), hex("#5d3a1f"), (y - 742) / 282));
for (let i = 0; i < 7; i++) fillSeg(0, 786 + i * 38, 1024, 772 + i * 38, 2, hex("#4a2c15"), 0.35);

// ---- keyboard in perspective ----
const KB: [number, number][] = [[128, 724], [896, 724], [982, 1010], [42, 1010]];
fillPoly(KB.map(([x, y]) => [x, y + 16] as [number, number]), hex("#0d1120")); // drop shadow slab
fillPoly(KB, (x, y) => mix(hex("#39415e"), hex("#232a42"), (y - 724) / 286));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function kbPoint(u: number, v: number): [number, number] { // u across, v down the board
  const topX = lerp(128, 896, u), botX = lerp(42, 982, u);
  return [lerp(topX, botX, v), lerp(724, 1010, Math.pow(v, 1.12))];
}
const KEY = hex("#e8ecf6"), KEY2 = hex("#c3cbdf"), AMBER = hex("#ffb340");
const rows = [14, 14, 13, 12];
for (let r = 0; r < 4; r++) {
  const v0 = 0.05 + r * 0.185, v1 = v0 + 0.155, n = rows[r];
  for (let c = 0; c < n; c++) {
    const u0 = 0.035 + (c / n) * 0.93, u1 = 0.035 + ((c + 0.86) / n) * 0.93;
    const quad: [number, number][] = [kbPoint(u0, v0), kbPoint(u1, v0), kbPoint(u1, v1), kbPoint(u0, v1)];
    const pressed = (r === 3 && c >= 7 && c <= 8); // under the planted paw
    fillPoly(quad.map(([x, y]) => [x, y + 5] as [number, number]), hex("#141a2e"));
    fillPoly(quad, pressed ? AMBER : (x, y) => mix(KEY, KEY2, (y - 724) / 286));
    if ((r * 7 + c) % 3 === 0 && !pressed) { // key legend dot
      const [cx, cy] = kbPoint((u0 + u1) / 2, (v0 + v1) / 2);
      fillEll(cx, cy, 4.5, 3.5, hex("#7c88a8"), 0.8);
    }
  }
}
// spacebar row
{
  const v0 = 0.80, v1 = 0.965;
  const spans: [number, number][] = [[0.035, 0.16], [0.175, 0.27], [0.285, 0.70], [0.715, 0.81], [0.825, 0.965]];
  spans.forEach(([u0, u1], i) => {
    const quad: [number, number][] = [kbPoint(u0, v0), kbPoint(u1, v0), kbPoint(u1, v1), kbPoint(u0, v1)];
    fillPoly(quad.map(([x, y]) => [x, y + 6] as [number, number]), hex("#141a2e"));
    fillPoly(quad, i === 2 ? (x, y) => mix(hex("#ffd9a0"), hex("#f0b269"), (y - 724) / 286)
                            : (x, y) => mix(KEY, KEY2, (y - 724) / 286));
  });
}

// ============================ the cat ============================
const FUR = hex("#f59b3c"), FUR_D = hex("#d97706"), FUR_L = hex("#ffc06b"), CREAM = hex("#fff1dc");
const OUT = hex("#7a3b06");
const CX = 648; // cat sits right of centre, screen text reads on the left

// shadow on the keys
fillEll(CX, 918, 300, 62, hex("#0a0e1c"), 0.42);

// tail: curls round the left side and its tip presses the spacebar
const tailPts: [number, number][] = [[CX - 190, 830], [CX - 300, 880], [CX - 330, 950], [CX - 230, 985], [CX - 120, 968]];
for (let i = 0; i < tailPts.length - 1; i++)
  fillSeg(tailPts[i][0], tailPts[i][1], tailPts[i + 1][0], tailPts[i + 1][1], 34 - i * 3, FUR);
for (let i = 1; i < tailPts.length - 1; i++)
  fillSeg(tailPts[i][0], tailPts[i][1] - 20, tailPts[i][0] + 6, tailPts[i][1] + 20, 6, FUR_D, 0.45);
fillEll(CX - 112, 966, 40, 30, FUR_L); // tail tip on the spacebar

// haunches behind the loaf, then the round body sitting on the board
fillEll(CX - 208, 850, 88, 76, FUR, 1, 0.5);
fillEll(CX + 208, 850, 88, 76, FUR, 1, -0.5);
fillEll(CX, 742, 238, 208, (x, y) => mix(FUR_L, FUR, Math.min(1, Math.max(0, (y - 540) / 400))));
fillEll(CX, 800, 150, 138, CREAM, 0.95); // cream belly
// back stripes
for (const dx of [-150, -95, 95, 150]) fillSeg(CX + dx, 596, CX + dx * 1.12, 664, 11, FUR_D, 0.8);

// planted front leg + paw, still on the keys (amber keys glow beneath)
fillEll(CX + 134, 928, 96, 52, AMBER, 0.35); // glow spilling from pressed keys
fillSeg(CX + 92, 770, CX + 128, 902, 42, FUR);
fillSeg(CX + 92, 770, CX + 128, 902, 46, FUR_L, 0.35);
fillEll(CX + 134, 922, 66, 44, FUR_L);
for (const dx of [-38, -13, 13, 38]) fillSeg(CX + 134 + dx, 938, CX + 134 + dx, 956, 4.5, OUT, 0.75);
// other front paw tucked innocently on the board edge
fillSeg(CX - 96, 776, CX - 128, 892, 44, FUR);
fillEll(CX - 132, 908, 60, 40, FUR_L);
for (const dx of [-32, -11, 11, 32]) fillSeg(CX - 132 + dx, 922, CX - 132 + dx, 938, 4.5, OUT, 0.75);

// raised "who, me?" paw beside the head, toe beans out
fillSeg(CX + 196, 640, CX + 268, 500, 44, FUR);
fillEll(CX + 278, 462, 62, 72, FUR_L, 1, -0.25);
fillEll(CX + 278, 486, 30, 24, hex("#ff9db0")); // main pad
for (const [dx, dy] of [[-38, -34], [-13, -48], [14, -48], [38, -32]] as [number, number][])
  fillEll(CX + 278 + dx, 462 + dy, 13, 16, hex("#ff9db0"));
// wave motion arcs
strokeEll(CX + 278, 462, 104, 116, 7, hex("#bfefff"), 0.85, [Math.PI * 1.55, Math.PI * 2.05]);
strokeEll(CX + 278, 462, 138, 152, 7, hex("#bfefff"), 0.5, [Math.PI * 1.6, Math.PI * 2.0]);

// ears (one flattened in guilt)
fillPoly([[CX - 196, 330], [CX - 232, 128], [CX - 62, 222]], FUR);
fillPoly([[CX - 182, 300], [CX - 204, 172], [CX - 96, 234]], hex("#ff9db0"));
fillPoly([[CX + 196, 330], [CX + 268, 196], [CX + 66, 224]], FUR); // flattened sideways
fillPoly([[CX + 182, 302], [CX + 232, 222], [CX + 98, 238]], hex("#ff9db0"));

// head
fillEll(CX, 452, 224, 202, (x, y) => mix(FUR_L, FUR, Math.min(1, Math.max(0, (y - 260) / 380))));
// forehead stripes
for (const dx of [-72, -26, 26, 72]) fillSeg(CX + dx, 268, CX + dx * 0.92, 330, 10, FUR_D, 0.85);
// cheek stripes
for (const s of [-1, 1]) for (let i = 0; i < 2; i++)
  fillSeg(CX + s * 206, 470 + i * 44, CX + s * 152, 484 + i * 44, 9, FUR_D, 0.8);
// muzzle
fillEll(CX, 566, 128, 82, CREAM);
fillEll(CX - 58, 548, 62, 48, CREAM);
fillEll(CX + 58, 548, 62, 48, CREAM);

// huge innocent eyes, pupils slid sideways away from the evidence
for (const s of [-1, 1]) {
  const ex = CX + s * 92;
  fillEll(ex, 440, 56, 68, hex("#ffffff"));
  strokeEll(ex, 440, 56, 68, 5, OUT, 0.85);
  fillEll(ex - 22, 418, 30, 40, hex("#2e7d4f")); // iris looking up-left
  fillEll(ex - 22, 418, 16, 27, hex("#10131c")); // pupil
  fillEll(ex - 32, 400, 10, 13, hex("#ffffff")); // catchlights
  fillEll(ex - 12, 436, 5, 6, hex("#ffffff"), 0.9);
  // raised, pleading brows
  strokeEll(ex, 372, 52, 30, 9, OUT, 0.9, [Math.PI * 1.08, Math.PI * 1.92]);
}
// nose + tiny "o" mouth of denial
fillPoly([[CX - 24, 532], [CX + 24, 532], [CX, 556]], hex("#ff7d9c"));
strokeEll(CX, 592, 20, 24, 7, OUT, 0.95);
// whiskers
for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
  fillSeg(CX + s * 96, 540 + i * 22, CX + s * 252, 516 + i * 34, 4, hex("#fff7ea"), 0.9);
// blush
fillEll(CX - 158, 540, 36, 20, hex("#ff9d7a"), 0.55);
fillEll(CX + 158, 540, 36, 20, hex("#ff9d7a"), 0.55);

// screen-glow wash over the cat's left side
fillEll(330, 330, 560, 520, hex("#9fdcff"), 0.10);

// downsample + PNG encode (stdlib zlib only)
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  let r = 0, g = 0, b = 0;
  for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
    const o = ((y * SS + dy) * W * SS + x * SS + dx) * 3;
    r += img[o]; g += img[o + 1]; b += img[o + 2];
  }
  const o = y * (1 + W * 3) + 1 + x * 3, n = SS * SS;
  raw[o] = Math.max(0, Math.min(255, Math.round(r / n)));
  raw[o + 1] = Math.max(0, Math.min(255, Math.round(g / n)));
  raw[o + 2] = Math.max(0, Math.min(255, Math.round(b / n)));
}
const CRC = (() => { const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return (buf: Buffer) => { let c = -1; for (const v of buf) c = t[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
})();
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const out = process.env.OUTPUT_PATH || "/output/entry.png";
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`wrote ${out} (${png.length} bytes, ${W}x${H})`);
