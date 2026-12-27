import { deriveKey, decryptJSON, decryptBytes } from "./crypto.js";
import { fetchMeta, fetchBytes, ALBUM_PATH, imgPath, mediaPath } from "./store.js";
import { playIntro } from "./intro.js";

const $ = (s) => document.querySelector(s);
let key = null;
let album = null;
let pageFlip = null;
let currentPage = 0;
let defs = [];
const imgCache = new Map();

// ---------------- yardımcılar ----------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });
function parseDate(s) {
  if (!s) return null;
  const [d, t] = s.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = (t || "00:00").split(":").map(Number);
  const r = new Date(y, m - 1, day, hh || 0, mm || 0);
  return isNaN(r) ? null : r;
}
const fmtDate = (s) => { const d = parseDate(s); return d ? dateFmt.format(d) : ""; };
// eski film makinelerindeki gibi tarih damgası, gün ay yıl: 14 2 '24
function filmStamp(s) {
  const d = parseDate(s);
  return d ? `${d.getDate()} ${d.getMonth() + 1} '${String(d.getFullYear()).slice(2)}` : "";
}

// ---------------- tema ----------------
const THEMES = ["pembe", "deri", "defter", "film"];
function applyTheme(t) {
  if (!THEMES.includes(t)) t = "pembe";
  document.body.classList.forEach((c) => c.startsWith("theme-") && document.body.classList.remove(c));
  document.body.classList.add("theme-" + t);
  document.body.dataset.theme = t;
  const tc = { pembe: "#f6d5d9", deri: "#2b1d15", defter: "#d9cdb8", film: "#efe9df" }[t];
  document.querySelector('meta[name="theme-color"]').content = tc;
  return t;
}
const urlTheme = new URLSearchParams(location.search).get("tema");
let theme = applyTheme(urlTheme || localStorage.getItem("album-theme") || "pembe");

function hashRot(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 50) / 10 - 2.5).toFixed(1);
}

// ---------------- kalpler ----------------
function spawnHearts(n = 16) {
  const box = $("#hearts");
  const colors = ["#b0203a", "#d64561", "#ef8fa0", "#f7b6c2", "#e05a75"];
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.textContent = "♥";
    s.style.left = `${Math.random() * 100}%`;
    s.style.fontSize = `${14 + Math.random() * 26}px`;
    s.style.color = colors[i % colors.length];
    s.style.animationDuration = `${10 + Math.random() * 12}s`;
    s.style.animationDelay = `${-Math.random() * 20}s`;
    s.style.setProperty("--s", (0.7 + Math.random() * 0.6).toFixed(2));
    s.style.setProperty("--o", (0.25 + Math.random() * 0.4).toFixed(2));
    s.style.setProperty("--dx", `${(Math.random() * 80 - 40).toFixed(0)}px`);
    box.append(s);
  }
}

function burst(x, y, n = 18) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = "burst";
    s.textContent = "♥";
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
    const r = 80 + Math.random() * 120;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.fontSize = `${14 + Math.random() * 18}px`;
    s.style.setProperty("--x", `${Math.cos(a) * r}px`);
    s.style.setProperty("--y", `${Math.sin(a) * r}px`);
    s.style.setProperty("--r", `${Math.random() * 90 - 45}deg`);
    document.body.append(s);
    setTimeout(() => s.remove(), 1200);
  }
}

// ---------------- şifre ----------------
async function unlock(e) {
  e.preventDefault();
  const btn = $("#lock-btn");
  const msg = $("#lock-msg");
  const pw = $("#pw").value;
  if (!pw.trim()) return;
  btn.disabled = true;
  msg.textContent = "Açılıyor…";
  try {
    const meta = await fetchMeta();
    if (!meta) { msg.textContent = "Albüm henüz hazırlanmadı."; return; }
    const [k, data] = await Promise.all([deriveKey(pw, meta.salt, meta.iter), fetchBytes(ALBUM_PATH, { fresh: true })]);
    if (!data) { msg.textContent = "Albüm henüz hazırlanmadı."; return; }
    try {
      album = await decryptJSON(k, data);
    } catch {
      msg.textContent = "Şifre yanlış 💔";
      const card = $(".lock-card");
      card.classList.remove("shake");
      void card.offsetWidth;
      card.classList.add("shake");
      $("#pw").select();
      return;
    }
    key = k;
    msg.textContent = "";
    const r = btn.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 24);
    $(".lock-card").classList.add("out");
    setupMusic();
    $("#pw").blur(); // telefonda klavye kapansın
    setTimeout(startIntro, 350);
  } catch (err) {
    console.error(err);
    msg.textContent = "Bağlantı sorunu, tekrar dener misin?";
  } finally {
    btn.disabled = false;
  }
}

