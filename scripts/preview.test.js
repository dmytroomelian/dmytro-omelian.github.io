const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const {
  createPreviewServer,
  isAllowedPublicGet,
  resolveStaticPath,
} = require('./preview');

function request(server, requestPath, { method = 'GET' } = {}) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: requestPath,
      method,
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });

    req.on('error', reject);
    req.end();
  });
}

test('allows only the public read-only endpoints', () => {
  assert.equal(isAllowedPublicGet('/api/reading-list'), true);
  assert.equal(isAllowedPublicGet('/api/bookshelf'), true);
  assert.equal(isAllowedPublicGet('/api/comments/counts'), true);
  assert.equal(isAllowedPublicGet('/api/comments/hello'), true);
  assert.equal(isAllowedPublicGet('/api/admin/reading-list'), false);
  assert.equal(isAllowedPublicGet('/api/questions'), false);
  assert.equal(isAllowedPublicGet('/api/comments'), false);
});

test('rejects path traversal outside the build directory', () => {
  const buildDir = path.resolve('/tmp/preview-build');

  assert.equal(resolveStaticPath(buildDir, '/../package.json'), null);
  assert.equal(resolveStaticPath(buildDir, '/%2e%2e/package.json'), null);
  assert.equal(resolveStaticPath(buildDir, '/books'), path.join(buildDir, 'books'));
  assert.equal(resolveStaticPath(buildDir, '/'), path.join(buildDir, 'index.html'));
});

test('routes API requests, SPA pages, and static assets without touching upstream', async () => {
  const buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-preview-'));
  const forwarded = [];

  fs.writeFileSync(path.join(buildDir, 'index.html'), '<!doctype html><title>Preview App</title>');
  fs.mkdirSync(path.join(buildDir, 'static'));
  fs.writeFileSync(path.join(buildDir, 'static', 'app.js'), 'console.log("app");');

  const server = createPreviewServer({
    buildDir,
    forwardRequest: (req, res, pathname, search) => {
      forwarded.push({ pathname, search });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ books: [], pathname, search }));
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const readingList = await request(server, '/api/reading-list');
    assert.equal(readingList.status, 200);
    assert.deepEqual(JSON.parse(readingList.body), {
      books: [],
      pathname: '/api/reading-list',
      search: '',
    });

    const commentSearch = await request(server, '/api/comments/hello?slugs=a,b');
    assert.equal(commentSearch.status, 200);
    assert.equal(JSON.parse(commentSearch.body).search, '?slugs=a,b');
    assert.deepEqual(forwarded, [
      { pathname: '/api/reading-list', search: '' },
      { pathname: '/api/comments/hello', search: '?slugs=a,b' },
    ]);

    const unknownApi = await request(server, '/api/admin/reading-list');
    assert.equal(unknownApi.status, 404);
    assert.match(unknownApi.headers['content-type'], /application\/json/);

    const wrongMethod = await request(server, '/api/reading-list', { method: 'POST' });
    assert.equal(wrongMethod.status, 405);
    assert.equal(wrongMethod.headers.allow, 'GET');

    const spaPage = await request(server, '/books');
    assert.equal(spaPage.status, 200);
    assert.match(spaPage.headers['content-type'], /text\/html/);
    assert.match(spaPage.body, /<title>Preview App<\/title>/);

    const staticAsset = await request(server, '/static/app.js');
    assert.equal(staticAsset.status, 200);
    assert.match(staticAsset.headers['content-type'], /text\/javascript/);
    assert.equal(staticAsset.body, 'console.log("app");');

    const missingAsset = await request(server, '/static/missing.js');
    assert.equal(missingAsset.status, 404);
    assert.match(missingAsset.headers['content-type'], /application\/json/);

    const traversal = await request(server, '/%2e%2e/%2e%2e/package.json');
    assert.equal(traversal.status, 404);
    assert.match(traversal.headers['content-type'], /application\/json/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(buildDir, { recursive: true, force: true });
  }
});
