// Cấu hình chỉ đọc, đối chiếu với bản ghi D1 trong kiểm thử migration.
export const settings = {
  tracking_start_date: "2026-12-01",
  meal_price: 30000,
  timezone: "Asia/Ho_Chi_Minh",
} as const;
export const price = settings.meal_price;
export const start = settings.tracking_start_date;
export const firstMonth = start.slice(0, 7);
export const isTrackedDate = (date: string) => date >= start;
export const isTrackedMonth = (m: string) => m >= firstMonth;
export const notTracked = () =>
  "Hệ thống bắt đầu quản lý tiền ăn từ ngày " +
  display(start) +
  ". Tháng này chưa có dữ liệu theo dõi.";
const vn = new Intl.DateTimeFormat("sv-SE", {
  timeZone: settings.timezone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const currency = new Intl.NumberFormat("vi-VN");
export const money = (n: number) => currency.format(n) + "đ";
export const pad = (n: number) => String(n).padStart(2, "0");
export const today = (ms = Date.now()) => vn.format(ms);
export const display = (date: string) => date.split("-").reverse().join("/");
export const weekday = (date: string) => (new Date(date).getUTCDay() + 6) % 7;
export const week = [
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
  "Chủ nhật",
];
// Lịch mặc định: thứ 2–6 ăn tối, thứ 7 và chủ nhật cả hai bữa.
export const schedule = (date: string) =>
  !isTrackedDate(date)
    ? null
    : {
        lunch: weekday(date) >= 5,
        dinner: true,
      };
export type Meal = {
  date: string;
  lunch: boolean;
  dinner: boolean;
  note: string;
};
export type Telegram = {
  hasToken: boolean;
  source: "saved" | "secrets" | "locked";
  chatId?: string;
  configured: boolean;
  last: string | null;
};
export const count = (d: Meal) => Number(d.lunch) + Number(d.dinner);
export const options = ["Không ăn", "Chỉ ăn trưa", "Chỉ ăn tối", "Cả hai bữa"];
export const mode = (d: Meal) => +d.lunch + 2 * Number(d.dinner);
export function monthDays(month: string, overrides: Meal[] = []) {
  if (!isTrackedMonth(month)) return [];
  const map = new Map(overrides.map((d) => [d.date, d]));
  return Array.from(
    {
      length: new Date(
        Date.UTC(+month.slice(0, 4), +month.slice(5), 0),
      ).getUTCDate(),
    },
    (_, i) => {
      const date = month + "-" + pad(i + 1);
      return map.get(date) ?? { date, ...schedule(date)!, note: "" };
    },
  );
}
export function summary(days: Meal[], now = today()) {
  days = days.filter((d) => isTrackedDate(d.date));
  const lunch = days.filter((d) => d.lunch).length,
    dinner = days.filter((d) => d.dinner).length,
    total = lunch + dinner;
  const baseline =
    days.reduce((a, d) => a + 1 + Number(schedule(d.date)!.lunch), 0) * price;
  const groups = [
    "Hai bữa",
    "Một bữa",
    "Không ăn",
    "Chỉ ăn trưa",
    "Chỉ ăn tối",
  ].map((label, i) => {
    const list = days.filter((d) =>
      i < 3 ? count(d) === 2 - i : mode(d) === i - 2,
    );
    return {
      label,
      size: list.length,
      dates: list.map((d) => d.date.slice(-2)).join(", ") || "—",
      meals: list.length * (i === 0 ? 2 : i === 2 ? 0 : 1),
    };
  });
  return {
    lunch,
    dinner,
    total,
    amount: total * price,
    groups,
    baseline,
    saved: baseline - total * price,
    toDate: days.reduce(
      (a, d) => a + (d.date <= now ? count(d) * price : 0),
      0,
    ),
  };
}
export type YearRow =
  | { month: string; status: "untracked" }
  | ({ month: string; status: "past" | "current" | "future" } & ReturnType<
      typeof summary
    >);
export function yearRows(
  year: string,
  overrides: Meal[],
  now = today(),
): YearRow[] {
  const current = now.slice(0, 7);
  return Array.from({ length: 12 }, (_, i) => {
    const month = year + "-" + pad(i + 1);
    if (!isTrackedMonth(month)) return { month, status: "untracked" };
    return {
      month,
      status:
        month === current ? "current" : month < current ? "past" : "future",
      ...summary(monthDays(month, overrides), now),
    };
  });
}
export function annual(rows: YearRow[]) {
  const tracked = rows.filter((r) => r.status !== "untracked");
  const elapsed = tracked.filter((r) => r.status !== "future");
  const spent = elapsed.reduce((a, r) => a + r.toDate, 0);
  const projected = tracked.reduce((a, r) => a + r.amount, 0);
  const costs = elapsed.map((r) => r.toDate);
  const rank = (v: number) =>
    elapsed
      .filter((r) => r.toDate === v)
      .map((r) => Number(r.month.slice(-2)))
      .join(", ");
  return {
    spent,
    projected,
    remaining: projected - spent,
    months: elapsed.length,
    average: elapsed.length ? Math.round(spent / elapsed.length) : null,
    high: rank(Math.max(...costs)),
    low: rank(Math.min(...costs)),
  };
}
export function throughDate(days: Meal[], cutoff: string) {
  return days.filter((day) => day.date <= cutoff);
}
export function partialDate(days: Meal[]) {
  const last = days.at(-1)!.date;
  const next = new Date(last);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.getUTCDate() === 1 ? undefined : last;
}
export function exportLabel(days: Meal[], now = today()) {
  if (!days.length || days.some((d) => !isTrackedDate(d.date)))
    throw Error(notTracked());
  const end = partialDate(days);
  if (end) return "Đến " + display(end);
  return days.at(-1)!.date > now ? "Dự kiến" : "Theo lịch";
}
export function report(days: Meal[]) {
  const label = exportLabel(days);
  const s = summary(days);
  return [
    "TỔNG HỢP TIỀN ĂN THÁNG " + display(days[0].date.slice(0, 7)),
    label + " · Đơn giá: " + money(price) + "/bữa",
    ...s.groups
      .slice(0, 3)
      .map((g) => g.label + " (" + g.size + " ngày):\n" + g.dates),
    "Bữa trưa: " +
      s.lunch +
      " • Bữa tối: " +
      s.dinner +
      "\nTổng số bữa: " +
      s.total,
    (partialDate(days) ? "TỔNG TIỀN: " : "TỔNG TIỀN THEO LỊCH: ") + money(s.amount),
  ].join("\n\n");
}
// Số liệu hai biểu đồ trong ảnh báo cáo. Tuần trùng với hàng của lịch.
export function chart(days: Meal[]) {
  const sizes = [0, 0, 0, 0];
  const offset = weekday(days[0].date);
  const weeks: { lunch: number; dinner: number }[] = [];
  days.forEach((d, i) => {
    sizes[mode(d)]++;
    const w = (weeks[Math.floor((offset + i) / 7)] ??= { lunch: 0, dinner: 0 });
    w.lunch += +d.lunch;
    w.dinner += +d.dinner;
  });
  // Làm tròn theo phần dư lớn nhất để tổng luôn là 100%.
  const exact = sizes.map((n) => (n * 100) / days.length);
  const percents = exact.map(Math.floor);
  const rest = 100 - percents.reduce((a, n) => a + n, 0);
  exact
    .map((n, i) => ({ i, part: n - percents[i] }))
    .sort((a, b) => b.part - a.part)
    .slice(0, rest)
    .forEach(({ i }) => percents[i]++);
  return { sizes, percents, weeks };
}
