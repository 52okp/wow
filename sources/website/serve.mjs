import { createServer } from 'node:http';
import { open } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { pageUrl } from './src/data/routes.mjs';

const siteRoot = resolve(process.env.WOW_PORTAL_PREVIEW_DIR ?? fileURLToPath(new URL('./dist/', import.meta.url)));
const port = Number(process.env.PORT ?? 4173);
const auctionPath = pageUrl('auction');
const oldAuctionLink = /href="(?:https:\/\/ah\.52okp\.com\/|\/auction\/)"/g;
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  png: 'image/png',
  svg: 'image/svg+xml',
  xml: 'application/xml; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  wasm: 'application/wasm',
  pf_index: 'application/octet-stream',
  pf_meta: 'application/octet-stream',
  pf_fragment: 'application/octet-stream',
  pf_filter: 'application/octet-stream',
  pagefind: 'application/octet-stream',
};

const compress = promisify(gzip);
const compressible = new Set(['html', 'css', 'js', 'json']);

function acceptsGzip(value = '') {
  const encodings = value.toLowerCase().split(',').map(token => token.trim().split(/\s*;\s*/));
  const match = encodings.find(([encoding]) => encoding === 'gzip')
    ?? encodings.find(([encoding]) => encoding === '*');
  if (!match) return false;
  const quality = match.find(parameter => parameter.startsWith('q='));
  return !quality || Number(quality.slice(2)) > 0;
}

function cacheControl(inside) {
  const asset = inside.replaceAll('\\', '/');
  if (/^data\/talents\/[\d.]+\/[a-z]+\.[\da-f]{16}\.json$/.test(asset)) {
    return 'public, max-age=31536000, immutable';
  }
  if (asset.startsWith('assets/')) return 'public, max-age=31536000, immutable';
  if (/^icons\/\d+\.(?:jpg|webp)$/.test(asset)) return 'public, max-age=86400';
  return 'no-cache';
}

async function serve(request, response) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  let pathname, search;
  try {
    const url = new URL(request.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
    search = url.search;
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (['/ah', '/auction.html', '/auction', '/auction/'].includes(pathname)) {
    response.writeHead(308, { Location: auctionPath + search }).end();
    return;
  }

  const filePath = pathname.endsWith('/') ? pathname + 'index.html' : extname(pathname) ? pathname : pathname + '/index.html';
  const requested = resolve(siteRoot, '.' + filePath);
  const inside = relative(siteRoot, requested);
  const extension = requested.split('.').at(-1).toLowerCase();
  if (inside.startsWith('..') || isAbsolute(inside) || /[:\x00-\x1f]/.test(inside) || !types[extension]) {
    response.writeHead(404).end();
    return;
  }

  let file;
  try {
    file = await open(requested);
    const stat = await file.stat();
    if (!stat.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const mayCompress = compressible.has(extension) && stat.size >= 1024;
    const encoded = mayCompress && acceptsGzip(request.headers['accept-encoding']);
    // Older static preview pages may predate the auction move.
    const rewriteAuction = extension === 'html';
    const previewTag = rewriteAuction ? '-ah-path' : '';
    const tag = 'W/"' + stat.size.toString(16) + '-' + stat.mtimeMs.toString(16) + previewTag + '"';
    const headers = {
      'Content-Type': types[extension],
      'Cache-Control': cacheControl(inside),
      'X-Content-Type-Options': 'nosniff',
      ETag: tag,
    };
    if (mayCompress) headers.Vary = 'Accept-Encoding';

    const validators = (request.headers['if-none-match'] ?? '').split(',').map(value => value.trim());
    if (validators.includes(tag) || validators.includes(tag.slice(2)) || validators.includes('*')) {
      response.writeHead(304, headers).end();
      return;
    }

    if (encoded) headers['Content-Encoding'] = 'gzip';
    if (request.method === 'HEAD') {
      if (!encoded && !rewriteAuction) headers['Content-Length'] = stat.size;
      response.writeHead(200, headers).end();
      return;
    }

    const fileContents = await file.readFile();
    const contents = rewriteAuction
      ? fileContents.toString('utf8').replaceAll(oldAuctionLink, 'href="' + auctionPath + '"')
      : fileContents;
    const body = encoded ? await compress(contents) : contents;
    headers['Content-Length'] = Buffer.byteLength(body);
    response.writeHead(200, headers).end(body);
  } catch {
    response.writeHead(404).end();
  } finally {
    await file?.close();
  }
}

const server = createServer(serve);
server.listen(port, '127.0.0.1', () => {
  console.log('Local http://127.0.0.1:' + server.address().port);
});
