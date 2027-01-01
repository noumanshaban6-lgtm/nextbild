/* Minimal static preview server for the NEXUS site.
   Windows-first: binds 127.0.0.1 only, no dependencies.
   Usage: node preview-server.mjs [port] */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const port = Number(process.argv[2] || 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    const requested = decodeURIComponent(url.pathname);
    const candidate = resolve(join(root, normalize(requested === "/" ? "/index.html" : requested)));

    if (!candidate.startsWith(root)) {
      res.writeHead(403).end("Forbidden");
      return;
    }

    const info = await stat(candidate).catch(() => null);
    if (!info || !info.isFile()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
      return;
    }

    const body = await readFile(candidate);
    res.writeHead(200, {
      "content-type": TYPES[extname(candidate).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store",
      "content-length": body.length
    });
    res.end(body);
  } catch (err) {
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end(String(err));
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`NEXUS site preview: http://127.0.0.1:${port}`);
});
