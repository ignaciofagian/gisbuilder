import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { extname, join, normalize, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.pbf': 'application/x-protobuf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

export function contentType(path: string): string {
  return TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Resolves a URL path inside `root`, or `undefined` when it would leave it
 * (`..`, backslashes, NUL bytes) or cannot be decoded.
 */
export function resolveInside(root: string, urlPath: string): string | undefined {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return undefined;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return undefined;
  if (decoded.split('/').includes('..')) return undefined;
  const base = normalize(root);
  const full = join(base, normalize(decoded).replace(/^[/\\]+/, ''));
  const prefix = base.endsWith(sep) ? base : base + sep;
  return full === base || full.startsWith(prefix) ? full : undefined;
}

/**
 * Sends a file from `root`. Fingerprinted build assets (`assets/`) are cached
 * for a year; everything else is revalidated. Returns false when there is no
 * such file, so the caller can answer 404.
 */
export async function sendFile(
  response: ServerResponse,
  root: string,
  urlPath: string,
  method = 'GET',
): Promise<boolean> {
  const path = resolveInside(root, urlPath);
  if (!path) return false;
  let size: number;
  try {
    const info = await stat(path);
    if (!info.isFile()) return false;
    size = info.size;
  } catch {
    return false;
  }
  response.statusCode = 200;
  response.setHeader('Content-Type', contentType(path));
  response.setHeader('Content-Length', size);
  response.setHeader(
    'Cache-Control',
    /(^|\/)assets\//.test(urlPath) ? 'public, max-age=31536000, immutable' : 'no-cache',
  );
  if (method === 'HEAD') {
    response.end();
    return true;
  }
  try {
    // pipeline destroys the file stream when the client goes away; pipe() would keep it open.
    await pipeline(createReadStream(path), response);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
  }
  return true;
}
