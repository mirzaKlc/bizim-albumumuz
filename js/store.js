// Veri dosyaları:
//   data/meta.json   -> { v, salt, iter }  (gizli bilgi yok)
//   data/album.bin   -> şifreli albüm (ayarlar, sayfalar, yerler)
//   data/img/<id>.bin, data/media/<id>.bin -> şifreli fotoğraf / şarkı
import { bytesToB64 } from "./crypto.js";

export const META_PATH = "data/meta.json";
export const ALBUM_PATH = "data/album.bin";
export const imgPath = (id) => `data/img/${id}.bin`;
export const mediaPath = (id) => `data/media/${id}.bin`;

// ---- Okuma (site ve editör): yayınlanmış dosyaları göreli adresle oku ----
export async function fetchBytes(path, { fresh = false } = {}) {
  const url = fresh ? `${path}?v=${Date.now()}` : path;
  const r = await fetch(url, { cache: fresh ? "no-store" : "default" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

export async function fetchMeta() {
  const b = await fetchBytes(META_PATH, { fresh: true });
  return b ? JSON.parse(new TextDecoder().decode(b)) : null;
}

export function emptyAlbum() {
  return {
    v: 1,
    settings: {
      coverTitle: "S ♥ M",
      coverSubtitle: "Bizim albümümüz",
      startDate: "",
      song: null,
    },
    pages: [],
    places: [],
  };
}

// ---- Yazma (sadece editör) ----

// Yerel deneme sunucusu (tools/dev-server.mjs)
export class DevStore {
  get label() { return "yerel deneme sunucusu"; }
  async readFile(path) { return fetchBytes(path, { fresh: true }); }
  async commit(files, message) {
    const body = {};
    for (const [p, v] of Object.entries(files)) body[p] = v === null ? null : bytesToB64(v);
    const r = await fetch("/__dev/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, files: body }),
    });
    if (!r.ok) throw new Error("Kaydedilemedi: " + (await r.text()));
  }
}

// GitHub deposuna tek bir commit ile yazar (Git Data API).
export class GitHubStore {
  constructor(owner, repo, token) {
    this.owner = owner;
    this.repo = repo;
    this.token = token;
    this.branch = null;
  }
  get label() { return `github.com/${this.owner}/${this.repo}`; }

  async api(path, opts = {}) {
    const r = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}${path}`, {
      ...opts,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: opts.accept || "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (opts.allow404 && r.status === 404) return null;
    if (!r.ok) {
      let msg = "";
      try { msg = (await r.json()).message; } catch {}
      if (r.status === 401) msg = "Token geçersiz ya da süresi dolmuş";
      if (r.status === 403 || r.status === 404) msg = (msg || "") + " (token'ın bu depoya 'Contents: Read and write' izni olmalı)";
      throw new Error(`GitHub ${r.status}: ${msg}`);
    }
    return opts.raw ? new Uint8Array(await r.arrayBuffer()) : r.json();
  }

  async getBranch() {
    if (!this.branch) this.branch = (await this.api("")).default_branch;
    return this.branch;
  }

  async check() {
    const info = await this.api("");
    if (!info.permissions || !info.permissions.push) throw new Error("Token'ın bu depoya yazma izni yok");
    this.branch = info.default_branch;
  }

  async readFile(path) {
    const branch = await this.getBranch();
    return this.api(`/contents/${path}?ref=${encodeURIComponent(branch)}`, {
      accept: "application/vnd.github.raw",
      raw: true,
      allow404: true,
    });
  }

  async commit(files, message) {
    const branch = await this.getBranch();
    const ref = await this.api(`/git/ref/heads/${encodeURIComponent(branch)}`);
    const parent = ref.object.sha;
    const parentCommit = await this.api(`/git/commits/${parent}`);
    // Depoda olmayan bir dosyayı silmek istersek GitHub 422 (BadObjectState) verir; onları atla.
    let existing = null;
    if (Object.values(files).includes(null)) {
      const cur = await this.api(`/git/trees/${parentCommit.tree.sha}?recursive=1`);
      if (!cur.truncated) existing = new Set(cur.tree.map((t) => t.path));
    }
    const tree = [];
    for (const [path, data] of Object.entries(files)) {
      if (data === null) {
        if (existing && !existing.has(path)) continue;
        tree.push({ path, mode: "100644", type: "blob", sha: null });
      } else {
        const blob = await this.api("/git/blobs", {
          method: "POST",
          body: JSON.stringify({ content: bytesToB64(data), encoding: "base64" }),
        });
        tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      }
    }
    const newTree = await this.api("/git/trees", {
      method: "POST",
      body: JSON.stringify({ base_tree: parentCommit.tree.sha, tree }),
    });
    const commit = await this.api("/git/commits", {
      method: "POST",
      body: JSON.stringify({ message, tree: newTree.sha, parents: [parent] }),
    });
    await this.api(`/git/refs/heads/${encodeURIComponent(branch)}`, {
      method: "PATCH",
      body: JSON.stringify({ sha: commit.sha }),
    });
  }
}
