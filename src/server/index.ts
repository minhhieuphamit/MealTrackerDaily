import {
  loadConfig,
  saveConfig,
  botToken,
  chatId,
  lookup,
  matches,
} from "./bot-config";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getSignedCookie, setSignedCookie, deleteCookie } from "hono/cookie";
import { secureHeaders } from "hono/secure-headers";
import { z } from "zod";
import {
  summary,
  today,
  yearRows,
  isTrackedMonth,
  isTrackedDate,
  notTracked,
  settings,
} from "../shared";
import { type Env, monthly, read, statement } from "./store";
import { hooks, receive } from "./webhook";
import { formats } from "../reports";
import {
  preferences,
  savePreferences,
  ready,
  send,
  cron,
  telegram,
} from "./telegram";
type Config = { Bindings: Env };
const app = new Hono<Config>().basePath("/api");
const year = z.string().regex(/^[12]\d{3}$/);
const month = z.string().regex(/^[12]\d{3}-(0[1-9]|1[012])$/);
const trackedMonth = month.refine(isTrackedMonth, "UNTRACKED");
const date = z.iso
  .date()
  .refine((d) => month.safeParse(d.slice(0, 7)).success)
  .refine(isTrackedDate, "UNTRACKED");
const meal = z.strictObject({
  lunch: z.boolean(),
  dinner: z.boolean(),
  note: z.string().trim().max(500).default(""),
});
const query = z.strictObject({ month: trackedMonth });
const ok = (c: Context, data: unknown = true) => c.json({ data });
const fail = (
  c: Context,
  status: 400 | 401 | 403 | 404 | 413 | 429 | 500 | 502 | 503,
  code: string,
  message: string,
) => c.json({ error: { code, message } }, status);
app.onError((err, c) =>
  err instanceof z.ZodError && err.issues.some((i) => i.message === "UNTRACKED")
    ? fail(c, 400, "UNTRACKED", notTracked())
    : err instanceof z.ZodError || err instanceof SyntaxError
      ? fail(c, 400, "INVALID", "Dữ liệu không hợp lệ")
      : fail(c, 500, "SERVER", "Không thể xử lý yêu cầu"),
);
app.notFound((c) => fail(c, 404, "NOT_FOUND", "Không tìm thấy"));
app.use(
  "*",
  secureHeaders(),
  bodyLimit({
    maxSize: 8192,
    onError: (c) => fail(c, 413, "SIZE", "Yêu cầu quá lớn"),
  }),
  async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    if (
      c.req.method !== "GET" &&
      c.req.path !== "/api/telegram/webhook" &&
      (c.req.header("origin") !== new URL(c.req.url).origin ||
        c.req.header("X-Meal") !== "1")
    )
      return fail(c, 403, "ORIGIN", "Yêu cầu bị từ chối");
    await next();
  },
);
app.post("/telegram/webhook", async (c) => {
  const result = await receive(c.env, c.req.raw, (job) =>
    c.executionCtx.waitUntil(job),
  );
  return result === 403 ? fail(c, 403, "WEBHOOK", "Không hợp lệ") : ok(c);
});
app.get("/health", (c) => ok(c));
app.post("/auth/login", async (c) => {
  const { password } = z
    .strictObject({ password: z.string().min(1).max(256) })
    .parse(await c.req.json());
  const e = c.env;
  if (
    !e.APP_PASSWORD_HASH ||
    e.SESSION_SECRET?.length < 32 ||
    !e.SESSION_SECRET
  )
    return fail(c, 503, "CONFIG", "Chưa cấu hình đăng nhập");
  const now = Date.now();
  const [, limit] = await e.DB.batch<{ hits: number }>([
    e.DB.prepare("DELETE FROM login_limits WHERE expires<=?").bind(now),
    e.DB.prepare(
      "INSERT INTO login_limits VALUES(?,?,1) ON CONFLICT(client) DO UPDATE SET hits=hits+1 RETURNING hits",
    ).bind(c.req.header("CF-Connecting-IP") || "local", now + 600000),
  ]);
  if (Number(limit.results[0].hits) > 8)
    return fail(c, 429, "LIMIT", "Thử lại sau 10 phút");
  const [iterations, salt, hash] = e.APP_PASSWORD_HASH.split(":");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: enc.encode(salt),
      iterations: Number(iterations),
      hash: "SHA-256",
    },
    key,
    256,
  );
  const expected = Uint8Array.from(atob(hash), (s) => s.charCodeAt(0));
  const bytes = new Uint8Array(bits);
  if (
    expected.length !== 32 ||
    bytes.reduce((diff, b, i) => diff | (b ^ expected[i]), 0) !== 0
  )
    return fail(c, 401, "PASSWORD", "Mật khẩu không đúng");
  const maxAge = 7 * 86400;
  await setSignedCookie(
    c,
    "meal",
    String(now + maxAge * 1000),
    e.SESSION_SECRET,
    {
      maxAge,
      httpOnly: true,
      secure: new URL(c.req.url).protocol === "https:",
      sameSite: "Strict",
      path: "/",
    },
  );
  return ok(c);
});
app.use("*", async (c, next) => {
  const token =
    c.env.SESSION_SECRET?.length >= 32 &&
    (await getSignedCookie(c, c.env.SESSION_SECRET, "meal"));
  if (!token || !(Number(token) > Date.now()))
    return fail(c, 401, "SESSION", "Vui lòng đăng nhập");
  await next();
});
app.get("/auth/session", (c) => ok(c));
app.post("/auth/logout", (c) => {
  deleteCookie(c, "meal", { path: "/" });
  return ok(c);
});
app.get("/meals", async (c) =>
  ok(c, await monthly(c.env.DB, trackedMonth.parse(c.req.query("month")))),
);
app.get("/meals/:date", async (c) => {
  const d = date.parse(c.req.param("date"));
  return ok(
    c,
    (await monthly(c.env.DB, d.slice(0, 7))).find((x) => x.date === d),
  );
});
app.put("/meals/:date", async (c) => {
  await statement(
    c.env.DB,
    date.parse(c.req.param("date")),
    meal.parse(await c.req.json()),
  ).run();
  return ok(c);
});
app.delete("/meals/:date", async (c) => {
  await statement(c.env.DB, date.parse(c.req.param("date"))).run();
  return ok(c);
});
app.post("/meals/bulk-update", async (c) => {
  const { dates, value } = z
    .strictObject({
      dates: z
        .array(date)
        .min(1)
        .max(31)
        .refine(
          (ds) =>
            new Set(ds.map((d) => d.slice(0, 7))).size === 1 &&
            new Set(ds).size === ds.length,
        ),
      value: meal.omit({ note: true }).nullable(),
    })
    .parse(await c.req.json());
  const db = c.env.DB,
    old = value ? await read(db, dates[0].slice(0, 7)) : [];
  await db.batch(
    dates.map((d) =>
      statement(
        db,
        d,
        value
          ? { ...value, note: old.find((x) => x.date === d)?.note || "" }
          : undefined,
      ),
    ),
  );
  return ok(c);
});
app.post("/meals/reset-month", async (c) => {
  const { month: m } = query.parse(await c.req.json());
  await c.env.DB.prepare(
    "DELETE FROM meal_overrides WHERE meal_date BETWEEN ? AND ?",
  )
    .bind(m + "-01", m + "-31")
    .run();
  return ok(c);
});
app.get("/reports/monthly", async (c) =>
  ok(
    c,
    summary(await monthly(c.env.DB, trackedMonth.parse(c.req.query("month")))),
  ),
);
app.get("/reports/yearly", async (c) => {
  const y = year.parse(c.req.query("year")),
    rows = await read(c.env.DB, y);
  return ok(c, yearRows(y, rows));
});
app.get("/settings", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT key,value FROM app_settings WHERE key IN ('tracking_start_date','meal_price','timezone')",
  ).all<{ key: string; value: string }>();
  const stored = Object.fromEntries(results.map((r) => [r.key, r.value]));
  if (Object.entries(settings).some(([k, v]) => stored[k] !== String(v)))
    return fail(c, 503, "CONFIG", "Cấu hình D1 không khớp phiên bản ứng dụng");
  return ok(c, settings);
});
app.get("/telegram/status", async (c) => {
  const e = await loadConfig(c.env);
  return ok(c, {
    configured: ready(e),
    hasToken: !!e.TELEGRAM_BOT_TOKEN,
    source: e.source,
    chatId: e.TELEGRAM_CHAT_ID,
    last: await e.DB.prepare(
      "SELECT MAX(sent_at) AS last FROM notification_logs",
    ).first("last"),
  });
});
app.post("/telegram/:step{bot|discover|configure}", async (c) => {
  const step = c.req.param("step");
  const body = z
    .strictObject({
      token: botToken.optional(),
      chatId: chatId.optional(),
      code: z.string().uuid().optional(),
    })
    .parse(await c.req.json());
  const token = body.token ?? (await loadConfig(c.env)).TELEGRAM_BOT_TOKEN;
  if (!token) return fail(c, 400, "TOKEN", "Nhập Bot Token để tiếp tục");
  const id = step === "configure" ? chatId.parse(body.chatId) : undefined;
  const result = await lookup(
    token,
    step === "bot" ? "getMe" : step === "discover" ? "getUpdates" : "getChat",
    id,
  );
  if (result.error) return fail(c, 502, "TELEGRAM", result.error);
  if (step === "bot") {
    const bot = z
      .object({ username: z.string().regex(/^[A-Za-z0-9_]+$/) })
      .parse(result.result);
    return ok(c, { username: bot.username, code: crypto.randomUUID() });
  }
  if (step === "discover") return ok(c, matches(result.result, body.code));
  const chat = z.object({ id: z.number() }).parse(result.result);
  if (String(chat.id) !== id) return fail(c, 400, "CHAT", "Chat ID không khớp");
  await saveConfig(c.env, { token, chatId: id });
  return ok(c);
});
const preferencesSchema = z
  .strictObject({
    enabled: z.boolean(),
    image: z.boolean(),
    excel: z.boolean(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  })
  .refine((v) => !v.enabled || v.image || v.excel);
app.get("/telegram/report-settings", async (c) =>
  ok(c, await preferences(c.env.DB)),
);
app.put("/telegram/report-settings", async (c) => {
  const p = preferencesSchema.parse(await c.req.json());
  await savePreferences(c.env.DB, p);
  return ok(c, p);
});
app.get("/telegram/history", async (c) =>
  ok(
    c,
    (
      await c.env.DB.prepare(
        "SELECT id, report_month,notification_type,report_format,attempt_count,status,error_message,created_at,sent_at FROM notification_logs ORDER BY id DESC LIMIT 10",
      ).all()
    ).results,
  ),
);
async function manage(c: Context<Config>, action: string) {
  const e = await loadConfig(c.env);
  try {
    return ok(c, await hooks(e, new URL(c.req.url).origin, action));
  } catch (err) {
    return fail(
      c,
      502,
      "HOOK",
      err instanceof Error ? err.message : "Không thể kết nối Telegram",
    );
  }
}
app.get("/telegram/webhook-status", (c) => manage(c, "webhook-status"));
app.post("/telegram/:action{setup-webhook|remove-webhook|sync-commands}", (c) =>
  manage(c, c.req.param("action")),
);
app.post("/telegram/send-test", async (c) => {
  const { month: m, options } = z
    .strictObject({
      month: trackedMonth,
      options: preferencesSchema.optional(),
    })
    .parse(await c.req.json());
  const f = formats(options ?? (await preferences(c.env.DB)));
  if (!f.length) return fail(c, 400, "FORMAT", "Chọn PNG hoặc Excel");
  const e = await loadConfig(c.env);
  if (!ready(e)) return fail(c, 503, "CONFIG", "Chưa cấu hình Telegram");
  return ok(c, await send(e, m, "test", f));
});
app.post("/telegram/:action{test|send-report}", async (c) => {
  const request = c.req.param("action") === "send-report"
    ? query.extend({ until: date.optional() }).parse(await c.req.json())
    : null;
  const m = request?.month;
  if (request?.until && (request.until !== today() || !request.until.startsWith(request.month)))
    return fail(c, 400, "DATE", "Ngày đã thay đổi. Hãy tải lại báo cáo.");
  const e = await loadConfig(c.env);
  if (!ready(e)) return fail(c, 503, "CONFIG", "Chưa cấu hình Telegram");
  const status = m
    ? (await send(e, m, "manual", ["png"], request?.until))[0].status
    : (await telegram(e)).status;
  return status === "sent"
    ? ok(c)
    : fail(
        c,
        502,
        "TELEGRAM",
        status === "unknown"
          ? "Chưa rõ kết quả. Kiểm tra Telegram trước khi gửi lại."
          : "Telegram từ chối yêu cầu",
      );
});
export default {
  fetch: app.fetch,
  scheduled: (event: ScheduledController, e: Env, ctx: ExecutionContext) =>
    ctx.waitUntil(cron(e, event.scheduledTime)),
};
