import {
  exportLabel,
  summary,
  chart,
  display,
  weekday,
  money,
  mode,
  type Meal,
} from "../shared";
import * as L from "../report-layout";
const scale = 2;
export async function poster(days: Meal[], dark: boolean) {
  const label = exportLabel(days),
    s = summary(days),
    { sizes, percents, weeks } = chart(days),
    t = dark ? L.dark : L.light,
    height = L.height(weeks.length);
  const bowl = new Image();
  bowl.src = "/bowl-192.png";
  await bowl.decode();
  const canvas = document.createElement("canvas");
  canvas.width = L.width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    r: number | number[] = 0,
  ) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function text(
    v: string | number,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = 700,
    align: CanvasTextAlign = "left",
    max?: number,
  ) {
    ctx.font = weight + " " + size + 'px "Segoe UI",system-ui,Arial,sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(String(v), x, y, max);
  }
  rect(0, 0, L.width, height, t.page);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(L.logo.x, L.logo.y, L.logo.size, L.logo.size, L.logo.radius);
  ctx.clip();
  ctx.drawImage(bowl, L.logo.x, L.logo.y, L.logo.size, L.logo.size);
  ctx.restore();
  text("Meal Tracker", L.heading.x, L.heading.title, 35, t.title);
  text(
    "Báo cáo Tháng " + display(days[0].date.slice(0, 7)),
    L.heading.x,
    L.heading.period,
    23,
    t.muted,
    400,
  );
  rect(L.hero.x, L.stat.y, L.hero.w, L.stat.h, t.hero, L.radius);
  text(
    label.startsWith("Đến ") ? "Tổng tiền đến " + label.slice(4, 9) : "Tổng tiền (" + label + ")",
    L.hero.text,
    L.stat.label,
    22,
    t.heroLabel,
    400,
  );
  text(
    money(s.amount),
    L.hero.text - 2,
    L.stat.value,
    50,
    t.heroInk,
    700,
    "left",
    L.hero.w - 44,
  );
  [
    ["Số bữa", s.total],
    ["Trưa", s.lunch],
    ["Tối", s.dinner],
  ].forEach(([title, n], i) => {
    const c = L.stats[i];
    rect(c.x, L.stat.y, c.w / 2, L.stat.h, t.stripes[i], [
      L.radius,
      0,
      0,
      L.radius,
    ]);
    rect(c.x + 8, L.stat.y, c.w - 8, L.stat.h, t.card, L.radius);
    text(title, c.text, L.stat.label, 22, t.ink, 400);
    text(n, c.text - 2, L.stat.value, 50, t.ink);
  });
  for (const [card, title] of [
    [L.donutCard, "Phân bổ theo ngày"],
    [L.barCard, "Thống kê theo tuần"],
  ] as const) {
    rect(card.x, L.panel.y, card.w, L.panel.h, t.card, L.radius);
    text(title, card.text, L.panel.title, 26, t.title);
  }
  const { x: cx, y: cy, outer, inner } = L.donut,
    parts = L.slices.filter((k) => sizes[k]);
  let from = -Math.PI / 2;
  for (const kind of parts) {
    const to = from + (sizes[kind] / days.length) * 2 * Math.PI,
      middle = (from + to) / 2,
      r = (outer + inner) / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, outer, from, to);
    ctx.arc(cx, cy, inner, to, from, true);
    ctx.closePath();
    ctx.fillStyle = t.tile[kind];
    ctx.fill();
    // Lát một ngày quá hẹp cho nhãn, chú giải vẫn ghi số ngày.
    if (sizes[kind] > 1)
      text(
        percents[kind] + "%",
        cx + Math.cos(middle) * r,
        cy + Math.sin(middle) * r + 7,
        19,
        t.tone[kind],
        700,
        "center",
      );
    from = to;
  }
  if (parts.length > 1) {
    ctx.strokeStyle = t.card;
    ctx.lineWidth = 2;
    let angle = -Math.PI / 2;
    for (const kind of parts) {
      ctx.beginPath();
      ctx.moveTo(
        cx + Math.cos(angle) * (inner - 1),
        cy + Math.sin(angle) * (inner - 1),
      );
      ctx.lineTo(
        cx + Math.cos(angle) * (outer + 1),
        cy + Math.sin(angle) * (outer + 1),
      );
      ctx.stroke();
      angle += (sizes[kind] / days.length) * 2 * Math.PI;
    }
  }
  for (const { kind, x, y } of L.legend) {
    rect(x, y - 14, 15, 15, t.tile[kind], 7.5);
    text(
      L.groupNames[kind] + ": " + sizes[kind] + " ngày",
      x + 24,
      y,
      19,
      t.ink,
      400,
      "left",
      172,
    );
  }
  rect(L.bars.x, L.bars.base, L.bars.w, 2, t.axis);
  const slot = L.bars.w / weeks.length,
    most = Math.max(1, ...weeks.map((v) => v.lunch + v.dinner));
  weeks.forEach((v, i) => {
    const middle = L.bars.x + (i + 0.5) * slot,
      x = middle - L.bars.bar / 2,
      lunch = (v.lunch / most) * L.bars.max,
      dinner = (v.dinner / most) * L.bars.max,
      cap = [6, 6, 0, 0];
    if (lunch)
      rect(
        x,
        L.bars.base - lunch,
        L.bars.bar,
        lunch,
        t.bars[0],
        dinner ? 0 : cap,
      );
    if (dinner)
      rect(
        x,
        L.bars.base - lunch - dinner,
        L.bars.bar,
        dinner - (lunch ? 2 : 0),
        t.bars[1],
        cap,
      );
    text(
      v.lunch + v.dinner,
      middle,
      L.bars.base - lunch - dinner - 8,
      20,
      t.ink,
      700,
      "center",
    );
    text("Tuần " + (i + 1), middle, L.bars.label, 18, t.muted, 400, "center");
  });
  L.barLegend.forEach(({ x, y }, i) => {
    rect(x, y - 14, 15, 15, t.bars[i], 7.5);
    text(L.kinds[i + 1], x + 24, y, 19, t.ink, 400);
  });
  rect(36, L.calendar.y, 888, height - 36 - L.calendar.y, t.card, L.radius);
  text("Tổng quan " + days.length + " ngày", 63, L.calendar.title, 26, t.title);
  L.weekNames.forEach((name, i) =>
    text(
      name,
      L.tile.x + L.tile.w / 2 + i * L.tile.dx,
      L.calendar.week,
      20,
      t.muted,
      400,
      "center",
    ),
  );
  const offset = weekday(days[0].date);
  days.forEach((d, i) => {
    const x = L.tile.x + ((offset + i) % 7) * L.tile.dx,
      y = L.tile.y + Math.floor((offset + i) / 7) * L.tile.dy,
      k = mode(d),
      middle = x + L.tile.w / 2;
    rect(x, y, L.tile.w, L.tile.h, t.tile[k], 12);
    text(
      d.date.slice(-2),
      middle,
      y + 27,
      24,
      k ? t.ink : t.tone[0],
      700,
      "center",
    );
    text(L.kinds[k], middle, y + 47, 16, t.tone[k], 600, "center", 103);
  });
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/png"),
  );
}
