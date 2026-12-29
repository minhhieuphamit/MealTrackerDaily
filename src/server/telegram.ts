import { loadConfig } from "./bot-config";
import { isTrackedMonth, today, throughDate, partialDate } from "../shared";
import {
  formats,
  hhmm,
  previous,
  type Outcome,
  type Preferences,
  type Delivery,
  type Format,
} from "../reports";
import { imageReport } from "./image";
import { spreadsheet } from "../spreadsheet";
import { type Env, monthly } from "./store";
export const ready = (e: Env) => !!(e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_CHAT_ID);
export async function telegram(
  e: Env,
  file?: { blob: Blob; name: string; format: Format },
) {
  try {
    const form = new FormData();
    form.set("chat_id", e.TELEGRAM_CHAT_ID!);
    if (file)
      form.set(
        file.format === "png" ? "photo" : "document",
        file.blob,
        file.name,
      );
    const response = await fetch(
      "https://api.telegram.org/bot" +
        e.TELEGRAM_BOT_TOKEN +
        "/" +
        (file
          ? file.format === "png"
            ? "sendPhoto"
            : "sendDocument"
          : "getChat"),
      {
        method: "POST",
        redirect: "manual",
        body: form,
        signal: AbortSignal.timeout(7000),
      },
    );
    if (response.status >= 300 && response.status < 400)
      return { status: "failed" };
    const data = (await response.json()) as {
      ok: boolean;
      result?: { message_id: number };
      parameters?: { retry_after: number };
    };
    if (data.ok && data.result)
      return { status: "sent", id: String(data.result.message_id) };
    if (data.ok === false)
      return {
        status: "failed",
        error:
          response.status === 403
            ? "Bot bị chặn hoặc không có quyền gửi"
            : response.status === 429
              ? "Telegram giới hạn tần suất"
              : "Telegram từ chối (" + response.status + ")",
        delay:
          response.status === 429
            ? (data.parameters?.retry_after ?? 1)
            : response.status >= 500
              ? 1
              : 0,
      };
  } catch {
    /* Không ghi URL chứa token */
  }
  return { status: "unknown" };
}

const keys = [
  "monthly_report_enabled",
  "monthly_report_send_image",
  "monthly_report_send_excel",
  "monthly_report_time",
];
export async function preferences(db: D1Database): Promise<Preferences> {
  const { results } = await db
    .prepare("SELECT key,value FROM app_settings WHERE key IN (?,?,?,?)")
    .bind(...keys)
    .all<{ key: string; value: string }>();
  const values = new Map(results.map((r) => [r.key, r.value]));
  const [enabled, image, excel, time] = keys.map((k) => values.get(k));
  return {
    enabled: enabled === "1",
    image: image === "1",
    excel: excel === "1",
    time: time ?? "08:00",
  };
}
export async function savePreferences(db: D1Database, p: Preferences) {
  const values = [+p.enabled, +p.image, +p.excel, p.time];
  await db.batch(
    keys.map((key, i) =>
      db
        .prepare(
          "INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP",
        )
        .bind(key, String(values[i])),
    ),
  );
}
async function deliver(
  e: Env,
  m: string,
  type: Delivery,
  format: Format,
  days: Awaited<ReturnType<typeof monthly>>,
): Promise<Outcome> {
  const row = await e.DB.prepare(
    "INSERT INTO notification_logs(report_month,notification_type,report_format,status) VALUES(?,?,?,'pending') ON CONFLICT(report_month,notification_type,report_format) WHERE notification_type='automatic' DO UPDATE SET updated_at=CURRENT_TIMESTAMP WHERE status='pending' AND attempt_count=0 AND updated_at<datetime('now','-50 seconds') RETURNING id",
  )
    .bind(m, type, format)
    .first<{ id: number }>();
  if (!row) return { format, status: "duplicate" };
  let error = "Không thể tạo tệp " + format.toUpperCase();
  let id: string | null = null;
  let status: Outcome["status"] = "failed";
  try {
    const blob = format === "png" ? await imageReport(days) : spreadsheet(days);
    for (let n = 1; n <= 3; n++) {
      await e.DB.prepare(
        "UPDATE notification_logs SET attempt_count=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
        .bind(n, row.id)
        .run();
      const r = await telegram(e, {
        blob,
        name: "MealTracker_" + m + (partialDate(days) ? "_den_" + partialDate(days) : "") + "." + format,
        format,
      });
      if (r.status === "sent") {
        status = "sent";
        id = r.id ?? null;
        error = "";
        break;
      }
      if (r.status === "unknown") {
        status = "unknown";
        error = "Chưa xác định kết quả. Kiểm tra Telegram trước khi gửi lại.";
        break;
      }
      error = r.error ?? "Telegram từ chối";
      if (!r.delay || r.delay > 5 || n === 3) break;
      await new Promise((resolve) => setTimeout(resolve, r.delay! * 1000));
    }
  } catch {
    console.error("Lỗi xử lý báo cáo", m, format);
  }
  if (error) console.error(m, format, error);
  await e.DB.prepare(
    "UPDATE notification_logs SET status=?,telegram_message_id=?,error_message=?,sent_at=CASE WHEN ?='sent' THEN CURRENT_TIMESTAMP END,updated_at=CURRENT_TIMESTAMP WHERE id=?",
  )
    .bind(status, id, error || null, status, row.id)
    .run();
  return { format, status, error: error || undefined };
}
export async function send(
  e: Env,
  m: string,
  type: Delivery,
  requested: Format[] = ["png"],
  until?: string,
) {
  if (!isTrackedMonth(m) || !ready(e)) throw Error("Không thể gửi báo cáo");
  const all = await monthly(e.DB, m);
  const days = until ? throughDate(all, until) : all;
  if (!days.length) throw Error("Chưa có ngày để xuất");
  const results: Outcome[] = [];
  for (const format of requested)
    results.push(await deliver(e, m, type, format, days));
  return results;
}
// Số phút tính từ giờ hẹn mà cron còn gửi hoặc gửi lại.
const span = 6;
const minuteOf = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3);
export async function cron(e: Env, ms: number) {
  const m = previous(ms);
  if (!today(ms).endsWith("-01") || !isTrackedMonth(m)) return;
  const p = await preferences(e.DB);
  const now = hhmm(ms),
    late = minuteOf(now) - minuteOf(p.time),
    list = formats(p);
  if (!p.enabled || !list.length || late < 0 || late >= span) return;
  // Mỗi phút một định dạng để ảnh và Excel có hạn mức CPU riêng. Phút cuối ngày
  // xét tất cả vì cron không chạy tiếp.
  const turn = now === "23:59" ? list : [list[late % list.length]];
  const { results } = await e.DB.prepare(
    "SELECT report_format AS format,status='pending' AND attempt_count=0 AS stuck FROM notification_logs WHERE report_month=? AND notification_type='automatic'",
  )
    .bind(m)
    .all<{ format: string; stuck: number }>();
  // Các phút sau chỉ gửi lại phần bị ngắt trước khi gọi Telegram.
  const wanted = turn.filter((f) => {
    const row = results.find((r) => r.format === f);
    return row ? row.stuck : late < list.length;
  });
  if (!wanted.length) return;
  const resolved = await loadConfig(e);
  if (!ready(resolved)) return;
  return send(resolved, m, "automatic", wanted);
}
