import { deriveKey, decryptJSON, decryptBytes, encryptJSON, encryptBytes, newSalt, randomId, normalizePassword } from "./crypto.js";
import { META_PATH, ALBUM_PATH, imgPath, mediaPath, fetchBytes, emptyAlbum, DevStore, GitHubStore } from "./store.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ITER = 250000;
const EMOJIS = "❤️ 💕 💖 💘 😍 🥰 😘 💋 🌹 🌸 🌷 ✨ ⭐ 🌙 ☀️ 🌈 🎉 🎂 🎁 🍰 ☕ 🍕 🍦 🍿 🏖️ ✈️ 🚗 🎬 🎵 📸 🐶 🐱 😂 🥺 🤍 💍 🫶 👫".split(" ");

let store = null;
let key = null;
let meta = null;
let album = null;
let pending = {};          // yol -> Uint8Array | null (silme)
let remote = new Set();    // depoda zaten olan dosya yolları
const localUrls = new Map(); // yeni eklenen fotoğrafların önizlemesi
const urlCache = new Map();
let dirty = false;

function toast(t, ms = 2600) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), ms);
}

function show(id) {
  for (const s of ["s-connect", "s-login", "s-edit"]) $("#" + s).hidden = s !== id;
}

function markDirty() {
  dirty = true;
  const n = Object.keys(pending).length;
  $("#save-state").textContent = n ? `Kaydedilmemiş değişiklik var (${n} dosya)` : "Kaydedilmemiş değişiklik var";
  $("#save-state").classList.add("dirty");
  $("#save").disabled = false;
}
function markClean() {
  dirty = false;
  $("#save-state").textContent = "Her şey kaydedildi ✓";
  $("#save-state").classList.remove("dirty");
  $("#save").disabled = true;
}
addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

// ---------------- bağlantı ----------------
const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);

function guessRepo() {
  const h = location.hostname;
  if (!h.endsWith(".github.io")) return { owner: "", repo: "" };
  const owner = h.replace(".github.io", "");
  const seg = location.pathname.split("/").filter(Boolean)[0];
  const repo = seg && !seg.endsWith(".html") ? seg : h;
  return { owner, repo };
}

async function start() {
  if (isLocal) {
    store = new DevStore();
    return toLogin();
  }
  const saved = JSON.parse(localStorage.getItem("album-gh") || "null");
  if (saved && saved.token) {
    // depo adı değiştiyse kayıtlı bağlantıyı sitenin güncel adresine uydur
    const cur = guessRepo();
    if (cur.repo && cur.owner.toLowerCase() === saved.owner.toLowerCase() && cur.repo !== saved.repo) {
      saved.repo = cur.repo;
      localStorage.setItem("album-gh", JSON.stringify(saved));
    }
    store = new GitHubStore(saved.owner, saved.repo, saved.token);
    return toLogin();
  }
  const g = guessRepo();
  $("#gh-owner").value = g.owner;
  $("#gh-repo").value = g.repo;
  show("s-connect");
}

$("#gh-save").addEventListener("click", async () => {
  const owner = $("#gh-owner").value.trim();
  const repo = $("#gh-repo").value.trim();
  const token = $("#gh-token").value.trim();
  if (!owner || !repo || !token) return ($("#gh-msg").textContent = "Üç alanı da doldur.");
  $("#gh-msg").textContent = "Kontrol ediliyor…";
  try {
    const s = new GitHubStore(owner, repo, token);
    await s.check();
    localStorage.setItem("album-gh", JSON.stringify({ owner, repo, token }));
    store = s;
    toLogin();
  } catch (e) {
    $("#gh-msg").textContent = e.message;
  }
});

$("#forget").addEventListener("click", () => {
  if (!confirm("GitHub bağlantısı bu cihazdan silinsin mi? Albüm silinmez.")) return;
  localStorage.removeItem("album-gh");
  location.reload();
});

