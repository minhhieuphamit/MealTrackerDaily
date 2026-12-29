// Build once when changing report artwork. No font or SVG engine ships to Workers.
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import * as L from "../src/report-layout.ts";
const W = L.width,
  H = L.height(6),
  t = L.light,
  steps = 8;
let svg = "";
function rect(x, y, w, h, fill, r = 0) {
  svg += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
}
const tag = (x, y, label, size, color, anchor, weight) =>
  `<text xml:space="preserve" font-family="Segoe UI, Arial, sans-serif" font-weight="${weight}" x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${label}</text>`;
function text(x, y, label, size, color, anchor = "start", weight = 700) {
  svg += tag(x, y, label, size, color, anchor, weight);
}
// Advance width, spaces included: ink right edge of "label|" minus that of "|".
async function inkRight(label, size, weight) {
  const { data, info } = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="120"><rect width="900" height="120" fill="#fff"/>${tag(10, 80, label, size, "#000", "start", weight)}</svg>`,
    ),
  )
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let x = info.width - 1; x >= 0; x--)
    for (let y = 0; y < info.height; y++)
      if (data[(y * info.width + x) * info.channels] < 128) return x;
  return 0;
}
const advance = async (label, size, weight) =>
  (await inkRight(label + "|", size, weight)) -
  (await inkRight("|", size, weight));

// Static page, drawn for six calendar rows.
rect(0, 0, W, H, t.page);
svg += `<clipPath id="logo"><rect x="${L.logo.x}" y="${L.logo.y}" width="${L.logo.size}" height="${L.logo.size}" rx="${L.logo.radius}"/></clipPath><image clip-path="url(#logo)" x="${L.logo.x}" y="${L.logo.y}" width="${L.logo.size}" height="${L.logo.size}" xlink:href="data:image/png;base64,${readFileSync("public/bowl-512.png").toString("base64")}"/>`;
text(L.heading.x, L.heading.title, "Meal Tracker", 35, t.title);
const periodText = "Báo cáo Tháng ";
text(L.heading.x, L.heading.period, periodText, 23, t.muted, "start", 400);
rect(L.hero.x, L.stat.y, L.hero.w, L.stat.h, t.hero, L.radius);
for (const [i, title] of ["Số bữa", "Trưa", "Tối"].entries()) {
  const s = L.stats[i];
  rect(s.x, L.stat.y, s.w / 2, L.stat.h, t.stripes[i], L.radius);
  rect(s.x + 8, L.stat.y, s.w - 8, L.stat.h, t.card, L.radius);
  text(s.text, L.stat.label, title, 22, t.ink, "start", 400);
}
for (const [card, title] of [
  [L.donutCard, "Phân bổ theo ngày"],
  [L.barCard, "Thống kê theo tuần"],
]) {
  rect(card.x, L.panel.y, card.w, L.panel.h, t.card, L.radius);
  text(card.text, L.panel.title, title, 26, t.title);
}
const legendX = [];
for (const { kind, x, y } of L.legend) {
  const label = L.groupNames[kind] + ": ";
  rect(x, y - 14, 15, 15, t.tile[kind], 7.5);
  text(x + 24, y, label, 19, t.ink, "start", 400);
  legendX.push(x + 24 + (await advance(label, 19, 400)));
}
for (const [i, { x, y }] of L.barLegend.entries()) {
  rect(x, y - 14, 15, 15, t.bars[i], 7.5);
  text(x + 24, y, L.kinds[i + 1], 19, t.ink, "start", 400);
}
rect(L.bars.x, L.bars.base, L.bars.w, 2, t.axis);
rect(36, L.calendar.y, 888, H - 36 - L.calendar.y, t.card, L.radius);
const titleText = "Tổng quan ";
text(63, L.calendar.title, titleText, 26, t.title);
L.weekNames.forEach((name, i) =>
  text(
    L.tile.x + L.tile.w / 2 + i * L.tile.dx,
    L.calendar.week,
    name,
    20,
    t.muted,
    "middle",
    400,
  ),
);
const at = {
  period: L.heading.x + (await advance(periodText, 23, 400)),
  title: 63 + (await advance(titleText, 26, 700)),
  legend: legendX,
};

// Glyph atlas below the page: [x, y, width, height], baseline at y + size.
const glyphs = {};
let x = 0,
  y = H,
  line = 0;
function cell(name, w, h) {
  if (x + w > W) {
    x = 0;
    y += line;
    line = 0;
  }
  const at = [x, y, w, h];
  glyphs[name] = at;
  x += w;
  line = Math.max(line, h);
  return at;
}
async function label(name, value, size, back, color, weight = 700) {
  const w = Math.round(await advance(value, size, weight)),
    h = Math.ceil(size * 1.3);
  const [gx, gy] = cell(name, w, h);
  rect(gx, gy, w, h, back);
  text(gx, gy + size, value, size, color, "start", weight);
}
for (const [k, name] of L.kinds.entries()) {
  const [gx, gy] = cell("tile" + k, L.tile.w, L.tile.h);
  rect(gx, gy, L.tile.w, L.tile.h, t.card);
  rect(gx, gy, L.tile.w, L.tile.h, t.tile[k], 12);
  text(gx + L.tile.w / 2, gy + 47, name, 16, t.tone[k], "middle", 600);
}
await label("hero0", "Tổng tiền (Theo lịch)", 22, t.hero, t.heroLabel, 400);
await label("until", "Tổng tiền đến ", 22, t.hero, t.heroLabel, 400);
await label("hero1", "Tổng tiền (Dự kiến)", 22, t.hero, t.heroLabel, 400);
await label("legend-days", " ngày", 19, t.card, t.ink, 400);
await label("title-days", " ngày", 26, t.card, t.title);
for (let i = 1; i <= 6; i++)
  await label("week" + i, "Tuần " + i, 18, t.card, t.muted, 400);
for (const [name, size, back, color, chars, weight] of [
  ["amount", 50, t.hero, t.heroInk, "0123456789.đ", 700],
  ["total", 50, t.card, t.ink, "0123456789", 700],
  ["cut", 22, t.hero, t.heroLabel, "0123456789/", 400],
  ["period", 23, t.page, t.muted, "0123456789/", 400],
  ["title", 26, t.card, t.title, "0123456789", 700],
  ["legend", 19, t.card, t.ink, "0123456789", 400],
  ["bar", 20, t.card, t.ink, "0123456789", 700],
  ...t.tile.map((c, k) => [
    "day" + k,
    24,
    c,
    k ? t.ink : t.tone[0],
    "0123456789",
    700,
  ]),
  ...t.tile.map((c, k) => [
    "percent" + k,
    19,
    c,
    t.tone[k],
    "0123456789%",
    700,
  ]),
])
  for (const ch of chars) await label(name + ch, ch, size, back, color, weight);
y += line;
// Upper half of one full ring per slice colour, filled in after quantizing.
const { outer, inner } = L.donut,
  ringY = y;
t.tile.forEach(
  (_, k) =>
    (glyphs["ring" + k] = [
      k * (2 * outer + 1),
      ringY,
      2 * outer + 1,
      outer + 1,
    ]),
);
rect(0, ringY, W, outer + 1, t.card);
y += outer + 1;
const source = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="960" height="' +
    y +
    '">' +
    svg +
    "</svg>",
);
const rgb = await sharp(source)
  .flatten({ background: t.page })
  .removeAlpha()
  .raw()
  .toBuffer();
const indexes = new Map(),
  colors = [],
  pixels = Buffer.alloc(rgb.length / 3);
const histogram = new Map();
for (let i = 0; i < rgb.length; i += 3) {
  const c = rgb.readUIntBE(i, 3);
  histogram.set(c, (histogram.get(c) || 0) + 1);
}
function add(c) {
  if (!indexes.has(c)) {
    indexes.set(c, colors.length / 3);
    colors.push(c >> 16, (c >> 8) & 255, c & 255);
  }
  return indexes.get(c);
}
// Anti-aliased edges of chart shapes: card colour to fill, reserved in the palette.
const channels = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const ramp = (hex) =>
  Array.from({ length: steps + 1 }, (_, n) => {
    const from = channels(t.card),
      to = channels(hex);
    const mix = from.map((v, i) => Math.round(v + ((to[i] - v) * n) / steps));
    return add((mix[0] << 16) | (mix[1] << 8) | mix[2]);
  });
const ramps = { slices: t.tile.map(ramp), bars: t.bars.map(ramp) };
for (const [c] of [...histogram].sort((a, b) => b[1] - a[1])) {
  if (colors.length === 768) break;
  add(c);
}
for (let i = 0; i < rgb.length; i += 3) {
  const c = rgb.readUIntBE(i, 3);
  if (!indexes.has(c)) {
    let best = Infinity;
    for (let j = 0; j < colors.length; j += 3) {
      const dist =
        (colors[j] - rgb[i]) ** 2 +
        (colors[j + 1] - rgb[i + 1]) ** 2 +
        (colors[j + 2] - rgb[i + 2]) ** 2;
      if (dist < best) {
        best = dist;
        indexes.set(c, j / 3);
      }
    }
  }
  pixels[i / 3] = indexes.get(c);
}
const clamp = (n) => Math.min(1, Math.max(0, n));
ramps.slices.forEach((shades, k) => {
  const [rx, ry, w, h] = glyphs["ring" + k];
  for (let row = 0; row < h; row++)
    for (let col = 0; col < w; col++) {
      const r = Math.hypot(col - outer, row - outer);
      const cover = clamp(outer + 0.5 - r) * clamp(r - inner + 0.5);
      pixels[(ry + row) * W + rx + col] = shades[Math.round(cover * steps)];
    }
});
// Drop blank rows around each character: fewer row copies in the Worker.
// Fifth value: rows skipped at the top.
for (const [name, g] of Object.entries(glyphs)) {
  if (/^(tile|ring)/.test(name)) continue;
  const [gx, gy, w, h] = g,
    back = pixels[gy * W + gx];
  const blank = (row) =>
    pixels
      .subarray((gy + row) * W + gx, (gy + row) * W + gx + w)
      .every((v) => v === back);
  let top = 0,
    bottom = h;
  while (top < bottom && blank(top)) top++;
  while (bottom > top && blank(bottom - 1)) bottom--;
  glyphs[name] = [gx, gy + top, w, bottom - top, top];
}
const scanlines = Buffer.alloc((W + 1) * y);
for (let row = 0; row < y; row++)
  pixels.copy(scanlines, row * (W + 1) + 1, row * W, (row + 1) * W);
writeFileSync(
  "src/server/art.json",
  JSON.stringify({
    width: W,
    at,
    ramps,
    palette: colors,
    glyphs,
    compressed: deflateSync(scanlines, { level: 9 }).toString("base64"),
  }),
);
