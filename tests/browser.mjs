import { chromium } from "playwright";
import {
  Miniflare,
  Response as WorkerResponse,
  convertV4MiniflareOptions,
} from "miniflare";
import { build } from "esbuild";
import { randomBytes, pbkdf2Sync } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
const password = randomBytes(16).toString("hex");
const salt = randomBytes(16).toString("hex");
const deliveries = [];
let webhook = "";
const mf = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    // Chỉ mô phỏng Telegram trong Worker kiểm thử.
    outboundService: async (request) => {
      const url = new URL(request.url);
      if (url.hostname !== "api.telegram.org") throw Error("Unexpected host");
      const method = url.pathname.split("/").pop();
      if (["sendPhoto", "sendDocument"].includes(method)) {
        const form = await request.formData();
        const file = form.get(method === "sendPhoto" ? "photo" : "document");
        const bytes = Buffer.from(await file.arrayBuffer());
        deliveries.push(file.name);
        if (method === "sendPhoto") {
          assert.equal(bytes.readUInt32BE(16), 960);
          assert.equal(bytes.readUInt32BE(20), 1303);
          const { default: sharp } = await import("sharp");
          await sharp(bytes).raw().toBuffer();
          if (process.env.CAPTURE)
            writeFileSync(".wrangler/server-report.png", bytes);
        } else {
          const zip = unzipSync(bytes);
          assert.match(
            strFromU8(zip["xl/worksheets/sheet2.xml"]),
            /SUM\(H2:H32\)/,
          );
          assert.match(strFromU8(zip["xl/worksheets/sheet1.xml"]), /900000/);
        }
        return WorkerResponse.json({ ok: true, result: { message_id: 7 } });
      }
      if (method === "getWebhookInfo")
        return WorkerResponse.json({
          ok: true,
          result: { url: webhook, pending_update_count: 0 },
        });
      const result = url.pathname.endsWith("/getMe")
        ? { username: "MealTrackerTestBot" }
        : url.pathname.endsWith("/getUpdates")
          ? [
              {
                message: {
                  date: Math.floor(Date.now() / 1000),
                  text: "/start",
                  chat: { id: 12345, type: "private", username: "test" },
                },
              },
            ]
          : { id: 12345 };
      return new WorkerResponse(JSON.stringify({ ok: true, result }), {
        headers: { "Content-Type": "application/json" },
      });
    },
    compatibilityFlags: ["nodejs_compat"],
    compatibilityDate: "2026-06-01",
    script: (
      await build({
        entryPoints: ["src/server/index.ts"],
        bundle: true,
        external: ["node:*"],
        write: false,
        format: "esm",
      })
    ).outputFiles[0].text,
    d1Databases: ["DB"],
    bindings: {
      SESSION_SECRET: randomBytes(32).toString("hex"),
      APP_PASSWORD_HASH:
        "100000:" +
        salt +
        ":" +
        pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("base64"),
    },
    assets: { directory: "dist", routerConfig: { has_user_worker: true } },
  }),
);
let browser;
try {
  const db = await mf.getD1Database("DB");
  for (const file of [
    "migrations/0001_init.sql",
    "migrations/0002_settings.sql",
    "migrations/0003_telegram.sql",
    "migrations/0004_reports.sql",
    "scripts/seed.sql",
  ])
    await db.exec(
      readFileSync(file, "utf8")
        .replace(/\s+/g, " ")
        .replaceAll(";", ";\n")
        .trim(),
    );
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  const p = await browser.newPage({
    colorScheme: "light",
    viewport: { width: 1366, height: 950 },
  });
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => console.error(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await p.clock.setFixedTime(new Date("2026-12-28T08:00Z"));
  await p.goto((await mf.ready).href + "?month=2026-12");
  await p.waitForSelector("#password");
  await p.getByTitle("Đổi giao diện").click();
  assert(
    await p.evaluate(() => document.documentElement.classList.contains("dark")),
  );
  await p.getByTitle("Đổi giao diện").click();
  await p.waitForFunction(
    () => document.querySelector(".brand img")?.naturalWidth === 192,
  );
  await p.fill("#password", password);
  await click("Đăng nhập");
  await p.waitForSelector(".cell");

  await p.getByText("900.000đ", { exact: true }).first().waitFor();
  for (const width of [1366, 360, 390, 768, 1024, 1440, 1920]) {
    await p.setViewportSize({ width, height: 950 });
    for (const theme of ["light", "dark"]) {
      await p.emulateMedia({ colorScheme: theme });
      await p.evaluate(
        (dark) => document.documentElement.classList.toggle("dark", dark),
        theme === "dark",
      );
      await fits();
      await p.locator(".month-trigger").click();
      await p.locator(".choices button").last().waitFor();
      assert.equal(await p.locator(".choices button:disabled").count(), 11);
      const box = await p.locator("#period").boundingBox();
      assert(
        box.x >= 0 && box.x + box.width <= width && box.y + box.height <= 950,
      );
      if (process.env.CAPTURE && width === 390)
        await p.screenshot({ path: ".wrangler/picker-" + theme + ".png" });
      await p.keyboard.press("Escape");
      await p.locator("#period").waitFor({ state: "hidden" });
      await p.mouse.move(0, 0);
      assert(
        await p
          .locator(".cost,.cards strong")
          .evaluateAll((els) =>
            els.every((el) => el.scrollWidth <= el.clientWidth + 1),
          ),
      );
      const ratios = await p.locator("button.cell").evaluateAll((cells) => {
        function luminance(color) {
          const [r, g, b] = color
            .match(/\d+/g)
            .map((n) => Number(n) / 255)
            .map((c) =>
              c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
            );
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }
        return cells.flatMap((cell) => {
          const bg = luminance(getComputedStyle(cell).backgroundColor);
          return Array.from(
            cell.querySelectorAll("b,small,.cost,svg"),
            (el) => {
              const fg = luminance(getComputedStyle(el).color);
              return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
            },
          );
        });
      });
      console.log(width, theme, Math.min(...ratios));
      assert(Math.min(...ratios) >= 4.5);
      if (process.env.CAPTURE && [1366, 360].includes(width)) {
        await p.evaluate(() => document.activeElement.blur());
        await p.screenshot({
          path: ".wrangler/dashboard-" + width + "-" + theme + ".png",
          fullPage: width > 400,
        });
      }
    }
  }
  await p.emulateMedia({ colorScheme: "light" });
  await p.evaluate(() => document.documentElement.classList.remove("dark"));
  await p.setViewportSize({ width: 1366, height: 950 });
  await fits();
  assert(await p.getByLabel("Tháng trước").isDisabled());
  await p.locator(".month-trigger").click();
  await p.locator(".choose-year").click();
  assert(
    await p.locator(".choices button").filter({ hasText: "2025" }).isDisabled(),
  );
  await click("2027");
  await p.locator(".choices button").first().focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Enter");
  await p.getByText("Tháng 2, 2027").waitFor();
  await p.waitForSelector(".cell.forecast, .cell .forecast");
  await fits();
  await click("Tháng hiện tại");
  await p.getByText("900.000đ", { exact: true }).first().waitFor();
  assert.equal(await p.getByText("Tiết kiệm").count(), 0);
  await click("Đặt lại tháng");
  await click("Hủy");
  await p.locator("button.cell").first().click();
  await click("Chỉ ăn tối");
  await click("Lưu thay đổi");
  await p.getByText("930.000đ", { exact: true }).first().waitFor();
  await p.reload();
  await p.locator(".cell").first().waitFor();

  await p.getByText("930.000đ", { exact: true }).first().waitFor();
  await p.setViewportSize({ width: 360, height: 800 });
  await fits();
  await p.locator("button.cell").first().click();
  await p.locator("dialog").waitFor();
  await fits();
  await click("Đóng");
  await click("Chọn nhiều");
  await p.locator("button.cell").first().click();
  await click("Không ăn");
  await p.getByText("900.000đ", { exact: true }).first().waitFor();
  await click("Báo cáo tháng");
  await p.getByText("Sao chép", { exact: true }).waitFor();
  await fits();
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await click("Sao chép");
  await p.getByText("Đã sao chép báo cáo").waitFor();
  assert.match(
    await p.evaluate(() => navigator.clipboard.readText()),
    /900\.000đ/,
  );
  await p.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    document.addEventListener("click", () => { window.exportStart = performance.now(); }, true);
    HTMLAnchorElement.prototype.click = function () {
      window.exportElapsed = performance.now() - window.exportStart;
      return click.call(this);
    };
  });
  let posters = 0;
  const images = [];
  for (const name of ["Excel", "Ảnh PNG", "Ảnh PNG", "Ảnh PNG"]) {
    const event = p.waitForEvent("download");
    await click(name);
    const download = await event;
    const bytes = readFileSync(await download.path());
    if (name === "Excel") {
      const zip = unzipSync(bytes);
      assert.match(strFromU8(zip["xl/workbook.xml"]), /Tổng hợp.*Chi tiết/s);
      const xml = strFromU8(zip["xl/worksheets/sheet2.xml"]);
      assert.match(xml, /SUM\(H2:H32\)/);
      assert.match(xml, /900000/);
    } else {
      assert.equal(bytes.readUInt32BE(16), 1920);
      assert.equal(bytes.readUInt32BE(20), 2606);
      images.push(bytes);
      if (process.env.CAPTURE && images.length <= 2)
        writeFileSync(
          ".wrangler/poster-" + (posters++ ? "dark" : "light") + ".png",
          bytes,
        );
      await p.locator("input[type=checkbox]").click();
    }
    console.log(download.suggestedFilename(), bytes.length, await p.evaluate(() => window.exportElapsed), "ms");
  }
  assert.notDeepEqual(images[0], images[1]);
  assert.deepEqual(images[0], images[2]);
  await click("Đến hôm nay");
  await p.getByText(/Chi tiết 28 ngày/).waitFor();
  await click("Sao chép");
  await p.waitForFunction(async () => (await navigator.clipboard.readText()).includes("Đến 28/12/2026"));
  const partial = p.waitForEvent("download");
  await click("Excel");
  const file = await partial;
  assert.match(file.suggestedFilename(), /den_2026-12-28/);
  const sheet = strFromU8(unzipSync(readFileSync(await file.path()))["xl/worksheets/sheet2.xml"]);
  assert.match(sheet, /SUM\(H2:H29\)/);
  assert.doesNotMatch(sheet, /29\/12\/2026/);
  await click("Cả tháng");
  await p.getByText(/Chi tiết 31 ngày/).waitFor();
  await click("Thống kê năm");
  await p.waitForSelector(".bars");
  assert.equal(await p.locator(".bars [aria-disabled=true]").count(), 11);
  await fits();
  await p.goto((await mf.ready).href + "?month=2026-11");
  await p.getByText(/Hệ thống bắt đầu quản lý/).waitFor();
  await click("Mở tháng 12/2026");
  await p.waitForSelector(".cell");
  await click("Cài đặt");
  await p.getByText(/Chưa cấu hình/).waitFor();
  await p.getByTitle("Đổi giao diện").click();
  assert(
    await p.evaluate(() => document.documentElement.classList.contains("dark")),
  );
  await p.waitForFunction(
    async () => !!(await navigator.serviceWorker.getRegistration())?.active,
  );
  assert(
    await p.evaluate(async () =>
      !(await caches.keys()).length
        ? false
        : (
            await Promise.all(
              (await caches.keys()).map(async (key) =>
                (await (await caches.open(key)).keys()).every(
                  (req) => !req.url.includes("/api/"),
                ),
              ),
            )
          ).every(Boolean),
    ),
  );
  await p.context().setOffline(true);
  await p.getByText(/Mất mạng/).waitFor();
  await p.context().setOffline(false);
  await p.getByText(/Chưa cấu hình/).waitFor();
  await p
    .getByLabel("Bot Token")
    .fill("123456:" + randomBytes(20).toString("hex"));
  await click("Kết nối bot");
  await p.getByText(/Mở @MealTrackerTestBot/).waitFor();
  await p.locator(".bot-form a").evaluate((el) => {
    el.addEventListener("click", (e) => e.preventDefault(), { once: true });
    el.click();
  });
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await p.getByText(/Chưa tìm thấy/).waitFor();
  await click("Tìm Chat ID từ /start");
  await click("@test · 12345");
  p.once("dialog", (d) => d.accept());
  await click("Lưu cấu hình");
  await p.getByText(/Đã cấu hình · Ứng dụng/).waitFor();
  await fits();
  await click("Kiểm tra kết nối");
  await p.getByText("Kết nối thành công").waitFor();
  const time = p.locator(".time-trigger");
  for (const [width, theme] of [
    [360, "dark"],
    [1366, "light"],
  ]) {
    await p.setViewportSize({ width, height: 740 });
    await p.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await time.click();
    const box = await p.locator("#time").boundingBox();
    assert(
      box.x >= 0 &&
        box.x + box.width <= width &&
        box.y >= 0 &&
        box.y + box.height <= 740,
    );
    if (process.env.CAPTURE)
      await p.screenshot({ path: ".wrangler/time-" + theme + ".png" });
    await p.keyboard.press("Escape");
    await p.locator("#time").waitFor({ state: "hidden" });
  }
  await time.click();
  await p.getByLabel("Phút", { exact: true }).fill("75");
  await p.getByLabel("Giờ", { exact: true }).fill("7");
  assert.equal(await time.innerText(), "07:00");
  await p.getByLabel("Phút", { exact: true }).fill("07");
  assert.equal(await time.innerText(), "07:07");
  await p.getByRole("button", { name: "0 giờ", exact: true }).click();
  await p.getByRole("button", { name: "15 phút", exact: true }).click();
  await click("Xong");
  await p.locator("#time").waitFor({ state: "hidden" });
  await click("Lưu lịch gửi");
  await p.getByText("Đã lưu lịch gửi.").waitFor();
  await p.getByRole("switch", { name: "Báo cáo Excel" }).click();
  await p.getByRole("switch", { name: "Báo cáo ảnh PNG" }).click();
  assert(await p.getByRole("button", { name: "Lưu lịch gửi" }).isDisabled());
  await p.getByRole("switch", { name: "Báo cáo Excel" }).click();
  await p.getByRole("switch", { name: "Báo cáo ảnh PNG" }).click();
  p.once("dialog", (d) => d.accept());
  await click("Gửi thử báo cáo");
  await p.getByText(/PNG · Đã gửi.*XLSX · Đã gửi/).waitFor();
  assert.deepEqual(deliveries, [
    "MealTracker_2026-12.png",
    "MealTracker_2026-12.xlsx",
  ]);
  p.once("dialog", (d) => d.accept());
  await click("Gửi ảnh tháng 12/2026");
  await p.getByText("Đã gửi báo cáo").waitFor();
  assert.equal(deliveries.length, 3);
  assert.equal(deliveries[2], "MealTracker_2026-12.png");
  await p.getByText("Thủ công", { exact: false }).first().waitFor();
  assert.equal(await time.innerText(), "00:15");
  for (const width of [360, 390, 768, 1024, 1366, 1440, 1920]) {
    await p.setViewportSize({ width, height: 950 });
    await fits();
  }
  await p.setViewportSize({ width: 1366, height: 980 });
  await p.evaluate(() => window.scrollTo(0, 0));
  if (process.env.CAPTURE)
    await p.screenshot({ path: ".wrangler/telegram.png", fullPage: true });
  await p.getByTitle("Đăng xuất").click();
  await p.waitForSelector("#password");
  console.log("Browser OK");
} finally {
  await browser?.close();
  await mf.dispose();
}