// ---------------- giriş / kurulum ----------------
let firstSetup = false;
async function toLogin() {
  show("s-login");
  $("#conn-label").textContent = `Bağlantı: ${store.label}`;
  $("#login-info").textContent = "Yükleniyor…";
  try {
    const b = await store.readFile(META_PATH);
    meta = b ? JSON.parse(new TextDecoder().decode(b)) : null;
  } catch (e) {
    $("#login-info").textContent = "";
    $("#login-msg").textContent = e.message;
    return;
  }
  firstSetup = !meta;
  $("#pw2-wrap").hidden = !firstSetup;
  $("#pw2").required = firstSetup;
  $("#pw1").autocomplete = firstSetup ? "new-password" : "current-password";
  $("#login-title").textContent = firstSetup ? "İlk kurulum: albüm şifresini belirle" : "Albüm şifresi";
  $("#login-info").textContent = firstSetup
    ? "Bu şifreyi sevgilin albümü açarken girecek. Unutursan albüm açılamaz, bir yere not et."
    : "Albümü düzenlemek için şifreyi gir.";
  $("#login-btn").textContent = firstSetup ? "Albümü oluştur" : "Devam";
  $("#pw1").focus();
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("#login-msg");
  const pw = $("#pw1").value;
  msg.textContent = "";
  if (normalizePassword(pw).length < 4) return (msg.textContent = "Şifre en az 4 karakter olmalı.");
  $("#login-btn").disabled = true;
  try {
    if (firstSetup) {
      if (pw !== $("#pw2").value) return (msg.textContent = "Şifreler aynı değil.");
      msg.textContent = "Albüm oluşturuluyor…";
      meta = { v: 1, salt: newSalt(), iter: ITER };
      key = await deriveKey(pw, meta.salt, meta.iter);
      album = emptyAlbum();
      await store.commit({
        [META_PATH]: new TextEncoder().encode(JSON.stringify(meta, null, 2)),
        [ALBUM_PATH]: await encryptJSON(key, album),
      }, "Güncelleme");
      toast("Albüm oluşturuldu 🎉");
    } else {
      msg.textContent = "Açılıyor…";
      key = await deriveKey(pw, meta.salt, meta.iter);
      const data = await store.readFile(ALBUM_PATH);
      try {
        album = await decryptJSON(key, data);
      } catch {
        msg.textContent = "Şifre yanlış.";
        return;
      }
    }
    album.settings ||= {};
    album.pages ||= [];
    album.places ||= [];
    remote = new Set();
    for (const p of album.pages) if (p.img) remote.add(imgPath(p.img));
    for (const p of album.places) if (p.img) remote.add(imgPath(p.img));
    if (album.settings.song?.type === "file") remote.add(mediaPath(album.settings.song.id));
    msg.textContent = "";
    show("s-edit");
    renderAll();
    markClean();
    $("#save-state").textContent = "Değişiklik yok";
  } catch (err) {
    console.error(err);
    msg.textContent = "Hata: " + err.message;
  } finally {
    $("#login-btn").disabled = false;
  }
});

// ---------------- görseller ----------------
// Şifre değişince tarayıcı önbelleğinde eski şifreli kopya kalabilir:
// çözülemezse (ya da dosya yayında yoksa) güncelini doğrudan depodan oku. Depoda da yoksa null.
async function readDecrypted(path) {
  const cached = await fetchBytes(path).catch(() => null);
  if (cached) {
    try { return await decryptBytes(key, cached); } catch {}
  }
  const b = await store.readFile(path);
  return b ? decryptBytes(key, b) : null;
}

async function imgUrl(id) {
  if (localUrls.has(id)) return localUrls.get(id);
  if (!urlCache.has(id)) {
    urlCache.set(id, (async () => {
      const pt = await readDecrypted(imgPath(id));
      if (!pt) throw new Error("Fotoğraf depoda yok");
      return URL.createObjectURL(new Blob([pt], { type: "image/jpeg" }));
    })());
  }
  return urlCache.get(id);
}

function loadImageEl(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error("Bu fotoğraf açılamadı"));
    im.src = u;
  });
}

async function processImage(file, max = 1600) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { src = await loadImageEl(file); }
  const w0 = src.width, h0 = src.height;
  const k = Math.min(1, max / Math.max(w0, h0));
  const w = Math.round(w0 * k), h = Math.round(h0 * k);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d").drawImage(src, 0, 0, w, h);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h, url: URL.createObjectURL(blob) };
}

async function addImage(file) {
  const r = await processImage(file);
  const id = randomId();
  pending[imgPath(id)] = await encryptBytes(key, r.bytes);
  localUrls.set(id, r.url);
  return { id, w: r.w, h: r.h };
}

