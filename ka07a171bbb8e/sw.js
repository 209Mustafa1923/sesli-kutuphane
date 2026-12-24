/* Ağ-öncelikli: internet varsa hep en güncel dosya, yoksa önbellek.
   Ses dosyaları (ses/) SW'den geçmez — tarayıcı kendi aralıklı (range) isteğiyle çeker. */
const SURUM = "gk-v10";
const KABUK = ["./", "index.html", "style.css", "app.js", "katalog.json", "manifest.webmanifest",
  "ikon/ikon.svg", "ikon/ikon-192.png", "fontlar/plex-latin-normal.woff2", "fontlar/plex-latin-ext-normal.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SURUM).then((c) => c.addAll(KABUK)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SURUM).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/ses/")) return;
  e.respondWith(
    fetch(e.request, { cache: "no-store" }).then((r) => {
      if (r.ok) { const k = r.clone(); caches.open(SURUM).then((c) => c.put(e.request.url.split("?")[0], k)); }
      return r;
    }).catch(() => caches.match(e.request.url.split("?")[0]).then((r) => r || caches.match("index.html")))
  );
});
