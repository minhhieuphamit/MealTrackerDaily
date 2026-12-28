import { deflateSync, inflateSync, crc32 } from "node:zlib";
import { Buffer } from "node:buffer";
import art from "./art.json";
import {
  type Meal,
  summary,
  money,
  display,
  exportLabel,
  mode,
  weekday,
  price,
} from "../shared";
const { width: w, height: h } = art;
function chunk(tag: string, bytes: Uint8Array) {
  const out = new Uint8Array(12 + bytes.length),
    view = new DataView(out.buffer);
  view.setUint32(0, bytes.length);
  out.set(new TextEncoder().encode(tag), 4);
  out.set(bytes, 8);
  view.setUint32(out.length - 4, crc32(out.subarray(4, -4)));
  return out;
}
// Immutable static template. Decode once per isolate, never store rendered user data.
const template = inflateSync(Buffer.from(art.compressed, "base64"));
export async function imageReport(days: Meal[]) {
  const label = exportLabel(days);
  const stride = w + 1,
    pixels = new Uint8Array(template);
  const glyphs: Record<string, number[]> = art.glyphs;
  function stamp(key: string, x: number, y: number) {
    const [sx, sy, width, height] = glyphs[key];
    for (let i = 0; i < height; i++) {
      const offset = (sy + i) * stride + sx + 1;
      pixels.copyWithin((y + i) * stride + 1 + x, offset, offset + width);
    }
  }
  function draw(
    font: string,
    v: string | number,
    x: number,
    y: number,
    align = 0,
  ) {
    const keys = Array.from(String(v), (c) => font + c);
    x -= Math.round(keys.reduce((a, k) => a + glyphs[k][2], 0) * align);
    for (const k of keys) {
      stamp(k, x, y);
      x += glyphs[k][2];
    }
  }
  const s = summary(days),
    offset = weekday(days[0].date);
  draw("period", display(days[0].date.slice(0, 7)), 915, 35, 1);
  stamp(label === "Dự kiến" ? "label1" : "label0", 207, 137);
  draw("amount", money(s.amount), 38, 178);
  [s.total, s.lunch, s.dinner].forEach((n, i) =>
    draw("total", n, 565 + i * 143, 190, 0.5),
  );
  days.forEach((d, i) => {
    const x = 32 + ((offset + i) % 7) * 128,
      y = 326 + Math.floor((offset + i) / 7) * 92,
      k = mode(d);
    stamp("tile" + k, x, y);
    draw("day" + k, d.date.slice(-2), x + 64, y + 11, 0.5);
  });
  [0, 3, 4, 2].forEach((k, i) => {
    const dates = s.groups[k].dates.split(", ");
    for (let j = 0; j < dates.length; j += 16)
      draw(
        "list",
        dates.slice(j, j + 16).join(","),
        222,
        901 + i * 75 + (dates.length > 16 ? 9 + (j / 16) * 30 : 23),
      );
  });
  draw("unit", money(price), 844, 1228, 1);
  const header = new Uint8Array(13),
    view = new DataView(header.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  header.set([8, 3], 8);
  return new Blob(
    [
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("PLTE", new Uint8Array(art.palette)),
      chunk("IDAT", deflateSync(pixels.subarray(0, stride * h), { level: 1 })),
      chunk("IEND", new Uint8Array()),
    ],
    { type: "image/png" },
  );
}
