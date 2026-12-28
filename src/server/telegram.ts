import { loadConfig } from "./bot-config";
import { isTrackedMonth, today } from "../shared";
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
import { spreadsheet } from "./spreadsheet";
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
    "INSERT INTO notification_logs(report_month,notification_type,report_format,status) VALUES(?,?,?,'pending') ON CONFLICT DO NOTHING RETURNING id",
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
        name: "MealTracker_" + m + "." + format,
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
) {
  if (!isTrackedMonth(m) || !ready(e)) throw Error("Không thể gửi báo cáo");
  const days = await monthly(e.DB, m);
  const results: Outcome[] = [];
  for (const format of requested)
    results.push(await deliver(e, m, type, format, days));
  return results;
}
export async function cron(e: Env, ms: number) {
  if (!today(ms).endsWith("-01") || !isTrackedMonth(previous(ms))) return;
  const p = await preferences(e.DB);
  if (!p.enabled || p.time !== hhmm(ms)) return;
  const resolved = await loadConfig(e);
  if (!ready(resolved)) return;
  return send(resolved, previous(ms), "automatic", formats(p));
}
