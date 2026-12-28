import { z } from "zod";
import type { Env } from "./store";

export const botToken = z
  .string()
  .trim()
  .regex(/^\d{5,20}:[A-Za-z0-9_-]{25,100}$/);
export const chatId = z
  .string()
  .trim()
  .regex(/^-?[1-9]\d{0,18}$/);
export const config = z.strictObject({ token: botToken, chatId });
const enc = new TextEncoder();
async function key(e: Env) {
  const master = await crypto.subtle.importKey(
    "raw",
    enc.encode(e.SESSION_SECRET),
    "HKDF",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: enc.encode("MealTracker"),
      info: enc.encode("telegram-config-v1"),
    },
    master,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function saveConfig(e: Env, credentials: z.infer<typeof config>) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(e),
    enc.encode(JSON.stringify(credentials)),
  );
  const sealed = btoa(String.fromCharCode(...iv, ...new Uint8Array(data)));
  await e.DB.prepare(
    "INSERT INTO telegram_config(id,ciphertext) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET ciphertext=excluded.ciphertext,updated_at=CURRENT_TIMESTAMP",
  )
    .bind(sealed)
    .run();
}
export async function loadConfig(e: Env) {
  const sealed = await e.DB.prepare(
    "SELECT ciphertext FROM telegram_config WHERE id=1",
  ).first<string>("ciphertext");
  if (!sealed) return { ...e, source: "secrets" as const };
  try {
    const bytes = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, 12) },
      await key(e),
      bytes.slice(12),
    );
    const pair = config.parse(JSON.parse(new TextDecoder().decode(plain)));
    return {
      ...e,
      TELEGRAM_BOT_TOKEN: pair.token,
      TELEGRAM_CHAT_ID: pair.chatId,
      source: "saved" as const,
    };
  } catch {
    console.error("Không thể mở cấu hình Telegram");
    return {
      ...e,
      TELEGRAM_BOT_TOKEN: undefined,
      TELEGRAM_CHAT_ID: undefined,
      source: "locked" as const,
    };
  }
}
type Update = {
  message?: {
    date: number;
    text?: string;
    chat: { type: string; id: number; first_name?: string; username?: string };
  };
};
export async function lookup(
  token: string,
  method: "getMe" | "getUpdates" | "getChat",
  id?: string,
) {
  try {
    const res = await fetch(
      "https://api.telegram.org/bot" + token + "/" + method,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          method === "getUpdates"
            ? { timeout: 0, limit: 100 }
            : { chat_id: id },
        ),
        redirect: "manual",
        signal: AbortSignal.timeout(7000),
      },
    );
    if (res.status >= 300 && res.status < 400)
      return {
        error: "Telegram chuyển hướng yêu cầu. Đã dừng để bảo vệ token.",
      };
    if (res.status === 401 || res.status === 404)
      return {
        error:
          "Bot Token không hợp lệ hoặc đã bị thu hồi. Kiểm tra lại trong BotFather.",
      };
    if (res.status === 409)
      return {
        error:
          "Bot đang dùng webhook hoặc có ứng dụng khác nhận cập nhật. Hãy nhập Chat ID thủ công.",
      };
    if (res.status === 429)
      return { error: "Telegram đang giới hạn yêu cầu. Hãy thử lại sau." };
    const data = (await res.json()) as { ok: boolean; result: unknown };
    if (!res.ok || !data.ok)
      return {
        error:
          "Telegram từ chối. Kiểm tra Bot Token, Chat ID và việc bấm Start.",
      };
    return { result: data.result };
  } catch {
    return { error: "Không kết nối được Telegram. Hãy thử lại." };
  }
}
export function matches(input: unknown, code?: string) {
  if (!Array.isArray(input)) return [];
  const found = new Map<string, { id: string; name: string }>();
  for (const { message: m } of input as Update[]) {
    if (!m || m.chat.type !== "private" || m.date < Date.now() / 1000 - 600)
      continue;
    if (m.text !== (code ? "/start " + code : "/start")) continue;
    const id = String(m.chat.id);
    found.set(id, {
      id,
      name: m.chat.username
        ? "@" + m.chat.username
        : m.chat.first_name || "Tài khoản riêng",
    });
  }
  return [...found.values()].reverse();
}
