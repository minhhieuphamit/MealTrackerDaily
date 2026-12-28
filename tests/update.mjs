// Người đang mở bản cũ phải tự lên bản mới mà không cần đóng tab.
// Mặc định giả lập bản cũ từ dist. Truyền thư mục dist cũ để thử bản thật.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
import assert from "node:assert/strict";
const oldDist = process.argv[2];
let current = "old";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  const path = pathname === "/" ? "/index.html" : pathname;
  const file = join((current === "old" && oldDist) || "dist", path);
  if (path.startsWith("/api/") || !existsSync(file))
    return res.writeHead(path.startsWith("/api/") ? 401 : 404).end("{}");
  let body = readFileSync(file);
  if (path === "/index.html")
    body = String(body).replace("<html", `<html data-build="${current}"`);
  if (path === "/sw.js" && current === "old" && !oldDist)
    body = String(body).replace(/nameCache="[^"]+"/, 'nameCache="meal-old"');
  res
    .writeHead(200, {
      "Content-Type": types[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-cache",
    })
    .end(body);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const context = await browser.newContext();
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const build = (p) => p.evaluate(() => document.documentElement.dataset.build);
  const first = await context.newPage();
  let loads = 0;
  first.on("load", () => loads++);
  await first.goto(url);
  await first.waitForFunction(
    async () => !!(await navigator.serviceWorker.getRegistration())?.active,
  );
  await first.waitForTimeout(500);
  assert.equal(loads, 1, "Lần cài đầu không được tải lại trang");
  await first.reload();
  const second = await context.newPage();
  await second.goto(url);
  assert.deepEqual([await build(first), await build(second)], ["old", "old"]);
  current = "new";
  await first.reload();
  for (const p of [first, second])
    await p.waitForFunction(
      () => document.documentElement.dataset.build === "new",
      undefined,
      { timeout: 10000 },
    );
  const settled = loads;
  await first.waitForTimeout(1500);
  assert.equal(loads, settled, "Không được tải lại liên tục");
  assert.equal(
    await first.evaluate(async () => (await caches.keys()).length),
    1,
  );
  console.log("Update OK");
} finally {
  await browser.close();
  server.close();
}
