#!/usr/bin/env node
// Zero-dependency static dev server for Skill Grill (serves public/).

import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
};

function hasDotSegment(relPath) {
  return relPath
    .split(/[\\/]+/)
    .some((segment) => segment.length > 0 && segment.startsWith('.'));
}

function isInsideRoot(rootReal, targetReal) {
  return targetReal === rootReal || targetReal.startsWith(`${rootReal}${path.sep}`);
}

function resolveSafeRequest(urlPath, publicDir = PUBLIC_DIR) {
  const rawUrl = String(urlPath || '/');
  const qIdx = rawUrl.indexOf('?');
  const rawPathname = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
  const rawQuery = qIdx >= 0 ? rawUrl.slice(qIdx) : '';
  const decoded = decodeURIComponent(rawPathname);
  if (decoded.includes('\0') || decoded.includes('\\')) {
    return null;
  }

  let rootReal;
  try {
    rootReal = realpathSync(publicDir);
  } catch {
    return null;
  }

  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  if (!rel || hasDotSegment(rel)) {
    return null;
  }

  const candidate = path.resolve(rootReal, rel);
  if (!isInsideRoot(rootReal, candidate)) {
    return null;
  }

  let resolvedTarget = candidate;
  let needsTrailingSlashRedirect = false;
  try {
    if (!existsSync(resolvedTarget)) return null;
    if (statSync(resolvedTarget).isDirectory()) {
      if (rawPathname !== '/' && !rawPathname.endsWith('/')) {
        needsTrailingSlashRedirect = true;
      }
      resolvedTarget = path.join(resolvedTarget, 'index.html');
      if (!existsSync(resolvedTarget)) return null;
    }
    const realFile = realpathSync(resolvedTarget);
    if (!isInsideRoot(rootReal, realFile)) {
      return null;
    }
    const relReal = path.relative(rootReal, realFile);
    if (!relReal || hasDotSegment(relReal)) {
      return null;
    }
    if (!statSync(realFile).isFile()) return null;
    if (needsTrailingSlashRedirect) {
      const canonicalDir = `/${rel.replace(/\/+$/, '')}/`;
      return { filePath: realFile, redirectLocation: `${canonicalDir}${rawQuery}` };
    }
    return { filePath: realFile, redirectLocation: null };
  } catch {
    return null;
  }
}

export function resolveSafeFilePath(urlPath, publicDir = PUBLIC_DIR) {
  const resolved = resolveSafeRequest(urlPath, publicDir);
  return resolved ? resolved.filePath : null;
}

export function createDevServer({ publicDir = PUBLIC_DIR } = {}) {
  return http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('Method Not Allowed');
      return;
    }

    let resolved;
    try {
      resolved = resolveSafeRequest(req.url, publicDir);
    } catch {
      res.writeHead(400, {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('Bad Request');
      return;
    }

    if (!resolved) {
      res.writeHead(404, {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('Not Found');
      return;
    }

    if (resolved.redirectLocation) {
      res.writeHead(301, {
        ...SECURITY_HEADERS,
        Location: resolved.redirectLocation,
        'Cache-Control': 'no-cache',
      });
      res.end();
      return;
    }

    const filePath = resolved.filePath;

    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    };

    if (req.method === 'HEAD') {
      res.writeHead(200, headers);
      res.end();
      return;
    }

    const stream = createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/plain; charset=utf-8',
        });
        res.end('Internal Server Error');
      } else {
        res.destroy();
      }
    });
    stream.on('open', () => {
      if (!res.headersSent) {
        res.writeHead(200, headers);
      }
      stream.pipe(res);
    });
  });
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const server = createDevServer({ publicDir: PUBLIC_DIR });
  server.listen(PORT, HOST, () => {
    console.log(`Skill Grill dev server running at http://${HOST}:${PORT}/`);
  });
}