// Açılış animasyonu; albüm arkasında hazırlanır, böylece bitince fotoğraflar hazır olur.
async function startIntro() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return openAlbum();
  const main = $("#main");
  const tc = document.querySelector('meta[name="theme-color"]');
  const color = tc.content;
  let opened = false;
  const open = () => { if (!opened) { opened = true; openAlbum(); } };
  try {
    tc.content = "#000000";
    main.inert = true;
    await playIntro(open);
  } catch (e) {
    console.warn("açılış animasyonu oynatılamadı", e);
    $("#intro")?.remove();
    open();
  } finally {
    tc.content = color;
    main.inert = false;
  }
}

function openAlbum() {
  $("#lock").hidden = true;
  const main = $("#main");
  main.hidden = false;
  requestAnimationFrame(() => main.classList.add("in"));
  updateChip();
  setInterval(updateChip, 60_000);
  defs = makeDefs();
  buildBook(0);
  setupSwipe();
  let lastW = innerWidth, lastH = innerHeight, t;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (Math.abs(innerWidth - lastW) > 40 || Math.abs(innerHeight - lastH) > 120) {
        lastW = innerWidth; lastH = innerHeight;
        if (!$("#view-album").hidden) buildBook(currentPage);
        else needRebuild = true;
      }
    }, 250);
  });
}
let needRebuild = false;

// ---------------- kitap ----------------
function makeDefs() {
  const s = album.settings || {};
  const out = [{ kind: "cover" }];
  const pages = album.pages || [];
  if (!pages.length) out.push({ kind: "empty" });
  for (const p of pages) out.push({ kind: "photo", ...p });
  if ((out.length - 1) % 2 === 1) out.push({ kind: "blank" });
  out.push({ kind: "back" });
  return out;
}

function titleHTML(t) {
  return esc(t || "").replace(/♥|❤️?/g, '<span class="h">♥</span>');
}

function pageHTML(d, i) {
  const s = album.settings || {};
  if (d.kind === "cover") {
    const since = s.startDate ? `<div class="cover-date">${esc(fmtDate(s.startDate))}</div>` : "";
    return `<div class="page cover" data-density="hard"><div class="paper">
      <span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
      <span class="twine" aria-hidden="true"></span>
      <div class="cover-label">
        <h1 class="cover-title">${titleHTML(s.coverTitle || "S ♥ M")}</h1>
        ${s.coverSubtitle ? `<p class="cover-sub">${esc(s.coverSubtitle)}</p>` : ""}
        ${since}
      </div>
      <span class="cover-tap">kaydır ve aç</span>
    </div></div>`;
  }
  if (d.kind === "back") {
    return `<div class="page back" data-density="hard"><div class="paper"><p class="back-text">Devamı birlikte yazılacak…<br>♥</p></div></div>`;
  }
  if (d.kind === "empty") {
    return `<div class="page"><div class="paper"><p class="empty-page">Burası ilk anımızı bekliyor 📷</p></div></div>`;
  }
  if (d.kind === "blank") {
    return `<div class="page"><div class="paper"><p class="empty-page" style="opacity:.5">♥</p></div></div>`;
  }
  const hasCap = d.date || d.text;
  const longCap = d.text && d.text.length > 60;
  const img = d.img
    ? `<div class="ph"><img data-img="${esc(d.img)}" alt="" ${d.w && d.h ? `width="${d.w}" height="${d.h}" style="aspect-ratio:${d.w}/${d.h}"` : ""}>` +
      `<i class="pc tl"></i><i class="pc tr"></i><i class="pc bl"></i><i class="pc br"></i>` +
      (d.date ? `<span class="stamp">${esc(filmStamp(d.date))}</span>` : "") +
      `</div>`
    : "";
  return `<div class="page ${hasCap ? "has-cap" : ""} ${longCap ? "long-cap" : ""} ${d.text ? "has-text" : ""} ${d.h > d.w ? "tall" : ""}"><div class="paper">
    ${img ? `<figure class="polaroid" style="--rot:${hashRot(d.id)}deg"><span class="tape"></span>${img}${d.stickers ? `<span class="stickers">${esc(d.stickers)}</span>` : ""}</figure>` : (d.stickers ? `<div class="stickers" style="position:static;font-size:2.4em">${esc(d.stickers)}</div>` : "")}
    ${hasCap ? `<div class="cap">${d.date ? `<time>${esc(fmtDate(d.date))}</time>` : ""}${d.text ? `<p>${esc(d.text)}</p>` : ""}</div>` : ""}
    <span class="pno">${i}</span>
  </div></div>`;
}

