import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { z } from "zod";
import { firstMonth, today, display, pad, notTracked } from "../shared";
import { previous, type HookState } from "../reports";
import { loadConfig } from "./bot-config";
import type { Env } from "./store";
import { ready, send } from "./telegram";

const commands = [
  ["start", "Mở menu"],
  ["baocao", "Ảnh báo cáo • /baocao 12/2026"],
  ["denhomnay", "Ảnh từ đầu tháng đến hôm nay"],
  ["excelhomnay", "Excel từ đầu tháng đến hôm nay"],
  ["thangnay", "Báo cáo tháng này"],
  ["thangtruoc", "Báo cáo tháng trước"],
  ["excel", "Bảng tính • /excel 12/2026"],
  ["help", "Hướng dẫn"],
].map(([command, description]) => ({ command, description }));
const inline = (text: string, callback_data: string) => ({
  text,
  callback_data,
});
const menu = [
  [inline("📸 Đến hôm nay", "denhomnay"), inline("📥 Excel đến hôm nay", "excelhomnay")],
  [inline("📊 Cả tháng này", "thangnay")],
  [inline("📅 Báo cáo tháng trước", "thangtruoc")],
  [inline("🗓 Chọn tháng", "year"), inline("📥 Xuất Excel", "excel")],
];
const help = commands
  .map((c) => "/" + c.command + " — " + c.description)
  .join("\n");
