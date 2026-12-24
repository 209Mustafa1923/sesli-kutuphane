/* Eski adres kapatıldı: bu çalışan kendini kaldırır ve eski önbelleği (sk-v*) siler. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("sk-v")).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)))
  );
});
