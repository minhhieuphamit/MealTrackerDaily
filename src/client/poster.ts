import {
  exportLabel,
  summary,
  display,
  week,
  weekday,
  price,
  money,
  count,
  options,
  mode,
  type Meal,
} from "../shared";
export async function poster(days: Meal[], dark: boolean) {
  const label = exportLabel(days);
  const probe = document.createElement("div");
  probe.className = dark ? "palette dark" : "palette";
  document.body.appendChild(probe);
  const token = (name: string) =>
    getComputedStyle(probe)
      .getPropertyValue("--" + name)
      .trim();
  const ink = token("ink"),
    muted = token("secondary"),
    bg = token("bg"),
    accent = token("accent"),
    on = token("on");
  const shades = ["rose", "blue", "green"].map((name) => [
    token(name + "-bg"),
    token(name),
  ]);
  probe.remove();
  const canvas = document.createElement("canvas");
  canvas.width = 2160;
  canvas.height = 2880;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1440);
  function text(
    v: string,
    x: number,
    y: number,
    size = 24,
    color = ink,
    center = false,
  ) {
    ctx.font = "600 " + size + 'px "Segoe UI",Arial,sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = center ? "center" : "left";
    ctx.fillText(v, x, y, center ? 130 : 960);
  }
  const s = summary(days),
    offset = weekday(days[0].date);
  text("Meal Tracker   /   Lịch ăn cá nhân", 52, 70, 28, muted);
  text(
    "Tháng " + display(days[0].date.slice(0, 7)) + " · " + label,
    52,
    145,
    56,
  );
  week.forEach((w, i) => text(w, 120 + i * 140, 220, 23, muted, true));
  days.forEach((d, i) => {
    const n = offset + i,
      x = 120 + (n % 7) * 140,
      y = 245 + Math.floor(n / 7) * 102;
    ctx.fillStyle = shades[count(d)][0];
    ctx.beginPath();
    ctx.roundRect(x - 65, y, 130, 93, 14);
    ctx.fill();
    text(d.date.slice(-2), x, y + 40, 32, shades[count(d)][1], true);
    text(options[mode(d)], x, y + 73, 19, shades[count(d)][1], true);
  });
  s.groups.slice(0, 3).forEach((g, i) => {
    text(g.label + " · " + g.size + " ngày", 52, 914 + i * 107, 26, muted);
    text(g.dates, 52, 958 + i * 107, 25);
  });
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(50, 1220, 980, 168, 25);
  ctx.fill();
  text(
    s.total + " bữa × " + money(price) + "   /   Tổng tiền theo lịch",
    90,
    1280,
    28,
    on,
  );
  text(money(s.amount), 90, 1350, 54, on);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/png"),
  );
}