function buildBook(start) {
  needRebuild = false;
  if (pageFlip) { try { pageFlip.destroy(); } catch {} pageFlip = null; }
  const wrap = $("#book-wrap");
  wrap.innerHTML = "";
  const el = document.createElement("div");
  el.className = "book";
  wrap.append(el);

  const W = wrap.clientWidth - 20;
  const H = wrap.clientHeight - 12;
  const ratio = 4 / 3; // yükseklik / genişlik
  let pw = Math.min(W / 2, H / ratio);
  const spread = pw >= 180 && W / H > 1.05;
  if (!spread) pw = Math.min(W, H / ratio);
  pw = Math.max(120, Math.floor(pw));
  const ph = Math.floor(pw * ratio);
  wrap.style.setProperty("--pw", `${pw}px`);

  el.innerHTML = defs.map(pageHTML).join("");
  pageFlip = new St.PageFlip(el, {
    width: pw,
    height: ph,
    size: "fixed",
    showCover: true,
    usePortrait: !spread,
    maxShadowOpacity: 0.45,
    flippingTime: matchMedia("(pointer: coarse)").matches ? 650 : 900,
    mobileScrollSupport: false,
    startPage: Math.min(start, defs.length - 1),
    swipeDistance: 20,
  });
  pageFlip.loadFromHTML(el.querySelectorAll(".page"));
  pageFlip.on("flip", (e) => {
    currentPage = e.data;
    $("#flip-hint").classList.add("gone");
    preload();
  });
  pageFlip.on("changeOrientation", preload);
  currentPage = pageFlip.getCurrentPageIndex();
  preload();
}

// Telefonda sayfa çevirme. page-flip yavaş kaydırmalarda yönü parmağın hareketinden değil dokunulan
// yerden belirliyor (soldan başlayınca geri gidiyor); bu yüzden dokunmaları ona hiç iletmiyoruz.
function setupSwipe() {
  const wrap = $("#book-wrap");
  let start = null;
  const turn = (dir) => {
    start = null; // bir kaydırma = bir sayfa
    if (dir > 0) pageFlip?.flipNext("bottom");
    else pageFlip?.flipPrev("bottom");
  };
  const opts = { capture: true, passive: false };
  wrap.addEventListener("touchstart", (e) => {
    e.stopPropagation();
    if (e.touches.length > 1) { start = null; return; } // iki parmakla yakınlaştırma
    if (e.cancelable) e.preventDefault(); // ardından gelen sahte fare tıklaması ikinci kez çevirmesin
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY };
  }, opts);
  wrap.addEventListener("touchmove", (e) => {
    if (!start) return;
    const t = e.touches[0], dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
  }, opts);
  wrap.addEventListener("touchend", (e) => {
    if (!start) return;
    const t = e.changedTouches[0], dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) return turn(dx < 0 ? 1 : -1); // kısa, hızlı kaydırma
    const r = wrap.querySelector(".book")?.getBoundingClientRect();
    const tap = Math.hypot(dx, dy) < 10 && r && t.clientX > r.left && t.clientX < r.right && t.clientY > r.top && t.clientY < r.bottom;
    if (tap) turn(t.clientX < r.left + r.width / 4 ? -1 : 1); // sol kenara dokununca geri, kalanı ileri
    start = null;
  }, opts);
  wrap.addEventListener("touchcancel", () => { start = null; }, opts);
}

// Şifre değişince tarayıcı önbelleğinde eski şifreli kopya kalabilir: çözülemezse yenisini indir.
async function loadDecrypted(path) {
  const b = await fetchBytes(path);
  if (!b) throw new Error("yok: " + path);
  try { return await decryptBytes(key, b); }
  catch { return decryptBytes(key, await fetchBytes(path, { fresh: true })); }
}

