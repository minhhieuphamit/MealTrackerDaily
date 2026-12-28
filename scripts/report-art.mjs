// Build once when changing report artwork. No font or SVG engine ships to Workers.
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
const W = 960,
  H = 1280;
const ink = "#0f172a",
  slate = "#475569",
  paper = "#f8fafc",
  green = "#065f46";
const bg = ["#ffe4e6", "#e0edff", "#e0edff", "#d1fae5"];
const fg = ["#be123c", "#1d4ed8", "#1d4ed8", "#046749"];
let svg = "";
function rect(x, y, w, h, fill, r = 0) {
  svg +=
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    fill +
    '"/>';
}
function text(x, y, label, size, color = ink, anchor = "start", weight = 700) {
  svg +=
    '<text font-family="Arial, sans-serif" font-weight="' +
    weight +
    '" x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '" fill="' +
    color +
    '" text-anchor="' +
    anchor +
    '">' +
    label +
    "</text>";
}
rect(0, 0, W, H, paper);
rect(0, 0, W, 110, "#115446");
svg +=
  '<image x="24" y="8" width="94" height="94" xlink:href="data:image/png;base64,' +
  readFileSync("public/bowl-192.png").toString("base64") +
  '"/>';
text(127, 51, "Meal Tracker", 35, "white");
text(129, 82, "BÁO CÁO TIỀN ĂN", 19, "#a7f3d0");
text(610, 67, "Tháng", 32, "white");
text(40, 164, "TỔNG TIỀN", 21, slate);
for (const [i, title] of ["Số bữa", "Trưa", "Tối"].entries())
  text(565 + i * 143, 165, title, 24, [ink, "#b45309", "#6d28d9"][i], "middle");
rect(36, 266, 888, 2, "#cbd5e1");
for (let i = 0; i < 7; i++)
  text(
    96 + 128 * i,
    309,
    i === 6 ? "Chủ nhật" : "Thứ " + (i + 2),
    21,
    slate,
    "middle",
  );
for (const [i, title] of [
  "Hai bữa",
  "Chỉ trưa",
  "Chỉ tối",
  "Không ăn",
].entries()) {
  const y = 901 + i * 75;
  rect(38, y, 884, 1, "#cbd5e1");
  rect(40, y + 20, 7, 35, fg[3 - i], 3);
  text(63, y + 46, title, 23);
}
rect(0, 1205, 960, 75, "#e2e8f0");
text(40, 1252, "Đơn giá", 24, slate);
text(855, 1252, "/ bữa", 23, slate);
const glyphs = {};
function glyph(name, x, y, w, h) {
  glyphs[name] = [x, y, w, h];
}
let y = H;
for (const [k, title] of ["Không ăn", "Trưa", "Tối", "Trưa + Tối"].entries()) {
  const x = k * 132;
  rect(x, y, 128, 92, paper);
  rect(x + 4, y + 4, 120, 84, bg[k], 12);
  text(x + 64, y + 73, title, 18, fg[k], "middle");
  if (k === 1 || k === 2)
    rect(x + 29, y + 64, 7, 7, k === 1 ? "#b45309" : "#6d28d9", 3);
  glyph("tile" + k, x, y, 128, 92);
}
y += 96;
for (const [i, t] of ["Theo lịch", "Dự kiến"].entries()) {
  const x = i * 160;
  rect(x, y, 150, 38, paper);
  text(x + 6, y + 27, t, 21, green);
  glyph("label" + i, x, y, 150, 38);
}
y += 40;
for (const [name, size, b, f, chars] of [
  ["amount", 57, paper, green, "0123456789.đ"],
  ["period", 32, "#115446", "white", "0123456789/"],
  ["total", 42, paper, ink, "0123456789"],
  ["list", 22, paper, ink, "0123456789,—"],
  ["unit", 24, "#e2e8f0", ink, "0123456789.đ"],
  ...bg.map((b, i) => ["day" + i, 31, b, ink, "0123456789"]),
]) {
  const h = Math.ceil(size * 1.3);
  let x = 0;
  for (const ch of chars) {
    const w = Math.ceil(
      size *
        (".,/".includes(ch)
          ? 0.31
          : ch === "—"
            ? 1.1
            : ch === "đ"
              ? 0.68
              : 0.58),
    );
    rect(x, y, w, h, b);
    text(x + w / 2, y + size, ch, size, f, "middle");
    glyph(name + ch, x, y, w, h);
    x += w;
  }
  y += h;
}
const source = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="960" height="' +
    y +
    '">' +
    svg +
    "</svg>",
);
const rgb = await sharp(source)
  .flatten({ background: paper })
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
const common = [...histogram].sort((a, b) => b[1] - a[1]).slice(0, 256);
for (const [c] of common) {
  indexes.set(c, colors.length / 3);
  colors.push(c >> 16, (c >> 8) & 255, c & 255);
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
const scanlines = Buffer.alloc((W + 1) * y);
for (let row = 0; row < y; row++)
  pixels.copy(scanlines, row * (W + 1) + 1, row * W, (row + 1) * W);
writeFileSync(
  "src/server/art.json",
  JSON.stringify({
    width: W,
    height: H,
    palette: colors,
    glyphs,
    compressed: deflateSync(scanlines, { level: 9 }).toString("base64"),
  }),
);