function imageInUse(id) {
  return album.pages.some((p) => p.img === id) || album.places.some((p) => p.img === id);
}
function dropImage(id) {
  if (!id || imageInUse(id)) return;
  const p = imgPath(id);
  if (remote.has(p)) pending[p] = null;
  else delete pending[p];
}

// ---------------- sayfalar ----------------
$("#add-photos").addEventListener("change", async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  if (!files.length) return;
  toast(`${files.length} fotoğraf hazırlanıyor…`, 60000);
  let ok = 0;
  for (const f of files) {
    try {
      const im = await addImage(f);
      album.pages.push({ id: randomId(6), img: im.id, w: im.w, h: im.h, date: "", text: "", stickers: "" });
      ok++;
    } catch (err) {
      console.error(err);
      toast(`"${f.name}" açılamadı. iPhone'da Ayarlar > Kamera > Formatlar > "En Uyumlu" seçeneğini dene.`, 6000);
    }
  }
  if (ok) {
    renderPages();
    markDirty();
    toast(`${ok} sayfa eklendi. Bitince "Kaydet ve yayınla"ya bas.`);
  }
});

function renderPages() {
  const list = $("#page-list");
  list.innerHTML = "";
  if (!album.pages.length) {
    list.innerHTML = `<p class="muted" style="text-align:center">Henüz sayfa yok. Yukarıdan fotoğraf ekle 📷</p>`;
    return;
  }
  album.pages.forEach((p, i) => {
    const card = document.createElement("div");
    card.className = "card pcard";
    card.innerHTML = `
      <div class="pthumb">${p.img ? `<img alt="">` : "Fotoğraf yok"}<span class="no">${i + 1}</span></div>
      <div class="pfields">
        <label>Tarih <input type="date" data-f="date" value="${esc(p.date)}"></label>
        <label>Yazı <span class="counter"></span><textarea data-f="text" maxlength="120" rows="2" placeholder="O günü anlatan bir cümle (boş kalabilir)">${esc(p.text)}</textarea></label>
        <label>Çıkartma / emoji <input data-f="stickers" maxlength="16" value="${esc(p.stickers)}" placeholder="ör. 🥰✨"></label>
        <button type="button" class="emoji-toggle">😊 Emoji seç</button>
        <div class="emojis" hidden>${EMOJIS.map((e) => `<button type="button">${e}</button>`).join("")}<button type="button" data-clear title="Temizle">⌫</button></div>
      </div>
      <div class="pactions">
        <button type="button" data-a="up" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" data-a="down" ${i === album.pages.length - 1 ? "disabled" : ""}>↓</button>
        <label><input type="file" accept="image/*" hidden data-a="replace">🔁 Fotoğrafı değiştir</label>
        <button type="button" data-a="del" class="del">🗑 Sil</button>
      </div>`;
    if (p.img) imgUrl(p.img).then((u) => ($("img", card).src = u)).catch(() => ($(".pthumb", card).firstChild.replaceWith("⚠️")));
    const counter = $(".counter", card);
    const ta = $("textarea", card);
    const upd = () => (counter.textContent = `${ta.value.length}/120`);
    upd();
    card.querySelectorAll("[data-f]").forEach((inp) =>
      inp.addEventListener("input", () => {
        p[inp.dataset.f] = inp.value;
        if (inp === ta) upd();
        markDirty();
      })
    );
    $(".emoji-toggle", card).addEventListener("click", () => ($(".emojis", card).hidden = !$(".emojis", card).hidden));
    $(".emojis", card).addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const inp = $('[data-f="stickers"]', card);
      if (b.hasAttribute("data-clear")) inp.value = [...inp.value].slice(0, -1).join("").replace(/\uFE0F$/, "");
      else if (inp.value.length + b.textContent.length <= 16) inp.value += b.textContent;
      p.stickers = inp.value;
      markDirty();
    });
    card.querySelector('[data-a="up"]').onclick = () => { [album.pages[i - 1], album.pages[i]] = [album.pages[i], album.pages[i - 1]]; renderPages(); markDirty(); };
    card.querySelector('[data-a="down"]').onclick = () => { [album.pages[i + 1], album.pages[i]] = [album.pages[i], album.pages[i + 1]]; renderPages(); markDirty(); };
    card.querySelector('[data-a="del"]').onclick = () => {
      if (!confirm(`${i + 1}. sayfa silinsin mi?`)) return;
      album.pages.splice(i, 1);
      dropImage(p.img);
      renderPages(); renderPlaces(); markDirty();
    };
    card.querySelector('[data-a="replace"]').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const old = p.img;
        const im = await addImage(f);
        Object.assign(p, { img: im.id, w: im.w, h: im.h });
        dropImage(old);
        renderPages(); markDirty();
      } catch (err) { toast(err.message); }
    };
    list.append(card);
  });
}

