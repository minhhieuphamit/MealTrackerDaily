// Bố cục và màu dùng chung cho ảnh gửi Telegram và ảnh tải từ web.
// scripts/report-art.mjs cũng đọc file này nên không import gì ở đây.
// Màu theo thứ tự mode(): không ăn, trưa, tối, cả hai bữa.
export const light = {
  page: "#f2f5f3",
  card: "#ffffff",
  hero: "#0f4a3c",
  heroLabel: "#cfe6dc",
  heroInk: "#ffffff",
  title: "#0f3a2e",
  ink: "#14231d",
  muted: "#53625b",
  axis: "#d5dcd8",
  tile: ["#e8eaf0", "#ffe5c2", "#e6ddfd", "#cdf2df"],
  tone: ["#667085", "#9a4a05", "#5b2bc4", "#04664a"],
  bars: ["#e8930c", "#7c4dea"],
  stripes: ["#a9e8ca", "#ffd49a", "#d3c4fb"],
};
export const dark: typeof light = {
  page: "#0d1714",
  card: "#17241f",
  hero: "#14604d",
  heroLabel: "#cfe6dc",
  heroInk: "#ffffff",
  title: "#e6f4ed",
  ink: "#f1f7f4",
  muted: "#a9bab2",
  axis: "#33453d",
  tile: ["#28332f", "#4a3516", "#372a5e", "#144534"],
  tone: ["#a3afb0", "#ffcf87", "#cdbdff", "#86e5bd"],
  bars: ["#d98a1a", "#9b7bf5"],
  stripes: ["#2fa877", "#d98a1a", "#9b7bf5"],
};
export const width = 960;
export const radius = 24;
export const logo = { x: 36, y: 36, size: 86, radius: 22 };
export const heading = { x: 138, title: 77, period: 111 };
export const stat = { y: 156, h: 160, label: 208, value: 276 };
export const hero = { x: 36, w: 318, text: 63 };
export const stats = [375, 565, 755].map((x) => ({ x, w: 169, text: x + 32 }));
export const panel = { y: 340, h: 452, title: 394 };
export const donutCard = { x: 36, w: 430, text: 63 };
export const barCard = { x: 494, w: 430, text: 521 };
export const donut = { x: 251, y: 547, outer: 119, inner: 60 };
// Thứ tự lát bánh cũng là thứ tự chú giải.
export const slices = [1, 3, 0, 2];
export const legend = slices.map((kind, i) => ({
  kind,
  x: i % 2 ? 268 : 63,
  y: i < 2 ? 724 : 761,
}));
export const bars = {
  x: 521,
  w: 376,
  base: 686,
  max: 220,
  bar: 52,
  label: 715,
};
export const barLegend = [
  { x: 521, y: 761 },
  { x: 621, y: 761 },
];
export const calendar = { y: 816, title: 870, week: 913 };
export const tile = { x: 62, y: 931, w: 111, h: 56, dx: 121, dy: 64 };
export const tail = 60;
export const height = (rows: number) =>
  tile.y + (rows - 1) * tile.dy + tile.h + tail;
export const kinds = ["Không ăn", "Trưa", "Tối", "Trưa + Tối"];
export const groupNames = ["Không ăn", "Chỉ trưa", "Chỉ tối", "Hai bữa"];
export const weekNames = [
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
  "CN",
];
