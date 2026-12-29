import { receive, secret, command, hooks } from "../src/server/webhook";
import { loadConfig } from "../src/server/bot-config";
import { savePreferences, preferences } from "../src/server/telegram";
import { nextDate } from "../src/reports";
import { imageReport } from "../src/server/image";
import { it, expect, afterAll, beforeAll, vi } from "vitest";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";
import { randomBytes, pbkdf2Sync } from "node:crypto";
import { Hono } from "hono";
import { setSignedCookie } from "hono/cookie";
import worker from "../src/server/index";
import { cron } from "../src/server/telegram";
import { monthly, type Env } from "../src/server/store";
import {
  annual,
  yearRows,
  schedule,
  settings,
  today,
  monthDays,
  summary,
  chart,
  report,
} from "../src/shared";
const mf = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: "export default {}",
    d1Databases: ["DB"],
  }),
);
const password = randomBytes(16).toString("hex"),
  salt = randomBytes(16).toString("hex");
let env: Env,
  cookie = "";
beforeAll(async () => {
  const DB = await mf.getD1Database("DB");
  await DB.exec(
    readFileSync("migrations/0001_init.sql", "utf8")
      .replace(/\s+/g, " ")
      .replaceAll(";", ";\n")
      .trim(),
  );
  await DB.exec(
    readFileSync("migrations/0003_telegram.sql", "utf8")
      .replace(/\s+/g, " ")
      .trim(),
  );
  for (const f of ["0002_settings", "0004_reports"])
    await DB.exec(
      readFileSync("migrations/" + f + ".sql", "utf8")
        .replace(/\s+/g, " ")
        .replaceAll(";", ";\n")
        .trim(),
    );
  env = {
    DB: DB as unknown as D1Database,
    APP_PASSWORD_HASH:
      "100000:" +
      salt +
      ":" +
      pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("base64"),
    SESSION_SECRET: randomBytes(32).toString("hex"),
    TELEGRAM_BOT_TOKEN: "test",
    TELEGRAM_CHAT_ID: "test",
  };
}, 20000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await mf.dispose();
});
const origin = "https://example.org";
const api = (
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  token = cookie,
) =>
  worker.fetch(
    new Request(origin + "/api/" + path, {
      method,
      headers: {
        cookie: token,
        origin,
        "X-Meal": "1",
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
    env,
  );
it.each([
  ["2027-02", 28],
  ["2028-02", 29],
  ["2027-04", 30],
  ["2026-12", 31],
] as const)("lịch %s", (m, n) => expect(monthDays(m)).toHaveLength(n));
it("giờ Việt Nam và chuyển năm", () =>
  expect(today(Date.parse("2026-12-31T17:00Z"))).toBe("2027-01-01"));
it("mặc định, đến hôm nay và dự kiến", () => {
  const days = monthDays("2026-12");
  expect(summary(days, "2026-12-05")).toMatchObject({
    amount: 1170000,
    toDate: 180000,
    total: 39,
  });
  expect(summary(days, "2026-11-30").toDate).toBe(0);
});
it("từ chối khi chưa xác thực, sai mật khẩu, hết phiên và sai origin", async () => {
  expect((await api("meals?month=2026-12")).status).toBe(401);
  expect((await api("auth/login", { password: "wrong" })).status).toBe(401);
  const app = new Hono().get("/", async (c) => {
    await setSignedCookie(c, "meal", "1", env.SESSION_SECRET);
    return c.text("");
  });
  const expired = (await app.request("/")).headers
    .get("set-cookie")!
    .split(";")[0];
  expect((await api("auth/session", undefined, "GET", expired)).status).toBe(
    401,
  );
  expect(
    (
      await worker.fetch(
        new Request(origin + "/api/auth/logout", { method: "POST" }),
        env,
      )
    ).status,
  ).toBe(403);
});
it("đăng nhập đúng", async () => {
  const r = await api("auth/login", { password });
  expect(r.status).toBe(200);
  expect(r.headers.get("set-cookie")).toMatch(/HttpOnly.*Secure.*Strict/i);
  cookie = r.headers.get("set-cookie")!.split(";")[0];
});
it("sửa độc lập, hàng loạt, khôi phục và giới hạn tháng", async () => {
  const key = "meals/2026-12-01";
  expect((await api("meals/2026-02-29")).status).toBe(400);
  for (const lunch of [true, false])
    for (const dinner of [true, false]) {
      expect(
        (await api(key, { lunch, dinner, note: "abc" }, "PUT")).status,
      ).toBe(200);
      expect(await (await api(key)).json()).toMatchObject({
        data: { lunch, dinner, note: "abc" },
      });
    }
  const dates = ["2026-12-01", "2026-12-02"];
  expect(
    (
      await api("meals/bulk-update", {
        dates,
        value: { lunch: false, dinner: true },
      })
    ).status,
  ).toBe(200);
  expect((await monthly(env.DB, "2026-12")).slice(0, 2)).toMatchObject([
    { dinner: true, note: "abc" },
    { dinner: true, lunch: false },
  ]);
  expect(
    (
      await api("meals/bulk-update", {
        dates: [...dates, "2027-01-01"],
        value: null,
      })
    ).status,
  ).toBe(400);
  await api("meals/bulk-update", { dates, value: null });
  expect(await monthly(env.DB, "2026-12")).toEqual(monthDays("2026-12"));
});
it("dữ liệu mẫu và báo cáo văn bản", async () => {
  await env.DB.exec(readFileSync("scripts/seed.sql", "utf8").trim());
  const days = await monthly(env.DB, "2026-12"),
    s = summary(days);
  expect(s.groups.map((g) => g.size)).toEqual([5, 20, 6, 0, 20]);
  expect(s.groups[0].dates).toBe("05, 06, 12, 13, 27");
  expect(s).toMatchObject({
    baseline: 1170000,
    saved: 270000,
    lunch: 5,
    dinner: 25,
    total: 30,
    amount: 900000,
  });
  expect(report(days)).toContain("900.000đ");
  expect(
    await (await api("reports/monthly?month=2026-12")).json(),
  ).toMatchObject({ data: s });
});
it.each(["2026-01", "2026-11"])(
  "không sinh ngày, tiền hoặc báo cáo trước mốc %s",
  async (m) => {
    expect(monthDays(m)).toEqual([]);
    const stats = summary(monthDays(m));
    expect(stats).toMatchObject({ total: 0, baseline: 0, amount: 0, saved: 0 });
    expect(stats.groups[2].size).toBe(0);
    expect(() => report([])).toThrow();
    for (const path of [
      "meals?month=" + m,
      "reports/monthly?month=" + m,
      "meals/" + m + "-01",
    ]) {
      const res = await api(path);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: { code: "UNTRACKED" } });
    }
  },
);
it("kiểm tra mốc ở API cho mọi thao tác ghi và lịch gửi", async () => {
  const d = "2026-11-30",
    v = { lunch: true, dinner: true };
  expect(schedule(d)).toBeNull();
  expect(schedule("2026-12-01")).toEqual({ lunch: false, dinner: true });
  expect(schedule("2027-01-01")).toEqual({ lunch: false, dinner: true });
  for (const weekend of ["2027-01-02", "2027-01-03"])
    expect(schedule(weekend)).toEqual({ lunch: true, dinner: true });
  for (const res of [
    await api("meals/" + d, v, "PUT"),
    await api("meals/" + d, undefined, "DELETE"),
    await api("meals/bulk-update", { dates: [d], value: v }),
    await api("meals/reset-month", { month: "2026-11" }),
    await api("telegram/send-report", { month: "2026-11" }),
  ]) {
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "UNTRACKED" } });
  }
  expect(
    await cron(
      { ...env, DB: null as unknown as D1Database },
      Date.parse("2026-11-30T14:00Z"),
    ),
  ).toBeUndefined();
});
it("migration và cleanup giữ nguyên tháng 12 kể cả ghi chú", async () => {
  await env.DB.prepare("UPDATE meal_overrides SET note=? WHERE meal_date=?")
    .bind("thử nghiệm", "2026-12-01")
    .run();
  const before = await monthly(env.DB, "2026-12");
  await env.DB.prepare(
    "INSERT INTO meal_overrides(meal_date,lunch,dinner) VALUES('2026-11-30',0,0)",
  ).run();
  for (const file of [
    "migrations/0002_settings.sql",
    "scripts/cleanup.sql",
    "scripts/cleanup.sql",
  ]) {
    const sql = readFileSync(file, "utf8")
      .replace(/^--.*$/gm, "")
      .replace(/\s+/g, " ")
      .trim()
      .replaceAll(";", ";\n")
      .trim();
    await env.DB.exec(sql);
    expect(await monthly(env.DB, "2026-12")).toEqual(before);
  }
  expect(
    await env.DB.prepare("SELECT count(*) AS n FROM meal_overrides").first("n"),
  ).toBe(6);
  expect(await (await api("settings")).json()).toEqual({ data: settings });
});
it("tổng năm bỏ qua tháng chưa theo dõi và tách dự kiến", async () => {
  const rows = yearRows("2026", await monthly(env.DB, "2026-12"), "2026-12-31");
  expect(
    rows
      .slice(0, 11)
      .every((r) => r.status === "untracked" && !("amount" in r)),
  ).toBe(true);
  expect(annual(rows)).toMatchObject({
    spent: 900000,
    average: 900000,
    months: 1,
    low: "12",
    high: "12",
  });
  expect(annual(yearRows("2026", [], "2026-12-05"))).toMatchObject({
    spent: 180000,
    remaining: 990000,
    average: 180000,
  });
  const future = yearRows("2027", [], "2026-12-31");
  expect(future[0]).toMatchObject({ status: "future", amount: 1230000 });
  expect(annual(future)).toMatchObject({ average: null, spent: 0, months: 0 });
  expect(report(monthDays("2999-01"))).toContain("Dự kiến");
});
it("cron đầu tháng, chống trùng, retry và timeout", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: false }, { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({ ok: true, result: { message_id: 1 } }),
    )
    .mockRejectedValue(Error());
  vi.stubGlobal("fetch", fetcher);
  await env.DB.prepare(
    "UPDATE app_settings SET value='0' WHERE key='monthly_report_send_excel'",
  ).run();
  const last = Date.parse("2027-01-01T01:00Z");
  await cron({ ...env, DB: null as unknown as D1Database }, last - 86400000);
  expect(fetcher).not.toHaveBeenCalled();
  expect(await cron(env, last)).toMatchObject([{ status: "sent" }]);
  expect(await cron(env, last)).toBeUndefined();
  expect(await cron(env, Date.parse("2028-03-01T01:00Z"))).toMatchObject([
    { status: "unknown" },
  ]);
  expect(fetcher).toHaveBeenCalledTimes(3);
  vi.unstubAllGlobals();
});
it("giới hạn đăng nhập", async () => {
  for (let i = 0; i < 6; i++) await api("auth/login", { password: "bad" });
  expect((await api("auth/login", { password })).status).toBe(429);
});
it("khôi phục tháng không ảnh hưởng tháng khác", async () => {
  const path = "meals/2027-01-04";
  const value = { lunch: false, dinner: true };
  expect((await api(path, value, "PUT")).status).toBe(200);
  expect((await api("meals/reset-month", { month: "2026-12" })).status).toBe(
    200,
  );
  expect(await monthly(env.DB, "2026-12")).toEqual(monthDays("2026-12"));
  expect(await (await api(path)).json()).toMatchObject({ data: value });
  await api(path, undefined, "DELETE");
  expect(await monthly(env.DB, "2027-01")).toEqual(monthDays("2027-01"));
});
it("giới hạn dung lượng và không cache dữ liệu cá nhân", async () => {
  expect(
    (await api("meals/2026-12-01", { note: "a".repeat(9000) }, "PUT")).status,
  ).toBe(413);
  const response = await api("reports/yearly?year=2026");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(((await response.json()) as { data: unknown[] }).data).toHaveLength(
    12,
  );
});

