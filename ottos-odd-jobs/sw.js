/* Network first, so updates always show; the saved copy is only for playing offline. */
const C = "ooj-v1.0.5";
const FILES = ["./", "styles.css", "theme.js", "app.js", "game.js", "content.js", "scene.js", "icon.svg", "manifest.webmanifest", "fonts/bungee.woff2", "fonts/atkinson.woff2", "fonts/atkinson-bold.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("ooj-") && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, copy))); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