// ---------------- ayarlar ----------------
function renderSettings() {
  const s = album.settings;
  const th = meta.theme || "pembe";
  const tr = document.querySelector(`input[name=theme][value=${th}]`);
  if (tr) tr.checked = true;
  $("#theme-preview").href = `./?tema=${th}`;
  $("#set-title").value = s.coverTitle ?? "S ♥ M";
  $("#set-sub").value = s.coverSubtitle ?? "";
  const [d, t] = (s.startDate || "").split("T");
  $("#set-date").value = d || "";
  $("#set-time").value = t || "";
  const type = s.song?.type || "none";
  document.querySelector(`input[name=song][value=${type}]`).checked = true;
  $("#song-file").hidden = type !== "file";
  $("#song-yt").hidden = type !== "youtube";
  $("#song-file-name").textContent = s.song?.type === "file" ? `Seçili: ${s.song.name || "ses dosyası"}` : "Henüz dosya seçilmedi.";
  $("#song-yt-url").value = s.song?.type === "youtube" ? `https://youtu.be/${s.song.videoId}` : "";
}

document.querySelectorAll("input[name=theme]").forEach((r) =>
  r.addEventListener("change", () => {
    meta.theme = r.value;
    album.settings.theme = r.value;
    pending[META_PATH] = new TextEncoder().encode(JSON.stringify(meta, null, 2));
    $("#theme-preview").href = `./?tema=${r.value}`;
    markDirty();
  })
);
$("#set-title").addEventListener("input", (e) => { album.settings.coverTitle = e.target.value; markDirty(); });
$("#set-sub").addEventListener("input", (e) => { album.settings.coverSubtitle = e.target.value; markDirty(); });
function setStart() {
  const d = $("#set-date").value, t = $("#set-time").value;
  album.settings.startDate = d ? (t ? `${d}T${t}` : d) : "";
  markDirty();
}
$("#set-date").addEventListener("input", setStart);
$("#set-time").addEventListener("input", setStart);

function dropSong() {
  const s = album.settings.song;
  if (s?.type === "file") {
    const p = mediaPath(s.id);
    if (remote.has(p)) pending[p] = null; else delete pending[p];
  }
}
document.querySelectorAll("input[name=song]").forEach((r) =>
  r.addEventListener("change", () => {
    const v = r.value;
    $("#song-file").hidden = v !== "file";
    $("#song-yt").hidden = v !== "youtube";
    if (v === "none") { dropSong(); album.settings.song = null; markDirty(); }
  })
);
$("#song-input").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (f.size > 15 * 1024 * 1024) return toast("Dosya 15 MB'tan büyük, daha küçük bir dosya seç.");
  dropSong();
  const id = randomId();
  pending[mediaPath(id)] = await encryptBytes(key, new Uint8Array(await f.arrayBuffer()));
  album.settings.song = { type: "file", id, mime: f.type || "audio/mpeg", name: f.name };
  $("#song-file-name").textContent = `Seçili: ${f.name}`;
  markDirty();
});
function ytId(url) {
  const m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/|music\.youtube\.com\/watch\?v=)([\w-]{11})/);
  return m ? m[1] : (/^[\w-]{11}$/.test(url.trim()) ? url.trim() : null);
}
$("#song-yt-url").addEventListener("change", (e) => {
  const id = ytId(e.target.value);
  if (!id) return toast("Bu bir YouTube linki gibi görünmüyor.");
  dropSong();
  album.settings.song = { type: "youtube", videoId: id };
  markDirty();
  toast("Şarkı ayarlandı 🎵");
});

