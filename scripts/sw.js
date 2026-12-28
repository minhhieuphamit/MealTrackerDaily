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
      ),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("meal-") && k !== nameCache)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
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