export function secret(e: Env) {
  return createHmac("sha256", e.SESSION_SECRET)
    .update("telegram-webhook-v3:" + e.TELEGRAM_BOT_TOKEN)
    .digest("hex");
}
export async function call(e: Env, method: string, params: object) {
  try {
    const res = await fetch(
      "https://api.telegram.org/bot" + e.TELEGRAM_BOT_TOKEN + "/" + method,
      {
        method: "POST",
        redirect: "manual",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(7000),
      },
    );
    const data = (await res.json()) as { ok: boolean; result: unknown };
    if (res.ok && data.ok) return data.result;
  } catch {
    /* Không ghi URL có token */
  }
  throw Error("Telegram không phản hồi hoặc đã từ chối yêu cầu");
}
export async function hooks(
  e: Env,
  origin: string,
  action: string,
): Promise<HookState> {
  if (!ready(e)) throw Error("Chưa cấu hình Telegram");
  const url = origin + "/api/telegram/webhook";
  const info = (await call(e, "getWebhookInfo", {})) as {
    url: string;
    pending_update_count: number;
    last_error_date?: number;
  };
  const state = {
    active: info.url === url,
    foreign: !!info.url && info.url !== url,
    pending: info.pending_update_count,
    failed: !!info.last_error_date,
  };
  if (action === "webhook-status") return state;
  if (state.foreign)
    throw Error(
      "Bot đang kết nối webhook khác. Cấu hình hiện tại được giữ nguyên.",
    );
  if (action === "setup-webhook") {
    if (!origin.startsWith("https://"))
      throw Error("Webhook cần tên miền HTTPS");
    await call(e, "setWebhook", {
      url,
      secret_token: secret(e),
      allowed_updates: ["message", "callback_query"],
      max_connections: 1,
      drop_pending_updates: false,
    });
    state.active = true;
  } else if (action === "remove-webhook") {
    if (state.active)
      await call(e, "deleteWebhook", { drop_pending_updates: false });
    state.active = false;
  } else if (action === "sync-commands")
    await call(e, "setMyCommands", { commands });
  return state;
}
function picker(year: number) {
  const rows = [];
  for (let i = 1; i <= 12; i += 3) {
    const row = [];
    for (let j = i; j < i + 3; j++) {
      const m = year + "-" + pad(j);
      if (m >= firstMonth)
        row.push(inline("Tháng " + j, "baocao " + display(m)));
    }
    if (row.length) rows.push(row);
  }
  const nav = [];
  if (year > +firstMonth.slice(0, 4))
    nav.push(inline("‹ " + (year - 1), "year " + (year - 1)));
  if (year < 2999) nav.push(inline(year + 1 + " ›", "year " + (year + 1)));
  rows.push(nav);
  return rows;
}
export async function command(
  e: Env,
  raw: string,
  ms: number,
  callback?: { id: string; messageId: number },
) {
  const chat_id = e.TELEGRAM_CHAT_ID;
  const current = today(ms).slice(0, 7);
  const say = (text: string, rows?: typeof menu) =>
    call(e, "sendMessage", {
      chat_id,
      text,
      reply_markup: rows ? { inline_keyboard: rows } : undefined,
    });
  if (callback)
    await call(e, "answerCallbackQuery", {
      callback_query_id: callback.id,
    }).catch(() => null);
  const text = raw
    .trim()
    .replace(/^\//, "")
    .replace(/^([a-z]+)@\w+/i, "$1")
    .toLowerCase();
  if (/^start(?:\s|$)/.test(text))
    return say(
      "🍱 MEAL TRACKER\nTrợ lý quản lý tiền ăn cá nhân.\nChọn chức năng bên dưới.",
      menu,
    );
  if (text === "help") return say(help, menu);
  if (callback && /^year( [12]\d{3})?$/.test(text)) {
    const year = Number(text.split(" ")[1] ?? current.slice(0, 4));
    if (year < +firstMonth.slice(0, 4)) return say(notTracked());
    return call(e, "editMessageText", {
      chat_id,
      message_id: callback.messageId,
      text: "Chọn tháng báo cáo · " + year,
      reply_markup: { inline_keyboard: picker(year) },
    });
  }
  const until = text === "denhomnay" || text === "excelhomnay" ? today(ms) : undefined;
  const match = until ? [text, text] :
    /^(baocao|excel|thangnay|thangtruoc)(?:\s+(0?[1-9]|1[0-2])\/([12]\d{3}))?$/.exec(
      text,
    );
  if (!match)
    return say(
      "Dùng /baocao 12/2026 hoặc /excel 12/2026. Xem /help để biết thêm.",
    );
  const m =
    match[1] === "thangtruoc"
      ? previous(ms)
      : match[2]
        ? match[3] + "-" + pad(+match[2])
        : current;
  if (m < firstMonth) return say(notTracked());
  const [r] = await send(e, m, "telegram_command", [
    match[1].startsWith("excel") ? "xlsx" : "png",
  ], until);
  if (r.status === "failed")
    await say("Không gửi được tệp. Vui lòng kiểm tra lịch sử trong Cài đặt.");
}
const message = z.object({
  chat: z.object({ id: z.number().int() }),
  message_id: z.number().int(),
  date: z.number().int(),
  text: z.string().optional(),
});
const update = z.object({
  update_id: z.number().int().nonnegative(),
  message: message.optional(),
  callback_query: z
    .object({ id: z.string().max(128), data: z.string().max(64), message })
    .optional(),
});
// Chạy nháp phần kiểm tra lệnh lúc khởi động để lệnh đầu tiên tốn ít CPU hơn.
update.safeParse({
  update_id: 0,
  message: { message_id: 0, date: 0, chat: { id: 0 }, text: "/" },
});
createHmac("sha256", "warm").update("warm").digest("hex");
export async function receive(
  env: Env,
  request: Request,
  background: (job: Promise<unknown>) => void,
) {
  const given = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(given)) return 403;
  const e = await loadConfig(env);
  if (!ready(e) || !timingSafeEqual(Buffer.from(given), Buffer.from(secret(e))))
    return 403;
  const parsed = update.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return 200;
  const { update_id, message: msg, callback_query: cb } = parsed.data;
  const source = cb?.message ?? msg;
  if (!source || String(source.chat.id) !== e.TELEGRAM_CHAT_ID) return 200;
  const now = Date.now();
  if (!cb && (!msg?.text?.startsWith("/") || msg.date * 1000 < now - 600000))
    return 200;
  const [, claim] = await e.DB.batch([
    e.DB.prepare("DELETE FROM telegram_updates WHERE received<?").bind(
      now - 172800000,
    ),
    e.DB.prepare(
      "INSERT OR IGNORE INTO telegram_updates(update_id,received) SELECT ?,? WHERE (SELECT count(*) FROM telegram_updates WHERE received>?)<12",
    ).bind(update_id, now, now - 60000),
  ]);
  if (claim.meta.changes === 1)
    background(
      command(
        e,
        cb?.data ?? msg!.text!,
        now,
        cb ? { id: cb.id, messageId: source.message_id } : undefined,
      ).catch(() => console.error("Không xử lý được lệnh Telegram")),
    );
  return 200;
}