function loadImg(id) {
  if (!imgCache.has(id)) {
    const p = (async () => {
      const pt = await loadDecrypted(imgPath(id));
      return URL.createObjectURL(new Blob([pt], { type: "image/jpeg" }));
    })();
    p.catch(() => imgCache.delete(id));
    imgCache.set(id, p);
  }
  return imgCache.get(id);
}

function applyImg(id, url) {
  document.querySelectorAll(`img[data-img="${CSS.escape(id)}"]`).forEach((im) => {
    if (im.getAttribute("src") !== url) {
      im.onload = () => im.classList.add("ok");
      im.src = url;
    } else im.classList.add("ok");
  });
}

function preload() {
  const from = Math.max(0, currentPage - 2);
  const to = Math.min(defs.length - 1, currentPage + 5);
  for (let i = from; i <= to; i++) {
    const id = defs[i].img;
    if (id) loadImg(id).then((u) => applyImg(id, u)).catch((e) => console.warn(e));
  }
  // klonlanmış (portre modu) sayfalar için önceden çözülenleri de uygula
  for (const [id, p] of imgCache) p.then((u) => applyImg(id, u)).catch(() => {});
}

// ---------------- sayaç ----------------
function startDate() { return parseDate(album.settings?.startDate); }
const pad = (n) => String(n).padStart(2, "0");

