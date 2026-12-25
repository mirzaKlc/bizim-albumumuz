// Şifreleme: parola -> PBKDF2-SHA256 -> AES-GCM 256.
// Her dosya: [12 bayt IV][şifreli veri + 16 bayt doğrulama etiketi]
// Parola yanlışsa çözme hatası verir; içerik parolasız okunamaz.

const te = new TextEncoder();
const td = new TextDecoder();

export function bytesToB64(bytes) {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  }
  return btoa(s);
}

export function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomId(n = 8) {
  return [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newSalt() {
  return bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
}

export function normalizePassword(pw) {
  return pw.normalize("NFC").trim();
}

export async function deriveKey(password, saltB64, iterations) {
  const base = await crypto.subtle.importKey("raw", te.encode(normalizePassword(password)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: b64ToBytes(saltB64), iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptBytes(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0);
  out.set(ct, 12);
  return out;
}

export async function decryptBytes(key, data) {
  const u = new Uint8Array(data);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, key, u.subarray(12));
  return new Uint8Array(pt);
}

export async function encryptJSON(key, obj) {
  return encryptBytes(key, te.encode(JSON.stringify(obj)));
}

export async function decryptJSON(key, data) {
  return JSON.parse(td.decode(await decryptBytes(key, data)));
}
