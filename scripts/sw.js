/* global files, nameCache */
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(nameCache)
      .then((cache) =>
        cache.addAll(
          files
            .filter(
              (f) =>
                !f.includes("universal-single-thread") &&
                !f.includes("excel") &&
                !f.includes("poster"),
            )
            .map((f) => new Request(f, { cache: "reload" })),
        ),
      )
      // Không chờ đóng hết tab, nếu không trình duyệt giữ bản cũ mãi.
      .then(() => self.skipWaiting()),
  ),
);
async function activate() {
  const old = (await caches.keys()).filter(
    (k) => k.startsWith("meal-") && k !== nameCache,
  );
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
  // Lên bản mới: tải lại các tab đang mở vì tệp của bản cũ không còn nữa.
  if (old.length)
    for (const client of await self.clients.matchAll({ type: "window" }))
      client.navigate(client.url).catch(() => {});
}
self.addEventListener("activate", (e) => e.waitUntil(activate()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method === "GET" &&
    url.origin === location.origin &&
    files.includes(url.pathname) &&
    !url.search
  )
    e.respondWith(
      caches
        .open(nameCache)
        .then(
          async (cache) => (await cache.match(e.request)) || fetch(e.request),
        ),
    );
});