function ymd(a, b) {
  let y = b.getFullYear() - a.getFullYear();
  let m = b.getMonth() - a.getMonth();
  let d = b.getDate() - a.getDate();
  if (d < 0) { m--; d += new Date(b.getFullYear(), b.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d };
}

function updateChip() {
  const s = startDate();
  if (!s) return;
  const days = Math.floor((Date.now() - s) / 864e5);
  if (days < 0) return;
  $("#days-n").textContent = days.toLocaleString("tr-TR");
  $("#days-chip").hidden = false;
}

let tickTimer = null;
function tick() {
  const s = startDate();
  if (!s) {
    $("#c-ymd").textContent = "Tarih ayarlanmadı";
    $("#c-since").textContent = "Başlangıç tarihi editörden eklenince burada görünecek.";
    return;
  }
  const now = new Date();
  const diff = Math.max(0, now - s);
  const r = ymd(s, now);
  const parts = [];
  if (r.y) parts.push(`${r.y} yıl`);
  if (r.m) parts.push(`${r.m} ay`);
  parts.push(`${r.d} gün`);
  $("#c-ymd").textContent = parts.join(" ");
  $("#c-days").textContent = Math.floor(diff / 864e5).toLocaleString("tr-TR");
  $("#c-hours").textContent = Math.floor(diff / 36e5).toLocaleString("tr-TR");
  $("#c-mins").textContent = Math.floor(diff / 6e4).toLocaleString("tr-TR");
  $("#c-secs").textContent = Math.floor(diff / 1e3).toLocaleString("tr-TR");

  let year = now.getFullYear();
  let ann = new Date(year, s.getMonth(), s.getDate());
  const isToday = ann.toDateString() === now.toDateString() && year > s.getFullYear();
  if (ann <= now) ann = new Date(++year, s.getMonth(), s.getDate());
  const left = ann - now;
  const n = year - s.getFullYear();
  $("#c-next-label").textContent = isToday ? "Bugün yıl dönümümüz! 🎉" : `${n}. yıl dönümümüze`;
  const dd = Math.floor(left / 864e5);
  const hh = Math.floor((left % 864e5) / 36e5);
  const mm = Math.floor((left % 36e5) / 6e4);
  const ss = Math.floor((left % 6e4) / 1e3);
  $("#c-next").textContent = `${dd} gün ${pad(hh)}:${pad(mm)}:${pad(ss)}`;
  $("#c-since").textContent = `${fmtDate(album.settings.startDate)} tarihinden beri ♥`;
}

// ---------------- harita ----------------
let map = null;
function initMap() {
  if (map) { map.invalidateSize(); return; }
  map = L.map("map", { zoomControl: false });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  const places = album.places || [];
  if (!places.length) {
    map.setView([39.0, 35.2], 5);
    $("#map-empty").hidden = false;
    return;
  }
  const icon = L.divIcon({ className: "heart-pin", html: '<div class="pin">❤️</div>', iconSize: [30, 30], iconAnchor: [15, 28], popupAnchor: [0, -24] });
  const bounds = [];
  places.forEach((p, i) => {
    const box = document.createElement("div");
    box.innerHTML = `<div class="pop-title">${esc(p.title || "Bir anı")}</div>${p.date ? `<div class="pop-date">${esc(fmtDate(p.date))}</div>` : ""}${p.note ? `<div class="pop-date">${esc(p.note)}</div>` : ""}`;
    let img = null;
    if (p.img) { img = document.createElement("img"); img.className = "pop-img"; img.alt = ""; box.append(img); }
    const m = L.marker([p.lat, p.lng], { icon }).addTo(map).bindPopup(box, { maxWidth: 240 });
    if (img) m.on("popupopen", () => loadImg(p.img).then((u) => { img.src = u; img.onload = () => m.getPopup().update(); }));
    bounds.push([p.lat, p.lng]);
  });
  map.fitBounds(bounds, { padding: [50, 50], maxZoom: 13 });
}

// ---------------- müzik ----------------
function setupMusic() {
  const s = album.settings?.song;
  if (!s) return;
  const btn = $("#music-btn");
  btn.hidden = false;
  if (s.type === "file") {
    const audio = new Audio();
    audio.loop = true;
    audio.preload = "auto";
    let ready = false;
    let userStopped = false;
    audio.addEventListener("play", () => btn.classList.add("playing"));
    audio.addEventListener("pause", () => btn.classList.remove("playing"));
    loadDecrypted(mediaPath(s.id))
      .then((pt) => {
        audio.src = URL.createObjectURL(new Blob([pt], { type: s.mime || "audio/mpeg" }));
        ready = true;
        audio.play().catch(() => {}); // tarayıcı izin verirse hemen başlar
      })
      .catch((e) => console.warn("şarkı yüklenemedi", e));
    // tarayıcılar sesi ilk dokunuşta başlatmaya izin verir
    const first = (ev) => {
      if (btn.contains(ev.target)) return;
      if (ready && audio.paused && !userStopped) audio.play().catch(() => {});
      if (ready) document.removeEventListener("pointerdown", first, true);
    };
    document.addEventListener("pointerdown", first, true);
    btn.addEventListener("click", () => {
      if (!ready) return;
      if (audio.paused) { userStopped = false; audio.play().catch(() => {}); }
      else { userStopped = true; audio.pause(); }
    });
  } else if (s.type === "youtube" && s.videoId) {
    const sheet = $("#yt-sheet");
    const frame = $("#yt-frame");
    const open = () => {
      frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(s.videoId)}?autoplay=1&playsinline=1&loop=1&playlist=${encodeURIComponent(s.videoId)}" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
      sheet.hidden = false;
      btn.classList.add("playing");
    };
    const close = () => { frame.innerHTML = ""; sheet.hidden = true; btn.classList.remove("playing"); };
    btn.addEventListener("click", () => (sheet.hidden ? open() : close()));
    $("#yt-close").addEventListener("click", close);
  }
}

// ---------------- sekmeler ----------------
function showView(name) {
  for (const b of document.querySelectorAll(".tabbar button")) b.classList.toggle("active", b.dataset.view === name);
  for (const v of ["album", "counter", "map"]) $(`#view-${v}`).hidden = v !== name;
  clearInterval(tickTimer);
  if (name === "counter") { tick(); tickTimer = setInterval(tick, 1000); }
  if (name === "map") initMap();
  if (name === "album" && needRebuild) buildBook(currentPage);
}

// ---------------- başlat ----------------
function setTheme(t) {
  theme = applyTheme(t);
  $("#hearts").innerHTML = "";
  if (theme === "pembe") spawnHearts();
}
setTheme(theme);
if (!urlTheme) {
  fetchMeta().then((m) => {
    const t = (m && m.theme) || "pembe";
    localStorage.setItem("album-theme", t);
    if (t !== theme) setTheme(t);
  }).catch(() => {});
}
$("#lock-form").addEventListener("submit", unlock);
for (const b of document.querySelectorAll(".tabbar button")) b.addEventListener("click", () => showView(b.dataset.view));
$("#days-chip").addEventListener("click", () => showView("counter"));