it("tìm đúng Start, không trả lại token, lưu mã hóa và dùng cấu hình mới", async () => {
  const token = "12345678:" + randomBytes(24).toString("hex");
  const time = Math.floor(Date.now() / 1000);
  const update = (id: number, text: string, date = time, type = "private") => ({
    message: { text, date, chat: { id, type, first_name: "Bạn" } },
  });
  const mock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ok: true, result: { username: "ExampleBot" } }),
    );
  vi.stubGlobal("fetch", mock);
  try {
    const link = (await (await api("telegram/bot", { token })).json()) as {
      data: { code: string };
    };
    const code = link.data.code;
    const updates = [
      update(120, "/start " + code),
      update(121, "/start"),
      update(122, "/start", time - 601),
      update(123, "/start", time, "group"),
      update(124, "tin riêng"),
    ];
    for (const pair of [
      { code, id: "120" },
      { code: undefined, id: "121" },
    ]) {
      mock.mockResolvedValueOnce(Response.json({ ok: true, result: updates }));
      const res = await api("telegram/discover", { token, code: pair.code });
      expect(await res.json()).toEqual({
        data: [{ name: "Bạn", id: pair.id }],
      });
    }
    mock.mockResolvedValueOnce(Response.json({ ok: false }, { status: 409 }));
    expect((await api("telegram/discover", { token })).status).toBe(502);
    mock.mockResolvedValueOnce(
      Response.json({ ok: true, result: { id: 120 } }),
    );
    expect(
      (await api("telegram/configure", { token, chatId: "120" })).status,
    ).toBe(200);
    const stored = await env.DB.prepare(
      "SELECT ciphertext FROM telegram_config",
    ).first<string>("ciphertext");
    expect(stored).toBeTruthy();
    expect(stored).not.toContain(token);
    const status = await (await api("telegram/status")).json();
    expect(JSON.stringify(status)).not.toContain(token);
    expect(status).toMatchObject({
      data: { source: "saved", configured: true, chatId: "120" },
    });
    mock.mockResolvedValueOnce(
      Response.json({ ok: true, result: { message_id: 99 } }),
    );
    expect(await cron(env, Date.parse("2027-02-01T01:00Z"))).toMatchObject([
      { status: "sent" },
    ]);
    expect(mock.mock.calls.at(-1)?.[0]).toContain(token);
    expect(mock.mock.calls.at(-1)?.[1].body.get("chat_id")).toBe("120");
  } finally {
    vi.unstubAllGlobals();
  }
});