$("#change-pw").addEventListener("click", async () => {
  const a = $("#new-pw1").value, b = $("#new-pw2").value, msg = $("#pw-msg");
  if (normalizePassword(a).length < 4) return (msg.textContent = "Yeni şifre en az 4 karakter olmalı.");
  if (a !== b) return (msg.textContent = "Şifreler aynı değil.");
  if (!confirm("Şifre değişsin mi? Eski şifre artık çalışmayacak.")) return;
  try {
    $("#change-pw").disabled = true;
    const newMeta = { v: 1, salt: newSalt(), iter: ITER, ...(meta.theme ? { theme: meta.theme } : {}) };
    const newKey = await deriveKey(a, newMeta.salt, newMeta.iter);
    const files = {};
    const paths = new Set();
    for (const p of album.pages) if (p.img) paths.add(imgPath(p.img));
    for (const p of album.places) if (p.img) paths.add(imgPath(p.img));
    if (album.settings.song?.type === "file") paths.add(mediaPath(album.settings.song.id));
    const missing = new Set(); // albümde kayıtlı ama depoda olmayan dosyalar
    let n = 0;
    for (const path of paths) {
      msg.textContent = `Yeniden şifreleniyor… ${++n}/${paths.size}`;
      const plain = pending[path] ? await decryptBytes(key, pending[path]) : await readDecrypted(path);
      if (!plain) { missing.add(path); continue; } // yalnızca 404: dosya zaten yok
      files[path] = await encryptBytes(newKey, plain);
    }
    for (const [p, v] of Object.entries(pending)) if (v === null) files[p] = null;
    files[META_PATH] = new TextEncoder().encode(JSON.stringify(newMeta, null, 2));
    files[ALBUM_PATH] = await encryptJSON(newKey, album);
    msg.textContent = "Kaydediliyor…";
    await store.commit(files, "Güncelleme");
    key = newKey; meta = newMeta; pending = {};
    for (const p of paths) if (!missing.has(p)) remote.add(p);
    urlCache.clear();
    markClean();
    $("#new-pw1").value = $("#new-pw2").value = "";
    const lost = [];
    album.pages.forEach((p, i) => { if (p.img && missing.has(imgPath(p.img))) lost.push(`${i + 1}. sayfanın fotoğrafı`); });
    album.places.forEach((p) => { if (p.img && missing.has(imgPath(p.img))) lost.push(`haritadaki "${p.title || "İsimsiz anı"}" fotoğrafı`); });
    if (album.settings.song?.type === "file" && missing.has(mediaPath(album.settings.song.id))) lost.push("şarkı dosyası");
    msg.textContent = "Şifre değişti ✓" + (lost.length ? ` Depoda bulunamayanlar (yeniden ekle): ${lost.join(", ")}.` : "");
  } catch (e) {
    msg.textContent = "Hata: " + e.message;
  } finally {
    $("#change-pw").disabled = false;
  }
});

// ---------------- harita ----------------
let emap = null;
let markers = [];
const heartIcon = () => L.divIcon({ className: "heart-pin", html: "❤️", iconSize: [28, 28], iconAnchor: [14, 26] });

function initEditorMap() {
  if (emap) { emap.invalidateSize(); return; }
  emap = L.map("emap");
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(emap);
  if (album.places.length) emap.fitBounds(album.places.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 13 });
  else emap.setView([39.0, 35.2], 5);
  emap.on("click", (e) => {
    album.places.push({ id: randomId(6), lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6), title: "", date: "", note: "", img: null });
    renderPlaces();
    markDirty();
    toast("Anı eklendi, aşağıdan adını yaz ✍️");
  });
  drawMarkers();
}

function drawMarkers() {
  if (!emap) return;
  markers.forEach((m) => m.remove());
  markers = album.places.map((p) => {
    const m = L.marker([p.lat, p.lng], { icon: heartIcon(), draggable: true }).addTo(emap);
    m.bindTooltip(p.title || "İsimsiz anı");
    m.on("dragend", () => {
      const ll = m.getLatLng();
      p.lat = +ll.lat.toFixed(6); p.lng = +ll.lng.toFixed(6);
      markDirty();
    });
    return m;
  });
}

