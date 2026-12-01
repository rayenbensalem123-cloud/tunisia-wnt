const VERSION = 6
const CACHE = `tunisia-wnt-v${VERSION}`

self.addEventListener("install", () => {
  self.skipWaiting()
})

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

// - Navigations: network-first (fresh build always wins), cache only as offline fallback.
// - Hashed /_next/ assets: cache-first (immutable).
// - /api/*: NEVER cached. These responses change constantly (auth, injuries, squads,
//   match previews) and a cache-first entry under a stable URL keeps serving stale,
//   often empty, JSON forever — even after the server is fixed.
// - Everything else: network-first with cache fallback.
self.addEventListener("fetch", (e) => {
  const req = e.request
  const url = new URL(req.url)

  if (req.method !== "GET" || url.origin !== location.origin) return
  if (url.pathname.startsWith("/api/")) return

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put("/", copy))
          }
          return res
        })
        .catch(() => caches.match("/"))
    )
    return
  }

  if (url.pathname.startsWith("/_next/")) {
    e.respondWith(
      caches.match(req).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        })
      )
    )
    return
  }

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(req, copy))
        }
        return res
      })
      .catch(() => caches.match(req))
  )
})