const defaults = { enabled: true, image: true, excel: true, time: "08:00" };
it.each([
  ["2030-12-31T17:15Z", "00:15", true, false, ["png"]],
  ["2032-02-29T23:01Z", "06:01", false, true, ["xlsx"]],
  ["2032-03-31T17:00Z", "00:00", true, true, ["png", "xlsx"]],
  ["2033-02-01T16:59Z", "23:59", false, false, []],
  ["2033-04-01T00:00Z", "08:00", true, true, []],
] as const)("lịch Việt Nam %s", async (dt, time, image, excel, expected) => {
  const p = { enabled: image || excel, image, excel, time };
  await savePreferences(env.DB, p);
  expect(await preferences(env.DB)).toEqual(p);
  const mock = vi.fn(async () =>
    Response.json({ ok: true, result: { message_id: 1 } }),
  );
  vi.stubGlobal("fetch", mock);
  try {
    const ms = Date.parse(dt);
    // Mỗi phút gửi một định dạng, các phút sau không gửi thêm.
    const sent = [];
    for (let i = 0; i < 8; i++)
      sent.push(...((await cron(env, ms + i * 60000)) ?? []));
    expect(sent.map((r) => r.format)).toEqual(expected);
    await cron(env, ms);
    expect(mock).toHaveBeenCalledTimes(expected.length);
    if (dt.startsWith("2030"))
      expect(
        (mock.mock.calls as unknown as [string, RequestInit][])[0][1].body,
      ).toBeInstanceOf(FormData);
  } finally {
    vi.unstubAllGlobals();
    await savePreferences(env.DB, defaults);
  }
});
it("lịch gửi tiếp theo và không chấp nhận lịch rỗng", async () => {
  expect(nextDate("00:15", Date.parse("2026-12-31T17:05Z"))).toBe("2027-01-01");
  expect(nextDate("00:15", Date.parse("2026-12-31T17:15Z"))).toBe("2027-02-01");
  expect(
    (
      await api(
        "telegram/report-settings",
        { ...defaults, image: false, excel: false },
        "PUT",
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await api(
        "telegram/report-settings",
        { ...defaults, time: "25:00" },
        "PUT",
      )
    ).status,
  ).toBe(400);
});
it("không gửi lại PNG khi Excel timeout", async () => {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ok: true, result: { message_id: 12 } }),
    )
    .mockRejectedValueOnce(Error());
  vi.stubGlobal("fetch", mock);
  try {
    const ms = Date.parse("2034-01-01T01:00Z");
    expect(await cron(env, ms)).toMatchObject([{ status: "sent" }]);
    expect(await cron(env, ms + 60000)).toMatchObject([{ status: "unknown" }]);
    for (let i = 0; i < 6; i++)
      expect(await cron(env, ms + i * 60000)).toBeUndefined();
    expect(mock).toHaveBeenCalledTimes(2);
    expect(mock.mock.calls[0][1].body.get("photo").name).toBe(
      "MealTracker_2033-12.png",
    );
    expect(mock.mock.calls[1][1].body.get("document").name).toBe(
      "MealTracker_2033-12.xlsx",
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
it("webhook chặn sai khóa, chat khác, lệnh cũ và update trùng", async () => {
  const e = await loadConfig(env);
  const mock = vi.fn(async () =>
    Response.json({ ok: true, result: { message_id: 1 } }),
  );
  vi.stubGlobal("fetch", mock);
  const jobs: Promise<unknown>[] = [];
  function submit(id: number, chat = 120, key = secret(e)) {
    const request = new Request(origin + "/api/telegram/webhook", {
      method: "POST",
      headers: { "X-Telegram-Bot-Api-Secret-Token": key },
      body: JSON.stringify({
        update_id: id,
        message: {
          message_id: 3,
          chat: { id: chat },
          date: Math.floor(Date.now() / 1000),
          text: "/start",
        },
      }),
    });
    return receive(env, request, (p) => jobs.push(p));
  }
  try {
    expect(await submit(1, 120, "a".repeat(64))).toBe(403);
    await submit(2, 99);
    expect(jobs).toHaveLength(0);
    await submit(3);
    await submit(3);
    expect(jobs).toHaveLength(1);
    for (let i = 4; i < 18; i++) await submit(i);
    await Promise.all(jobs);
    expect(mock).toHaveBeenCalledTimes(12);
  } finally {
    vi.unstubAllGlobals();
  }
});
it.each([
  ["/start", "sendMessage"],
  ["/help", "sendMessage"],
  ["/thangnay", "sendPhoto"],
  ["/denhomnay", "sendPhoto"],
  ["excelhomnay", "sendDocument"],
  ["/thangtruoc", "sendPhoto"],
  ["/baocao 12/2026", "sendPhoto"],
  ["/excel", "sendDocument"],
  ["/excel 02/2028", "sendDocument"],
  ["/baocao 11/2026", "sendMessage"],
  ["year 2026", "editMessageText"],
  ["baocao 12/2026", "sendPhoto"],
])("lệnh %s", async (text, method) => {
  const mock = vi
    .fn()
    .mockImplementation(async () =>
      Response.json({ ok: true, result: { message_id: 1 } }),
    );
  vi.stubGlobal("fetch", mock);
  try {
    await command(
      await loadConfig(env),
      text,
      Date.parse("2027-01-01T01:00Z"),
      text.startsWith("/") ? undefined : { id: "cb", messageId: 123 },
    );
    const last = mock.mock.calls.at(-1)!;
    expect(last[0].endsWith("/" + method)).toBe(true);
    if (method === "sendPhoto" || method === "sendDocument")
      expect(
        mock.mock.calls.filter((c) => c[0].endsWith("sendMessage")),
      ).toHaveLength(0);
    if (text === "/denhomnay")
      expect(last[1].body.get("photo").name).toBe("MealTracker_2027-01_den_2027-01-01.png");
    if (text === "excelhomnay")
      expect(last[1].body.get("document").name).toBe("MealTracker_2027-01_den_2027-01-01.xlsx");
    if (text === "/thangtruoc")
      expect(last[1].body.get("photo").name).toBe("MealTracker_2026-12.png");
  } finally {
    vi.unstubAllGlobals();
  }
});
it("không thay webhook khác và chỉ đăng ký HTTPS", async () => {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ok: true, result: { url: "https://other.invalid" } }),
    )
    .mockResolvedValueOnce(Response.json({ ok: true, result: { url: "" } }))
    .mockResolvedValueOnce(Response.json({ ok: true, result: true }));
  vi.stubGlobal("fetch", mock);
  try {
    const e = await loadConfig(env);
    await expect(hooks(e, origin, "setup-webhook")).rejects.toThrow();
    expect(await hooks(e, origin, "setup-webhook")).toMatchObject({
      active: true,
    });
    expect(JSON.parse(mock.mock.calls[2][1].body)).toMatchObject({
      secret_token: secret(e),
      url: origin + "/api/telegram/webhook",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
it("tính biểu đồ theo tuần và tỷ lệ luôn đủ 100%", () => {
  const { sizes, percents, weeks } = chart(monthDays("2026-12"));
  expect(sizes).toEqual([0, 0, 23, 8]);
  expect(percents).toEqual([0, 0, 74, 26]);
  expect(weeks).toEqual([
    { lunch: 2, dinner: 6 },
    { lunch: 2, dinner: 7 },
    { lunch: 2, dinner: 7 },
    { lunch: 2, dinner: 7 },
    { lunch: 0, dinner: 4 },
  ]);
  for (let kept = 0; kept <= 31; kept++) {
    const days = monthDays("2027-01").map((d, i) => ({
      ...d,
      lunch: i < kept,
      dinner: i % 3 === 0,
    }));
    expect(chart(days).percents.reduce((a, n) => a + n)).toBe(100);
  }
});
it.each([
  ["2027-02", 1239],
  ["2026-12", 1303],
  ["2027-05", 1367],
])("ảnh báo cáo %s cao theo số tuần", async (month, height) => {
  const blob = await imageReport(monthDays(month));
  const view = new DataView(await blob.arrayBuffer());
  expect([view.getUint32(16), view.getUint32(20)]).toEqual([960, height]);
});
it("chỉ gửi lại báo cáo tự động bị ngắt trước khi gọi Telegram", async () => {
  const mock = vi.fn(async () =>
    Response.json({ ok: true, result: { message_id: 1 } }),
  );
  vi.stubGlobal("fetch", mock);
  const row = (format: string, attempts: number, age: string) =>
    env.DB.prepare(
      "INSERT INTO notification_logs(report_month,notification_type,report_format,status,attempt_count,updated_at) VALUES('2035-12','automatic',?,'pending',?,datetime('now',?))",
    )
      .bind(format, attempts, age)
      .run();
  try {
    const ms = Date.parse("2036-01-01T01:00Z");
    await row("png", 0, "-2 minutes");
    await row("xlsx", 1, "-2 minutes");
    expect(await cron(env, ms + 2 * 60000)).toMatchObject([
      { format: "png", status: "sent" },
    ]);
    expect(await cron(env, ms + 3 * 60000)).toBeUndefined();
    expect(await cron(env, ms + 4 * 60000)).toBeUndefined();
    expect(mock).toHaveBeenCalledTimes(1);
    // Đang xử lý ở lượt khác thì không giành.
    await env.DB.prepare(
      "UPDATE notification_logs SET status='pending',attempt_count=0,updated_at=CURRENT_TIMESTAMP WHERE report_month='2035-12' AND report_format='png'",
    ).run();
    expect(await cron(env, ms + 4 * 60000)).toMatchObject([
      { status: "duplicate" },
    ]);
    // Bật lịch sau giờ hẹn thì chờ tháng sau.
    expect(await cron(env, Date.parse("2037-01-01T01:03Z"))).toBeUndefined();
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("phút cuối ngày gửi cả hai định dạng", async () => {
  await savePreferences(env.DB, { ...defaults, time: "23:59" });
  const mock = vi.fn(async () =>
    Response.json({ ok: true, result: { message_id: 1 } }),
  );
  vi.stubGlobal("fetch", mock);
  try {
    expect(await cron(env, Date.parse("2038-01-01T16:59Z"))).toMatchObject([
      { format: "png", status: "sent" },
      { format: "xlsx", status: "sent" },
    ]);
  } finally {
    vi.unstubAllGlobals();
    await savePreferences(env.DB, defaults);
  }
});
