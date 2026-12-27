/* Ouvre l'application sans Internet. Les fichiers sont gardés par src/lib/attendance/offline.ts. */
const PAGES = "presence-pages", STATIC = "presence-static", PHOTOS = "presence-photos";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  const cacheName = url.pathname.startsWith("/_next/static/") ? STATIC : url.pathname.startsWith("/photo/") ? PHOTOS : null;
  if (cacheName) e.respondWith(caches.match(e.request, { cacheName }).then((r) => r || fetch(e.request)));
  else if (e.request.mode === "navigate") e.respondWith(navigate(e.request, url.pathname === "/"));
});

async function navigate(request, home) {
  const saved = await caches.match("/", { cacheName: PAGES });
  try {
    // Internet trop lent : la page gardée s'ouvre après 4 secondes.
    const wait = home && saved ? AbortSignal.timeout(4000) : undefined;
    const res = await Promise.race([fetch(request), new Promise((_, no) => wait && wait.addEventListener("abort", () => no(wait.reason)))]);
    return home && saved && res.status >= 502 ? saved : res;
  } catch {
    if (home && saved) return saved;
    return new Response(
      `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Pas d’Internet</title>
<body style="margin:0;min-height:100dvh;display:grid;place-items:center;background:#f3f4f4;color:#111614;font:16px/1.5 system-ui,sans-serif;text-align:center"><main style="padding:24px">
<h1 style="font-size:24px;margin:0 0 8px">Pas d’Internet</h1><p style="margin:0 0 20px;color:#5b6470">Cette page a besoin d’Internet.</p>
<a href="${saved ? "/" : request.url.replace(/["<>&]/g, "")}" style="display:inline-block;padding:14px 22px;border-radius:15px;background:#0b8457;color:#fff;font-weight:600;text-decoration:none">${saved ? "Retour à l’accueil" : "Réessayer"}</a></main>`,
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}