$("#geo-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("#geo-q").value.trim();
  if (!q) return;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=tr&q=${encodeURIComponent(q)}`);
    const j = await r.json();
    if (!j.length) return toast("Bulunamadı");
    emap.setView([+j[0].lat, +j[0].lon], 15);
    toast("Şimdi tam yere dokun ❤️");
  } catch { toast("Arama yapılamadı"); }
});

function renderPlaces() {
  const list = $("#place-list");
  list.innerHTML = "";
  album.places.forEach((p, i) => {
    const card = document.createElement("div");
    card.className = "card placecard";
    const opts = album.pages
      .map((pg, j) => (pg.img ? `<option value="${esc(pg.img)}" ${pg.img === p.img ? "selected" : ""}>Sayfa ${j + 1}${pg.text ? " – " + esc(pg.text.slice(0, 30)) : ""}</option>` : ""))
      .join("");
    const orphan = p.img && !album.pages.some((pg) => pg.img === p.img);
    card.innerHTML = `
      <label class="full">Yer adı <input data-f="title" maxlength="40" value="${esc(p.title)}" placeholder="ör. İlk buluşmamız ☕"></label>
      <label>Tarih <input type="date" data-f="date" value="${esc(p.date)}"></label>
      <label>Fotoğraf <select data-f="img"><option value="">Yok</option>${opts}${orphan ? `<option value="${esc(p.img)}" selected>Yüklenen fotoğraf</option>` : ""}</select></label>
      <label class="full">Not <input data-f="note" maxlength="80" value="${esc(p.note)}" placeholder="İsteğe bağlı"></label>
      <div class="pactions">
        <button type="button" data-a="go">🔍 Haritada göster</button>
        <label><input type="file" accept="image/*" hidden data-a="upload">📷 Yeni fotoğraf</label>
        <button type="button" data-a="del" class="del">🗑 Sil</button>
      </div>`;
    card.querySelectorAll("[data-f]").forEach((inp) =>
      inp.addEventListener("input", () => {
        const old = p.img;
        p[inp.dataset.f] = inp.value || (inp.dataset.f === "img" ? null : "");
        if (inp.dataset.f === "img" && old !== p.img) {
          dropImage(old);
          renderPlaces(); // silinen fotoğraf listeden yeniden seçilemesin
        }
        if (inp.dataset.f === "title" && markers[i]) markers[i].setTooltipContent(p.title || "İsimsiz anı");
        markDirty();
      })
    );
    card.querySelector('[data-a="go"]').onclick = () => { emap.setView([p.lat, p.lng], 15); scrollTo({ top: 0, behavior: "smooth" }); };
    card.querySelector('[data-a="del"]').onclick = () => {
      if (!confirm("Bu anı haritadan silinsin mi?")) return;
      album.places.splice(i, 1);
      dropImage(p.img);
      renderPlaces(); markDirty();
    };
    card.querySelector('[data-a="upload"]').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const old = p.img;
        const im = await addImage(f);
        p.img = im.id;
        dropImage(old);
        renderPlaces(); markDirty();
      } catch (err) { toast(err.message); }
    };
    list.append(card);
  });
  drawMarkers();
}

// ---------------- sekmeler / kaydet ----------------
document.querySelectorAll(".tabs button").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("active", x === b));
    for (const t of ["pages", "settings", "places"]) $("#t-" + t).hidden = t !== b.dataset.tab;
    if (b.dataset.tab === "places") initEditorMap();
  })
);

function renderAll() {
  renderPages();
  renderSettings();
  renderPlaces();
}

$("#save").addEventListener("click", async () => {
  const btn = $("#save");
  btn.disabled = true;
  $("#save-state").textContent = "Kaydediliyor…";
  try {
    const files = { ...pending, [ALBUM_PATH]: await encryptJSON(key, album) };
    await store.commit(files, "Güncelleme");
    for (const [p, v] of Object.entries(pending)) v === null ? remote.delete(p) : remote.add(p);
    pending = {};
    markClean();
    toast(isLocal ? "Kaydedildi ✓" : "Kaydedildi ✓ Sitede 1-2 dakika içinde görünür.", 4000);
  } catch (e) {
    console.error(e);
    btn.disabled = false;
    $("#save-state").textContent = "Kaydedilemedi: " + e.message;
    $("#save-state").classList.add("dirty");
  }
});

start();
