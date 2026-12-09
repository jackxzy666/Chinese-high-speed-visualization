import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = fs.realpathSync(path.resolve(__dirname));
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".bin": "application/octet-stream",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
};

const COMPRESSIBLE_EXTS = new Set([
  ".html",
  ".css",
  ".js",
  ".mjs",
  ".json",
  ".svg",
  ".glb",
  ".gltf",
  ".wasm",
  ".task",
]);

const MIN_COMPRESS_BYTES = 1024;

let cachedImportMapMtime = -1;
let cachedImportMapHash = "";

function getImportMapHash(htmlPath, mtimeMs) {
  if (mtimeMs === cachedImportMapMtime && cachedImportMapHash) {
    return cachedImportMapHash;
  }
  try {
    const content = fs.readFileSync(htmlPath, "utf8");
    const match = content.match(/<script\s+type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i);
    if (match) {
      cachedImportMapHash = crypto.createHash("sha256").update(match[1], "utf8").digest("base64");
      cachedImportMapMtime = mtimeMs;
      return cachedImportMapHash;
    }
  } catch {
    // Ignore read errors and fall back to strict 'self' policy
  }
  return "";
}

function buildHtmlCsp(importMapHash) {
  const hashToken = importMapHash ? `'sha256-${importMapHash}' ` : "";
  return [
    "default-src 'self'",
    `script-src 'self' ${hashToken}'wasm-unsafe-eval' blob:`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "connect-src 'self' https://www.yupiao.info blob: data:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
}

function baseSecurityHeaders(ext, targetPath, mtimeMs) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
  };
  if (ext === ".html") {
    const hash = getImportMapHash(targetPath, mtimeMs);
    headers["Content-Security-Policy"] = buildHtmlCsp(hash);
  }
  return headers;
}

function isWithinRoot(candidatePath) {
  return candidatePath === ROOT_DIR || candidatePath.startsWith(ROOT_DIR + path.sep);
}

function hasHiddenSegment(relPath) {
  return relPath.split(/[\\/]+/).some((seg) => seg.startsWith("."));
}

function negotiateEncoding(req, ext, totalSize) {
  if (req.method === "HEAD") return null;
  if (totalSize < MIN_COMPRESS_BYTES || !COMPRESSIBLE_EXTS.has(ext)) return null;
  const raw = String(req.headers["accept-encoding"] || "").toLowerCase();
  if (/\bbr\b/.test(raw)) return "br";
  if (/\bgzip\b/.test(raw)) return "gzip";
  return null;
}

