/**
 * Local preview server for the built site.
 *
 * Serves `build/` with an SPA fallback and forwards a small allowlist of public,
 * read-only GET API requests to the production site. No cookies, auth headers,
 * or writes are forwarded. All other /api requests return JSON instead of the
 * SPA HTML shell.
 */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 3000;
const DEFAULT_BUILD_DIR = path.resolve(__dirname, '..', 'build');
const UPSTREAM_ORIGIN = 'https://domelian.com';
const UPSTREAM_TIMEOUT_MS = 10000;

const PUBLIC_GET_PATHS = new Set([
  '/api/reading-list',
  '/api/bookshelf',
  '/api/comments/counts',
]);
const PUBLIC_COMMENT_PATH = /^\/api\/comments\/[^/]+$/;

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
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
  '.otf': 'font/otf',
  '.webmanifest': 'application/manifest+json',
  '.pdf': 'application/pdf',
};

function isAllowedPublicGet(pathname) {
  return PUBLIC_GET_PATHS.has(pathname) || PUBLIC_COMMENT_PATH.test(pathname);
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  if (res.writableEnded) {
    return;
  }

  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function failUpstream(res) {
  if (res.writableEnded) {
    return;
  }

  if (res.headersSent) {
    res.destroy();
    return;
  }

  sendJson(res, 502, { error: 'The read-only preview API is temporarily unavailable.' });
}

function forwardPublicApiRequest(req, res, pathname, search) {
  const target = new URL(`${pathname}${search}`, UPSTREAM_ORIGIN);

  const upstreamRequest = https.get(target, {
    timeout: UPSTREAM_TIMEOUT_MS,
    headers: {
      accept: 'application/json',
    },
  }, (upstreamResponse) => {
    const chunks = [];

    upstreamResponse.on('data', (chunk) => chunks.push(chunk));
    upstreamResponse.on('error', () => failUpstream(res));
    upstreamResponse.on('end', () => {
      const contentType = String(upstreamResponse.headers['content-type'] || '');

      if (!contentType.includes('application/json')) {
        failUpstream(res);
        return;
      }

      if (res.writableEnded) {
        return;
      }

      res.writeHead(upstreamResponse.statusCode || 502, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end(Buffer.concat(chunks));
    });
  });

  upstreamRequest.on('timeout', () => {
    upstreamRequest.destroy(new Error('Upstream request timed out.'));
  });
  upstreamRequest.on('error', () => failUpstream(res));
}

function resolveStaticPath(buildDir, pathname) {
  let decodedPath;

  try {
    decodedPath = decodeURIComponent(pathname);
  } catch (error) {
    return null;
  }

  if (decodedPath.includes('\0') || decodedPath.split('/').includes('..')) {
    return null;
  }

  const resolvedBuildDir = path.resolve(buildDir);
  const relativePath = decodedPath.replace(/^\/+/, '');
  const resolvedPath = path.resolve(resolvedBuildDir, relativePath || 'index.html');

  if (resolvedPath !== resolvedBuildDir && !resolvedPath.startsWith(`${resolvedBuildDir}${path.sep}`)) {
    return null;
  }

  return resolvedPath;
}

function sendFile(req, res, filePath, statusCode = 200) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    const extension = path.extname(filePath).toLowerCase();

    res.writeHead(statusCode, {
      'content-type': CONTENT_TYPES[extension] || 'application/octet-stream',
      'cache-control': extension === '.html' ? 'no-cache' : 'public, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
      'content-length': data.length,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    res.end(data);
  });
}

function handleApiRequest(req, res, pathname, search, forwardRequest) {
  if (!isAllowedPublicGet(pathname)) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' }, { allow: 'GET' });
    return;
  }

  forwardRequest(req, res, pathname, search);
}

function handleStaticRequest(req, res, pathname, buildDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed' }, { allow: 'GET, HEAD' });
    return;
  }

  const filePath = resolveStaticPath(buildDir, pathname);

  if (!filePath) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (!statError && stats.isFile()) {
      sendFile(req, res, filePath, 200);
      return;
    }

    if (statError && statError.code !== 'ENOENT' && statError.code !== 'ENOTDIR') {
      sendJson(res, 500, { error: 'Internal server error' });
      return;
    }

    if (path.extname(pathname)) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    // Prerendered routes are directories with their own index.html. The SPA fallback
    // only applies to non-API routes that were not handled above.
    const routeIndex = path.join(filePath, 'index.html');
    fs.access(routeIndex, (accessError) => {
      sendFile(req, res, accessError ? path.join(buildDir, 'index.html') : routeIndex, 200);
    });
  });
}

function createRequestHandler({ buildDir, forwardRequest }) {
  return (req, res) => {
    let requestUrl;

    try {
      requestUrl = new URL(req.url || '/', 'http://localhost');
    } catch (error) {
      sendJson(res, 400, { error: 'Bad request' });
      return;
    }

    const { pathname, search } = requestUrl;

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      handleApiRequest(req, res, pathname, search, forwardRequest);
      return;
    }

    handleStaticRequest(req, res, pathname, buildDir);
  };
}

function createPreviewServer({
  buildDir = DEFAULT_BUILD_DIR,
  forwardRequest = forwardPublicApiRequest,
} = {}) {
  return http.createServer(createRequestHandler({
    buildDir: path.resolve(buildDir),
    forwardRequest,
  }));
}

function startPreviewServer({
  port = Number(process.env.PORT) || DEFAULT_PORT,
  host = DEFAULT_HOST,
  buildDir = DEFAULT_BUILD_DIR,
} = {}) {
  const resolvedBuildDir = path.resolve(buildDir);

  if (!fs.existsSync(path.join(resolvedBuildDir, 'index.html'))) {
    throw new Error(`Build not found at ${resolvedBuildDir}. Run "npm run build" first.`);
  }

  const server = createPreviewServer({ buildDir: resolvedBuildDir });

  server.on('error', (error) => {
    console.error(`[preview] Failed to start: ${error.message}`);
    process.exitCode = 1;
  });

  server.listen(port, host, () => {
    const address = server.address();
    const actualPort = address && typeof address === 'object' ? address.port : port;

    console.log(`[preview] Static build: ${resolvedBuildDir}`);
    console.log(`[preview] Local: http://${host}:${actualPort}`);
    console.log('[preview] Public read-only API proxy (GET only): /api/reading-list, /api/bookshelf, /api/comments/counts, /api/comments/:slug');
    console.log(`[preview] Upstream: ${UPSTREAM_ORIGIN} (no cookies, auth headers, or write requests are forwarded)`);
    console.log('[preview] Other /api requests return JSON 404/405. Press Ctrl+C to stop.');
  });

  return server;
}

if (require.main === module) {
  try {
    startPreviewServer();
  } catch (error) {
    console.error(`[preview] ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = {
  CONTENT_TYPES,
  PUBLIC_GET_PATHS,
  createPreviewServer,
  createRequestHandler,
  isAllowedPublicGet,
  resolveStaticPath,
  startPreviewServer,
};
