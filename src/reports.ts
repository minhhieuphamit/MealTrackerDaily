import { firstMonth, pad, today } from "./shared";
export type Preferences = {
  enabled: boolean;
  image: boolean;
  excel: boolean;
  time: string;
};
export type Format = "png" | "xlsx";
export type Delivery = "automatic" | "manual" | "test" | "telegram_command";
export type Outcome = {
  format: Format;
  status: "sent" | "unknown" | "failed" | "duplicate";
  error?: string;
};
export type History = {
  id: number;
  report_month: string;
  notification_type: Delivery;
  report_format: Format | "text";
  status: string;
  error_message: string | null;
  created_at: string;
  sent_at: string | null;
};
export type HookState = {
  active: boolean;
  foreign: boolean;
  pending: number;
  failed: boolean;
};
export const formats = (p: Preferences): Format[] => [
  ...(p.image ? ["png" as const] : []),
  ...(p.excel ? ["xlsx" as const] : []),
];
export function shiftMonth(m: string, n: number) {
  const d = new Date(m + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export function previous(ms: number) {
  return shiftMonth(today(ms).slice(0, 7), -1);
}
export function hhmm(ms: number) {
  const d = new Date(ms + 7 * 3600000);
  return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes());
}
export function nextDate(time: string, ms = Date.now()) {
  const d = today(ms);
  const month = d.slice(0, 7);
  const next =
    d.endsWith("-01") && hhmm(ms) < time ? month : shiftMonth(month, 1);
  return (next <= firstMonth ? shiftMonth(firstMonth, 1) : next) + "-01";
}
export const resultLabel = (o: Outcome) =>
  o.format.toUpperCase() +
  " · " +
  (o.status === "sent"
    ? "Đã gửi"
    : o.status === "duplicate"
      ? "Đã xử lý"
      : o.error || "Gửi thất bại");
