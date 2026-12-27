import type { Snapshot } from "./types";

/** Mêmes noms que dans public/sw.js. */
const PAGES = "presence-pages";
const STATIC = "presence-static";
const PHOTOS = "presence-photos";

export const photoUrl = (id: string, version: number) => `/photo/${id}?v=${version}`;
const possible = () => process.env.NODE_ENV === "production" && "caches" in window && "serviceWorker" in navigator;

/** Garde la page et ses fichiers, pour ouvrir l'application sans Internet. */
export async function prepareOffline() {
  if (!possible()) return;
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const res = await fetch("/");
  if (!res.ok || res.redirected) return;
  const html = await res.text();
  const wanted = new Set<string>();
  for (const [m] of html.matchAll(/static\/[\w./~@-]+?\.(?:js|css|woff2)/g)) wanted.add(`/_next/${m}`);
  for (const e of performance.getEntriesByType("resource")) {
    const u = new URL(e.name);
    if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) wanted.add(u.pathname);
  }
  const files = await caches.open(STATIC);
  const known = new Set((await files.keys()).map((r) => new URL(r.url).pathname));
  await files.addAll([...wanted].filter((u) => !known.has(u)));
  // La page en dernier : elle n'est gardée que si tous ses fichiers le sont.
  await (await caches.open(PAGES)).put("/", new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  for (const u of known) if (!wanted.has(u) && !u.endsWith(".woff2")) await files.delete(u);
}

/** Garde les photos des étudiants et retire celles qui ont changé. */
export async function keepPhotos(snap: Snapshot) {
  if (!possible()) return;
  const wanted = new Set(Object.values(snap.students).flat().filter((s) => s.photo).map((s) => photoUrl(s.id, s.photo)));
  const cache = await caches.open(PHOTOS);
  for (const r of await cache.keys()) {
    const u = new URL(r.url);
    if (!wanted.delete(u.pathname + u.search)) await cache.delete(r);
  }
  const todo = [...wanted];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let u = todo.pop(); u; u = todo.pop()) await cache.add(u).catch(() => {});
    }),
  );
}

export async function forgetOffline() {
  if ("caches" in window) await Promise.all([caches.delete(PAGES), caches.delete(PHOTOS)]);
}
