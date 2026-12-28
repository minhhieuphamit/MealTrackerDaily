import type { Row } from "write-excel-file/universal-single-thread";
import {
  exportLabel,
  summary,
  week,
  weekday,
  display,
  price,
  count,
  type Meal,
} from "./shared";
const header = (labels: string[]): Row =>
  labels.map((value) => ({
    value,
    fontWeight: "bold",
    backgroundColor: "#047857",
    color: "#FFFFFF",
  }));
const cash = (value: number, formula?: string) => ({
  value,
  formula,
  format: '#,##0 "₫"',
});
export function workbook(days: Meal[]) {
  const label = exportLabel(days);
  const s = summary(days),
    end = days.length + 1;
  const info: Row[] = [
    header([
      "Meal Tracker",
      display(days[0].date.slice(0, 7)),
      "Danh sách ngày",
    ]),
    ["Trạng thái", label],
    ["Đến hôm nay", cash(s.toDate)],
    ["Đơn giá", cash(price)],
    ["Bữa trưa", s.lunch],
    ["Bữa tối", s.dinner],
    ["Tổng số bữa", s.total],
    ...s.groups.map((g) => [g.label + " (ngày)", g.size, g.dates]),
    ["Tổng tiền", cash(s.amount)],
  ];
  const details: Row[] = [
    header([
      "STT",
      "Ngày",
      "Thứ",
      "Bữa trưa",
      "Bữa tối",
      "Tổng số bữa",
      "Đơn giá",
      "Thành tiền",
      "Ghi chú",
    ]),
    ...days.map((d, i) => [
      i + 1,
      display(d.date),
      week[weekday(d.date)],
      +d.lunch,
      +d.dinner,
      { value: count(d), formula: "SUM(D" + (i + 2) + ":E" + (i + 2) + ")" },
      cash(price),
      cash(count(d) * price, "F" + (i + 2) + "*G" + (i + 2)),
      { value: d.note, wrap: true },
    ]),
    [
      null,
      "Tổng cộng",
      null,
      { value: s.lunch, formula: "SUM(D2:D" + end + ")" },
      { value: s.dinner, formula: "SUM(E2:E" + end + ")" },
      { value: s.total, formula: "SUM(F2:F" + end + ")" },
      null,
      cash(s.amount, "SUM(H2:H" + end + ")"),
    ],
  ];
  function columns(data: Row[]) {
    return data[0].map((_, i) => ({
      width: Math.min(
        i === 2 ? 145 : 55,
        Math.max(
          10,
          ...data.map((row) => {
            const cell = row[i];
            return (
              String(
                cell && typeof cell === "object" && "value" in cell
                  ? (cell?.value ?? "")
                  : (cell ?? ""),
              ).length + 5
            );
          }),
        ),
      ),
    }));
  }
  return [
    { sheet: "Tổng hợp", data: info, columns: columns(info) },
    { sheet: "Chi tiết", data: details, columns: columns(details) },
  ];
}
