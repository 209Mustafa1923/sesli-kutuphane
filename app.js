/* Sesli Kütüphane — katalog.json'dan seri/bölüm okur, kaldığı yerden çalar.
   Güncelleme: katalog her açılışta, uygulamaya her dönüşte ve 10 dakikada bir ağdan yeniden okunur. */
(() => {
  "use strict";
  const ANAHTAR = "sesli-kutuphane-v1";
  const HIZLAR = [0.8, 1, 1.15, 1.25, 1.5, 1.75, 2];
  const $ = (s) => document.querySelector(s);
  const ses = $("#ses");
  const ana = $("#ana");

  let katalog = null;
  let durum = yukle();
  let calan = null;          // {seri, bolum}
  let surukleniyor = false;
  let bekleyenYenileme = false;

  function yukle() {
    try { return Object.assign({ konum: {}, bitti: {}, son: null, hiz: 1, gorulen: null }, JSON.parse(localStorage.getItem(ANAHTAR) || "{}")); }
    catch { return { konum: {}, bitti: {}, son: null, hiz: 1, gorulen: null }; }
  }
  function kaydet() { localStorage.setItem(ANAHTAR, JSON.stringify(durum)); }
  const anahtar = (s, b) => s.id + "/" + b.id;

  const sureYaz = (sn) => {
    sn = Math.max(0, Math.floor(sn || 0));
    const s = Math.floor(sn / 3600), d = Math.floor((sn % 3600) / 60), n = sn % 60;
    return s ? `${s}:${String(d).padStart(2, "0")}:${String(n).padStart(2, "0")}` : `${d}:${String(n).padStart(2, "0")}`;
  };
  const dakika = (sn) => `${Math.round(sn / 60)} dk`;
  const kacis = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Katalog ---------- */
  async function katalogGetir() {
    try {
      const r = await fetch("katalog.json?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const yeni = await r.json();
      localStorage.setItem(ANAHTAR + "-katalog", JSON.stringify(yeni));
      return yeni;
    } catch {
      const yedek = localStorage.getItem(ANAHTAR + "-katalog");
      return yedek ? JSON.parse(yedek) : null;
    }
  }

  function tumIdler(k) {
    const l = [];
    for (const s of k.seriler) for (const b of s.bolumler) l.push(anahtar(s, b));
    return l;
  }

  async function katalogYenile(ilk) {
    const yeni = await katalogGetir();
    if (!yeni) { if (ilk) ana.innerHTML = `<p class="bos">Katalog yüklenemedi. İnternet bağlantını kontrol et.</p>`; return; }
    const eskiSurum = katalog && katalog.surum;
    katalog = yeni;
    if (durum.gorulen === null) { durum.gorulen = tumIdler(katalog); kaydet(); }
    if (!ilk && eskiSurum === yeni.surum) return;
    if (!ilk) {
      const gorulen = new Set(durum.gorulen);
      const yeniler = tumIdler(katalog).filter((i) => !gorulen.has(i));
      if (yeniler.length) bildir(`${yeniler.length} yeni bölüm eklendi.`);
    }
    ciz();
  }

  function seriBul(id) { return katalog && katalog.seriler.find((s) => s.id === id); }
  function yeniMi(s, b) { return durum.gorulen && !durum.gorulen.includes(anahtar(s, b)); }
  function bolumOrani(s, b) {
    const k = anahtar(s, b);
    if (durum.bitti[k]) return 1;
    return Math.min(1, (durum.konum[k] || 0) / (b.sure || 1));
  }

  /* ---------- Görünümler ---------- */
  function ciz() {
    if (!katalog) return;
    const m = location.hash.match(/^#\/seri\/(.+)$/);
    const seri = m && seriBul(decodeURIComponent(m[1]));
    if (seri) seriCiz(seri); else anaCiz();
    window.scrollTo(0, 0);
  }

  function anaCiz() {
    $("#geri").hidden = true;
    $("#ustAlt").textContent = "Diyaloglar ve seslendirmeler";
    if (!katalog.seriler.length) { ana.innerHTML = `<p class="bos">Henüz seri yok.</p>`; return; }
    ana.innerHTML = `<div class="bolum-etiket">Seriler</div>` + katalog.seriler.map((s) => {
      const toplam = s.bolumler.reduce((a, b) => a + (b.sure || 0), 0);
      const biten = s.bolumler.filter((b) => durum.bitti[anahtar(s, b)]).length;
      const oran = s.bolumler.length ? s.bolumler.reduce((a, b) => a + bolumOrani(s, b), 0) / s.bolumler.length : 0;
      const yeniSay = s.bolumler.filter((b) => yeniMi(s, b)).length;
      return `<button class="seri-kart" data-seri="${kacis(s.id)}">
        <div class="seri-ust"><span class="rozet">${kacis(s.tur || "Seri")}</span>${yeniSay ? `<span class="rozet yeni">${yeniSay} yeni</span>` : ""}</div>
        <h2>${kacis(s.baslik)}</h2>
        <p>${kacis(s.aciklama)}</p>
        <div class="seri-alt"><span>${s.bolumler.length} bölüm · ${dakika(toplam)}</span><span>${biten}/${s.bolumler.length} tamamlandı</span></div>
        <div class="ilerleme"><i style="width:${(oran * 100).toFixed(1)}%"></i></div>
      </button>`;
    }).join("");
  }

  function seriCiz(s) {
    $("#geri").hidden = false;
    $("#ustAlt").textContent = s.baslik;
    const toplam = s.bolumler.reduce((a, b) => a + (b.sure || 0), 0);
    const devam = devamBolumu(s);
    ana.innerHTML = `<div class="seri-bas">
        <span class="rozet">${kacis(s.tur || "Seri")}</span>
        <h1>${kacis(s.baslik)}</h1>
        <p>${kacis(s.aciklama)}</p>
        <div class="seri-bilgi"><span>${s.bolumler.length} bölüm</span><span>${dakika(toplam)}</span></div>
      </div>
      ${devam ? `<button class="devam" data-cal="${kacis(devam.id)}">
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>
        ${durum.konum[anahtar(s, devam)] ? "Devam et" : "Başla"}: Bölüm ${kacis(devam.id)}</button>` : ""}
      <ul class="liste">${s.bolumler.map((b) => {
        const k = anahtar(s, b), oran = bolumOrani(s, b);
        const cls = ["bolum", durum.bitti[k] ? "bitti" : "", calan && anahtar(calan.seri, calan.bolum) === k ? "caliyor" : ""].join(" ");
        const sag = durum.bitti[k] ? "Dinlendi" : durum.konum[k] ? `${sureYaz(b.sure - durum.konum[k])} kaldı` : dakika(b.sure);
        return `<li><button class="${cls}" data-cal="${kacis(b.id)}">
          <span class="no">${kacis(b.id)}</span>
          <span class="b-metin"><h3>${kacis(b.baslik)}${yeniMi(s, b) ? ` <span class="rozet yeni">yeni</span>` : ""}</h3><p>${kacis(b.aciklama || "")}</p></span>
          <span class="b-sag">${sag}${oran > 0 && oran < 1 ? `<span class="b-cubuk"><i style="width:${(oran * 100).toFixed(0)}%"></i></span>` : ""}</span>
        </button></li>`;
      }).join("")}</ul>`;
    // Bu serinin bölümleri artık görüldü
    let degisti = false;
    for (const b of s.bolumler) { const k = anahtar(s, b); if (!durum.gorulen.includes(k)) { durum.gorulen.push(k); degisti = true; } }
    if (degisti) kaydet();
  }

  function devamBolumu(s) {
    if (durum.son && durum.son.seri === s.id) {
      const b = s.bolumler.find((x) => x.id === durum.son.bolum);
      if (b && !durum.bitti[anahtar(s, b)]) return b;
    }
    return s.bolumler.find((b) => !durum.bitti[anahtar(s, b)]) || null;
  }

  ana.addEventListener("click", (e) => {
    const kart = e.target.closest("[data-seri]");
    if (kart) { location.hash = "#/seri/" + encodeURIComponent(kart.dataset.seri); return; }
    const c = e.target.closest("[data-cal]");
    if (c) {
      const m = location.hash.match(/^#\/seri\/(.+)$/);
      const s = m && seriBul(decodeURIComponent(m[1]));
      const b = s && s.bolumler.find((x) => x.id === c.dataset.cal);
      if (!b) return;
      if (calan && calan.seri === s && calan.bolum === b) { ses.paused ? ses.play() : ses.pause(); }
      else bolumCal(s, b, true);
    }
  });
  $("#geri").addEventListener("click", () => { location.hash = "#/"; });
  window.addEventListener("hashchange", ciz);

  /* ---------- Oynatıcı ---------- */
  function bolumCal(s, b, oto) {
    calan = { seri: s, bolum: b };
    durum.son = { seri: s.id, bolum: b.id }; kaydet();
    ses.src = b.dosya;
    ses.playbackRate = durum.hiz;
    const k = anahtar(s, b);
    const bas = durum.bitti[k] ? 0 : (durum.konum[k] || 0);
    ses.addEventListener("loadedmetadata", function ilk() {
      ses.removeEventListener("loadedmetadata", ilk);
      if (bas > 0 && bas < (ses.duration || b.sure) - 5) ses.currentTime = bas;
      ses.playbackRate = durum.hiz;
    });
    if (durum.bitti[k]) { delete durum.bitti[k]; durum.konum[k] = 0; kaydet(); }
    $("#oSeri").textContent = s.baslik;
    $("#oBaslik").textContent = `${b.id}. ${b.baslik}`;
    $("#oHiz").textContent = hizYaz(durum.hiz);
    oynaticiGoster();
    sonrakiDurum();
    medyaOturumu();
    if (oto) ses.play().catch(() => {});
    if (location.hash.startsWith("#/seri/")) seriCizSessiz();
  }

  function seriCizSessiz() {
    const y = window.scrollY;
    const m = location.hash.match(/^#\/seri\/(.+)$/);
    const s = m && seriBul(decodeURIComponent(m[1]));
    if (s) { seriCiz(s); window.scrollTo(0, y); }
  }

  function oynaticiGoster() {
    const o = $("#oynatici");
    o.hidden = false;
    document.documentElement.style.setProperty("--oynatici-h", o.offsetHeight + "px");
  }

  const hizYaz = (h) => String(h).replace(".", ",") + "×";
  function sonraki() {
    if (!calan) return null;
    const l = calan.seri.bolumler, i = l.indexOf(calan.bolum);
    return i >= 0 && i < l.length - 1 ? l[i + 1] : null;
  }
  function sonrakiDurum() { $("#oSonraki").disabled = !sonraki(); }

  $("#oCal").addEventListener("click", () => { if (!calan) return; ses.paused ? ses.play() : ses.pause(); });
  $("#oGeri").addEventListener("click", () => { ses.currentTime = Math.max(0, ses.currentTime - 15); });
  $("#oIleri").addEventListener("click", () => { ses.currentTime = Math.min(ses.duration || 0, ses.currentTime + 30); });
  $("#oSonraki").addEventListener("click", () => { const n = sonraki(); if (n) bolumCal(calan.seri, n, true); });
  $("#oHiz").addEventListener("click", () => {
    const i = HIZLAR.indexOf(durum.hiz);
    durum.hiz = HIZLAR[(i + 1) % HIZLAR.length];
    ses.playbackRate = durum.hiz; kaydet();
    $("#oHiz").textContent = hizYaz(durum.hiz);
  });

  const konum = $("#oKonum");
  konum.addEventListener("input", () => { surukleniyor = true; $("#oSimdi").textContent = sureYaz((konum.value / 1000) * (ses.duration || 0)); });
  konum.addEventListener("change", () => { ses.currentTime = (konum.value / 1000) * (ses.duration || 0); surukleniyor = false; });

  let sonKayit = 0;
  ses.addEventListener("timeupdate", () => {
    if (!calan) return;
    const d = ses.duration || calan.bolum.sure;
    if (!surukleniyor) {
      konum.value = d ? Math.round((ses.currentTime / d) * 1000) : 0;
      $("#oSimdi").textContent = sureYaz(ses.currentTime);
      $("#oKalan").textContent = "-" + sureYaz(d - ses.currentTime);
    }
    const simdi = Date.now();
    if (simdi - sonKayit > 4000) { sonKayit = simdi; konumKaydet(); }
  });
  function konumKaydet() {
    if (!calan) return;
    durum.konum[anahtar(calan.seri, calan.bolum)] = Math.floor(ses.currentTime);
    kaydet();
    if ("mediaSession" in navigator && ses.duration) {
      try { navigator.mediaSession.setPositionState({ duration: ses.duration, playbackRate: ses.playbackRate, position: ses.currentTime }); } catch {}
    }
  }
  ses.addEventListener("play", () => { $("#oynatici").classList.add("caliyor"); });
  ses.addEventListener("pause", () => {
    $("#oynatici").classList.remove("caliyor"); konumKaydet();
    if (bekleyenYenileme) location.reload();
  });
  ses.addEventListener("ended", () => {
    const k = anahtar(calan.seri, calan.bolum);
    durum.bitti[k] = true; durum.konum[k] = 0; kaydet();
    const n = sonraki();
    if (n) bolumCal(calan.seri, n, true);
    else { $("#oynatici").classList.remove("caliyor"); seriCizSessiz(); }
  });
  ses.addEventListener("error", () => { if (calan) bildir("Ses yüklenemedi. İnternet bağlantını kontrol et."); });

  function medyaOturumu() {
    if (!("mediaSession" in navigator) || !calan) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: calan.bolum.baslik, artist: calan.seri.baslik, album: "Sesli Kütüphane",
      artwork: [{ src: "ikon/ikon-512.png", sizes: "512x512", type: "image/png" }],
    });
    const m = navigator.mediaSession;
    m.setActionHandler("play", () => ses.play());
    m.setActionHandler("pause", () => ses.pause());
    m.setActionHandler("seekbackward", () => { ses.currentTime = Math.max(0, ses.currentTime - 15); });
    m.setActionHandler("seekforward", () => { ses.currentTime += 30; });
    m.setActionHandler("nexttrack", sonraki() ? () => $("#oSonraki").click() : null);
    try { m.setActionHandler("seekto", (d) => { ses.currentTime = d.seekTime; }); } catch {}
  }

  /* Son dinleneni oynatıcıya hazırla (çalmadan) */
  function sonuHazirla() {
    if (!durum.son || calan) return;
    const s = seriBul(durum.son.seri);
    const b = s && s.bolumler.find((x) => x.id === durum.son.bolum);
    if (b && !durum.bitti[anahtar(s, b)]) {
      bolumCal(s, b, false);
      const k = anahtar(s, b), d = b.sure;
      konum.value = d ? Math.round(((durum.konum[k] || 0) / d) * 1000) : 0;
      $("#oSimdi").textContent = sureYaz(durum.konum[k] || 0);
      $("#oKalan").textContent = "-" + sureYaz(d - (durum.konum[k] || 0));
    }
  }

  /* ---------- Bildirim ---------- */
  let bildirimZaman;
  function bildir(t) {
    const el = $("#bildirim");
    el.textContent = t; el.hidden = false;
    clearTimeout(bildirimZaman);
    bildirimZaman = setTimeout(() => { el.hidden = true; }, 6000);
  }

  /* ---------- Otomatik güncelleme ---------- */
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      katalogYenile(false);
      navigator.serviceWorker && navigator.serviceWorker.getRegistration().then((r) => r && r.update());
    } else konumKaydet();
  });
  setInterval(() => katalogYenile(false), 10 * 60 * 1000);
  window.addEventListener("pagehide", konumKaydet);

  if ("serviceWorker" in navigator) {
    const ilkKontrolcu = navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!ilkKontrolcu) return;              // ilk kurulum, yenilemeye gerek yok
      if (ses.paused) location.reload();
      else { bekleyenYenileme = true; bildir("Uygulama güncellendi. Duraklatınca yenilenecek."); }
    });
  }

  katalogYenile(true).then(sonuHazirla);
})();
