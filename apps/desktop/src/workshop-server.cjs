'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function resolveSafePath(rootDir, rawUrl) {
  const rawPath = String(rawUrl || '/').split('?')[0].split('#')[0] || '/';
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { ok: false, status: 400 };
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    return { ok: false, status: 403 };
  }
  const normalized = decoded === '/' ? '/index.html' : decoded;
  const rel = normalized.replace(/^\/+/, '');
  const resolved = path.resolve(rootDir, rel);
  if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) {
    return { ok: false, status: 403 };
  }
  return { ok: true, filePath: resolved };
}

/**
 * Start a loopback-only (127.0.0.1:0) static file server for the embedded offline workshop.
 * Rejects path traversal and symlinks escaping rootDir.
 */
function startWorkshopServer(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const realRoot = fs.existsSync(resolvedRoot) ? fs.realpathSync(resolvedRoot) : resolvedRoot;

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }
      const safe = resolveSafePath(realRoot, req.url);
      if (!safe.ok) {
        res.writeHead(safe.status, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(safe.status === 403 ? 'Forbidden' : 'Bad Request');
        return;
      }
      if (!fs.existsSync(safe.filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      let realTarget;
      try {
        realTarget = fs.realpathSync(safe.filePath);
        if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }
        if (fs.statSync(realTarget).isDirectory()) {
          const indexFile = path.join(realTarget, 'index.html');
          if (!fs.existsSync(indexFile)) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not Found');
            return;
          }
          realTarget = fs.realpathSync(indexFile);
          if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Forbidden');
            return;
          }
        }
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(realTarget).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(realTarget);
      stream.on('error', () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      stream.pipe(res);
    });

    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      const addr = server.address();
      const port = addr.port;
      resolve({
        server,
        port,
        url: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            if (!server.listening) return done();
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

module.exports = { startWorkshopServer, MIME_TYPES };
