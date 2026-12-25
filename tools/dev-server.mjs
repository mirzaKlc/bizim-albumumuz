// Yerel deneme sunucusu: node tools/dev-server.mjs  ->  http://localhost:8080
// Düzenleyici burada GitHub yerine dosyaları doğrudan bu klasöre yazar.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT || 8080);
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png",
  ".svg": "image/svg+xml", ".bin": "application/octet-stream",
};

function safe(rel) {
  const p = path.resolve(root, "." + path.sep + rel);
  if (!p.startsWith(root + path.sep)) throw new Error("geçersiz yol");
  return p;
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (req.method === "POST" && url.pathname === "/__dev/commit") {
      let body = "";
      for await (const c of req) body += c;
      const { files } = JSON.parse(body);
      for (const [rel, b64] of Object.entries(files)) {
        if (!rel.startsWith("data/")) throw new Error("sadece data/ yazılabilir");
        const p = safe(rel);
        if (b64 === null) await fs.rm(p, { force: true });
        else { await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, Buffer.from(b64, "base64")); }
      }
      res.writeHead(200).end("ok");
      return;
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const p = safe(rel.slice(1));
    const data = await fs.readFile(p);
    res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream", "Cache-Control": "no-cache" }).end(data);
  } catch (e) {
    res.writeHead(e.code === "ENOENT" ? 404 : 500).end(String(e.message));
  }
}).listen(port, () => console.log(`Albüm: http://localhost:${port}/   Düzenleyici: http://localhost:${port}/editor.html`));