function matchesEtag(ifNoneMatch, etag) {
  if (!ifNoneMatch) return false;
  if (ifNoneMatch.trim() === "*") return true;
  const clean = (s) => s.trim().replace(/^W\//, "");
  const target = clean(etag);
  return ifNoneMatch.split(",").some((token) => clean(token) === target);
}

function sendError(res, status, message, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(message);
}

const server = http.createServer((req, res) => {
  const method = (req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    sendError(res, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
    return;
  }

  const rawUrl = req.url || "/";
  const qIdx = rawUrl.indexOf("?");
  const rawPath = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
  const rawQuery = qIdx >= 0 ? rawUrl.slice(qIdx + 1) : "";

  let urlPath;
  try {
    urlPath = decodeURIComponent(rawPath);
  } catch {
    sendError(res, 400, "Bad Request");
    return;
  }

  if (urlPath.includes("\0")) {
    sendError(res, 400, "Bad Request");
    return;
  }

  const rel =
    urlPath === "/"
      ? "index.html"
      : urlPath === "/favicon.ico"
        ? "public/images/favicon.svg"
        : urlPath.replace(/^\/+/, "");
  if (hasHiddenSegment(rel)) {
    sendError(res, 403, "Forbidden");
    return;
  }

  const filePath = path.resolve(ROOT_DIR, rel);
  if (!isWithinRoot(filePath)) {
    sendError(res, 403, "Forbidden");
    return;
  }

  fs.stat(filePath, (statErr, stat) => {
    if (statErr) {
      sendError(res, 404, "Not Found");
      return;
    }

    const candidateTarget = stat.isDirectory() ? path.join(filePath, "index.html") : filePath;
    fs.realpath(candidateTarget, (rpErr, realTarget) => {
      if (rpErr || !isWithinRoot(realTarget)) {
        sendError(res, rpErr ? 404 : 403, rpErr ? "Not Found" : "Forbidden");
        return;
      }

      fs.stat(realTarget, (tErr, tStat) => {
        if (tErr || !tStat.isFile()) {
          sendError(res, 404, "Not Found");
          return;
        }

        const ext = path.extname(realTarget).toLowerCase();
        const contentType = MIME[ext] || "application/octet-stream";
        const isImmutableAsset =
          urlPath.includes("/public/vendor/") ||
          urlPath.includes("/public/fonts/") ||
          urlPath.includes("/public/models/") ||
          (ext !== ".html" && /(?:^|&)v=[a-zA-Z0-9._-]+/.test(rawQuery));
        const cacheControl = isImmutableAsset
          ? "public, max-age=31536000, immutable"
          : "no-cache";
        const totalSize = tStat.size;
        const etag = `W/"${totalSize.toString(16)}-${Math.trunc(tStat.mtimeMs).toString(16)}"`;
        const secHeaders = baseSecurityHeaders(ext, realTarget, tStat.mtimeMs);
        const varyHeader = COMPRESSIBLE_EXTS.has(ext) ? { Vary: "Accept-Encoding" } : {};

        if (!req.headers.range && matchesEtag(req.headers["if-none-match"], etag)) {
          res.writeHead(304, {
            ETag: etag,
            "Cache-Control": cacheControl,
            ...varyHeader,
            ...secHeaders,
          });
          res.end();
          return;
        }

        const rangeHeader = req.headers.range;
        if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
          const [startStr, endStr] = rangeHeader.replace(/^bytes=/, "").split("-");
          const start = startStr ? parseInt(startStr, 10) : 0;
          const end = endStr ? Math.min(totalSize - 1, parseInt(endStr, 10)) : totalSize - 1;
          if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
            res.writeHead(416, { "Content-Range": `bytes */${totalSize}`, ...secHeaders });
            res.end();
            return;
          }
          res.writeHead(206, {
            "Content-Range": `bytes ${start}-${end}/${totalSize}`,
            "Accept-Ranges": "bytes",
            "Content-Length": end - start + 1,
            "Content-Type": contentType,
            "Cache-Control": cacheControl,
            ETag: etag,
            ...secHeaders,
          });
          if (method === "HEAD") {
            res.end();
            return;
          }
          const rangeStream = fs.createReadStream(realTarget, { start, end });
          rangeStream.on("error", () => res.destroy());
          res.on("close", () => rangeStream.destroy());
          rangeStream.pipe(res);
          return;
        }

        const encoding = negotiateEncoding(req, ext, totalSize);
        const headers = {
          "Content-Type": contentType,
          "Accept-Ranges": "bytes",
          "Cache-Control": cacheControl,
          ETag: etag,
          ...varyHeader,
          ...secHeaders,
        };

        if (encoding) {
          headers["Content-Encoding"] = encoding;
          res.writeHead(200, headers);
          const src = fs.createReadStream(realTarget);
          const compressor =
            encoding === "br"
              ? zlib.createBrotliCompress({
                  params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
                })
              : zlib.createGzip({ level: 6 });
          src.on("error", () => res.destroy());
          compressor.on("error", () => res.destroy());
          res.on("close", () => {
            src.destroy();
            compressor.destroy();
          });
          src.pipe(compressor).pipe(res);
          return;
        }

        headers["Content-Length"] = totalSize;
        res.writeHead(200, headers);
        if (method === "HEAD") {
          res.end();
          return;
        }
        const stream = fs.createReadStream(realTarget);
        stream.on("error", () => res.destroy());
        res.on("close", () => stream.destroy());
        stream.pipe(res);
      });
    });
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`HSR Network Telemetry running at http://127.0.0.1:${PORT}`);
});
