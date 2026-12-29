import { constants, deflateSync, inflateSync, crc32 } from "node:zlib";
import { Buffer } from "node:buffer";
import art from "./art.json";
import {
  type Meal,
  summary,
  chart,
  money,
  display,
  exportLabel,
  mode,
  weekday,
  monthDays,
  firstMonth,
} from "../shared";
import * as L from "../report-layout";
const w = art.width,
  stride = w + 1;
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
const full = L.height(6);
const clamp = (n: number) => Math.min(1, Math.max(0, n));
function render(days: Meal[]) {
  const label = exportLabel(days),
    s = summary(days),
    { sizes, percents, weeks } = chart(days);
  const h = L.height(weeks.length),
    pixels = new Uint8Array(template);
  const glyphs: Record<string, number[]> = art.glyphs;
  // Ký tự nằm trên nền của nó: baseline cách đỉnh ô đúng bằng cỡ chữ.
  function stamp(key: string, x: number, y: number, over = -1) {
    const [sx, sy, width, height, skip = 0] = glyphs[key];
    y += skip;
    for (let i = 0; i < height; i++) {
      const from = (sy + i) * stride + sx + 1,
        to = (y + i) * stride + 1 + x;
      if (over < 0) pixels.copyWithin(to, from, from + width);
      else
        for (let j = 0; j < width; j++)
          if (pixels[from + j] !== over) pixels[to + j] = pixels[from + j];
    }
    return x + width;
  }
  function draw(
    font: string,
    v: string | number,
    x: number,
    y: number,
    align = 0,
    over = -1,
  ) {
    const keys = Array.from(String(v), (c) => font + c);
    x -= Math.round(keys.reduce((a, k) => a + glyphs[k][2], 0) * align);
    for (const k of keys) x = stamp(k, x, y, over);
    return x;
  }
  function ring() {
    const { x: cx, y: cy, outer, inner } = L.donut,
      turn = 2 * Math.PI;
    const parts: { kind: number; from: number; to: number }[] = [];
    let sum = 0;
    for (const kind of L.slices)
      if (sizes[kind]) {
        const from = sum;
        sum += (sizes[kind] / days.length) * turn;
        parts.push({ kind, from, to: sum });
      }
    // Vòng tròn đủ màu đã vẽ sẵn trong mẫu: mỗi hàng chỉ sao chép các đoạn giữa
    // những ranh giới lát, để Worker mới khởi động không vượt giới hạn CPU.
    const rays = parts.map(({ kind, from }) => ({
      kind,
      sin: Math.sin(from),
      cos: Math.cos(from),
    }));
    // Từ trái sang phải, nửa trên đi xuôi kim đồng hồ và nửa dưới đi ngược.
    const left = parts.findIndex((p) => p.to > 0.75 * turn + 1e-9),
      before = (p: number) => parts[(p || parts.length) - 1].kind;
    const rings = art.ramps.slices.map((_, k) => glyphs["ring" + k]);
    const upper: number[][] = [],
      lower: number[][] = [];
    rays.forEach(({ kind, sin, cos }, p) => {
      if (parts.length === 1) return;
      if (cos > 1e-9) upper.push([sin / cos, kind]);
      else if (cos < -1e-9) lower.push([sin / cos, before(p)]);
      // Ranh giới nằm ngang bên trái: cả nửa dưới bắt đầu bằng lát trước.
      else if (sin < 0) lower.push([1e9, before(p)]);
    });
    upper.sort((a, b) => a[0] - b[0]);
    lower.sort((a, b) => b[0] - a[0]);
    for (let dy = -outer; dy <= outer; dy++) {
      const row = (cy + dy) * stride + 1 + cx,
        up = (outer - Math.abs(dy)) * stride + 1 + outer;
      let kind = parts[left].kind,
        x = -outer;
      const cuts = dy > 0 ? lower : upper;
      for (let i = 0; i <= cuts.length; i++) {
        const end =
          i < cuts.length
            ? Math.min(outer + 1, Math.max(x, Math.ceil(-dy * cuts[i][0])))
            : outer + 1;
        if (end > x) {
          const ring = rings[kind],
            from = ring[1] * stride + ring[0] + up;
          pixels.copyWithin(row + x, from + x, from + end);
          x = end;
        }
        if (i < cuts.length) kind = cuts[i][1];
      }
    }
    // Khe trắng 2px giữa các lát, không cần khi chỉ có một lát.
    if (parts.length > 1)
      rays.forEach(({ kind, sin, cos }, p) => {
        const one = art.ramps.slices[kind],
          two = art.ramps.slices[before(p)],
          full = one.length - 1;
        const steep = Math.abs(cos) > Math.abs(sin),
          major = steep ? -cos : sin,
          size = Math.abs(major),
          slope = (steep ? sin : -cos) / major,
          sign = Math.sign(major),
          across = steep ? 1 : stride,
          along = (steep ? stride : 1) * sign,
          centre = cy * stride + 1 + cx,
          end = Math.ceil(outer * size) + 1;
        for (let i = Math.floor(inner * size) - 1; i <= end; i++) {
          const c = i * sign * slope,
            last = Math.floor(c + 1.5 / size);
          for (let j = Math.ceil(c - 1.5 / size); j <= last; j++) {
            const n = Math.round(clamp(Math.abs(j - c) * size - 0.5) * full),
              to = centre + i * along + j * across,
              color = pixels[to];
            if (one.indexOf(color) > n) pixels[to] = one[n];
            else if (two.indexOf(color) > n) pixels[to] = two[n];
          }
        }
      });
    for (const { kind, from, to } of parts) {
      // Lát một ngày quá hẹp cho nhãn, chú giải vẫn ghi số ngày.
      if (sizes[kind] < 2) continue;
      const middle = (from + to) / 2,
        r = (outer + inner) / 2;
      draw(
        "percent" + kind,
        percents[kind] + "%",
        Math.round(cx + Math.sin(middle) * r),
        Math.round(cy - Math.cos(middle) * r) - 12,
        0.5,
        // Lát hẹp: chỉ chép nét chữ để không đè sang lát bên.
        percents[kind] < 15 ? art.ramps.slices[kind].at(-1) : -1,
      );
    }
  }
  const month = display(days[0].date.slice(0, 7));
  draw("period", month, art.at.period, L.heading.period - 23);
  if (label.startsWith("Đến ")) {
    const y = L.stat.label - 22;
    draw("cut", label.slice(4, 9), stamp("until", L.hero.text, y), y);
  } else stamp(
    label === "Dự kiến" ? "hero1" : "hero0",
    L.hero.text,
    L.stat.label - 22,
  );
  draw("amount", money(s.amount), L.hero.text - 2, L.stat.value - 50);
  [s.total, s.lunch, s.dinner].forEach((n, i) =>
    draw("total", n, L.stats[i].text - 2, L.stat.value - 50),
  );
  // Vẽ cột trước biểu đồ tròn: hai thẻ chưa có gì khác trên các hàng này nên
  // mỗi khoảng hàng giống nhau chỉ vẽ một hàng rồi nhân lên nguyên khối.
  const slot = L.bars.w / weeks.length,
    most = Math.max(1, ...weeks.map((v) => v.lunch + v.dinner));
  const columns = weeks.map((v, i) => {
    const middle = Math.round(L.bars.x + (i + 0.5) * slot),
      size = (n: number) => Math.round((n / most) * L.bars.max);
    return {
      middle,
      meals: v.lunch + v.dinner,
      x: middle - L.bars.bar / 2,
      top: L.bars.base - size(v.lunch + v.dinner),
      // Hàng cuối của phần tối và hàng đầu của phần trưa, cách nhau 2px.
      dinner: L.bars.base - (v.lunch ? size(v.lunch) + 2 : 0),
      lunch: L.bars.base - size(v.lunch),
      split: v.dinner > 0,
    };
  });
  const [lunchRamp, dinnerRamp] = art.ramps.bars,
    corner = 6;
  const edges = new Set([L.bars.base]);
  for (const c of columns)
    if (c.meals) {
      for (let i = 0; i <= corner; i++) edges.add(c.top + i);
      if (c.split) edges.add(c.dinner).add(c.lunch);
    }
  const breaks = [...edges]
    .filter((y) => y <= L.bars.base)
    .sort((a, b) => a - b);
  for (let e = 1; e < breaks.length; e++) {
    const y = breaks[e - 1],
      row = y * stride;
    for (const c of columns) {
      if (!c.meals || y < c.top) continue;
      const inDinner = c.split && y < c.dinner;
      if (c.split && !inDinner && y < c.lunch) continue;
      const ramp = inDinner ? dinnerRamp : lunchRamp,
        start = row + 1 + c.x,
        dy = corner - (y - c.top) - 0.5;
      pixels.fill(ramp[ramp.length - 1], start, start + L.bars.bar);
      if (dy > 0)
        for (let i = 0; i < corner; i++) {
          const dx = corner - i - 0.5,
            cover = clamp(corner + 0.5 - Math.sqrt(dx * dx + dy * dy));
          pixels[start + i] = pixels[start + L.bars.bar - 1 - i] =
            ramp[Math.round(cover * (ramp.length - 1))];
        }
    }
    const rows = breaks[e] - y;
    for (let done = 1; done < rows; done *= 2)
      pixels.copyWithin(
        row + done * stride,
        row,
        row + Math.min(done, rows - done) * stride,
      );
  }
  columns.forEach(({ middle, meals, top }, i) => {
    draw("bar", meals, middle, top - 28, 0.5);
    const name = "week" + (i + 1);
    stamp(name, middle - Math.round(glyphs[name][2] / 2), L.bars.label - 18);
  });
  ring();
  L.legend.forEach(({ kind, y }, i) =>
    stamp(
      "legend-days",
      draw("legend", sizes[kind], art.at.legend[i], y - 19),
      y - 19,
    ),
  );
  stamp(
    "title-days",
    draw("title", days.length, art.at.title, L.calendar.title - 26),
    L.calendar.title - 26,
  );
  // Tuần có cùng kiểu ngày với một tuần đã vẽ thì chép nguyên khối ô.
  const offset = weekday(days[0].date),
    drawn = new Map<string, number>();
  for (let w = 0; w < weeks.length; w++) {
    const y = L.tile.y + w * L.tile.dy,
      row = Array.from({ length: 7 }, (_, i) => days[w * 7 + i - offset]),
      key = row.map((d) => (d ? mode(d) : "-")).join(""),
      same = drawn.get(key);
    if (same !== undefined)
      pixels.copyWithin(y * stride, same * stride, (same + L.tile.h) * stride);
    else
      row.forEach((d, i) => {
        if (d) stamp("tile" + mode(d), L.tile.x + i * L.tile.dx, y);
      });
    drawn.set(key, same ?? y);
  }
  days.forEach((d, i) =>
    draw(
      "day" + mode(d),
      d.date.slice(-2),
      L.tile.x + ((offset + i) % 7) * L.tile.dx + Math.round(L.tile.w / 2),
      L.tile.y + Math.floor((offset + i) / 7) * L.tile.dy + 3,
      0.5,
    ),
  );
  // Mẫu vẽ sẵn cho 6 tuần, tháng ngắn hơn thì kéo đáy thẻ lên.
  if (h < full)
    pixels.copyWithin(
      (h - L.tail) * stride,
      (full - L.tail) * stride,
      full * stride,
    );
  const header = new Uint8Array(13),
    view = new DataView(header.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  header.set([8, 3], 8);
  return [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("PLTE", new Uint8Array(art.palette)),
    chunk(
      "IDAT",
      deflateSync(pixels.subarray(0, stride * h), {
        level: 1,
        strategy: constants.Z_RLE,
      }),
    ),
    chunk("IEND", new Uint8Array()),
  ];
}
// Vẽ nháp một tháng mẫu có đủ bốn loại ngày rồi bỏ đi. V8 biên dịch code vẽ lúc
// Worker khởi động, nên báo cáo đầu tiên không phải trả phần CPU đó.
render(
  monthDays(firstMonth).map((d, i) => ({
    ...d,
    lunch: i % 4 > 1,
    dinner: i % 2 > 0,
  })),
);
export async function imageReport(days: Meal[]) {
  return new Blob(render(days), { type: "image/png" });
}
