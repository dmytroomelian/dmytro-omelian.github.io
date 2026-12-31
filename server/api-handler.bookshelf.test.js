const test = require('node:test');
const assert = require('node:assert/strict');

// Exercise the real routes and row serialization, with no external database.
test('only admins can read or change shelf status', async (t) => {
  const row = {
    id: 12, title: 'Myśli', author: 'Blaise Pascal', status: 'active',
    internal_notes: 'personal note', tags: ['polish'], sort_order: 0,
  };
  const pg = require('pg');
  const seed = require('./reading-list-seed');
  const originalSeed = seed.legacyReadingListEntries;
  const originalPool = pg.Pool;
  const previousEnv = process.env;
  t.after(() => {
    pg.Pool = originalPool;
    seed.legacyReadingListEntries = originalSeed;
    process.env = previousEnv;
  });
  process.env = { ...previousEnv, ADMIN_API_KEY: 'local-test', DATABASE_URL: 'postgres://localhost/unused' };
  seed.legacyReadingListEntries = [];
  pg.Pool = class {
    async connect() { return this; }
    release() {}
    async query(sql, params) {
      if (sql.includes('FROM bookshelf_entries e')) return { rows: [row], rowCount: 1 };
      if (sql.startsWith('DELETE FROM bookshelf_entries')) {
        return { rows: [], rowCount: params[0] === row.id ? 1 : 0 };
      }
      if (sql.startsWith('UPDATE bookshelf_entries')) {
        assert.match(sql, /SET status = \$1, updated_at = NOW\(\) WHERE id = \$2/);
        assert.deepEqual(params, ['want_to_read', row.id]);
        row.status = params[0];
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }
  };

  const { handleWebApiRequest } = require('./api-handler');
  const request = (path, options) => handleWebApiRequest(new Request('https://example.test/api/' + path, options));
  const headers = { 'x-admin-key': 'local-test', 'content-type': 'application/json' };
  const move = { method: 'PATCH', body: JSON.stringify({ status: 'want_to_read' }) };

  const before = await (await request('bookshelf')).json();
  assert.equal(before.entries.length, 1);
  assert.equal('status' in before.entries[0], false);
  assert.equal('internalNotes' in before.entries[0], false);
  assert.equal((await request('admin/bookshelf')).status, 401);
  assert.equal((await request('admin/bookshelf/12', move)).status, 401);
  assert.equal((await request('admin/bookshelf/12', { method: 'DELETE' })).status, 401);
  assert.equal((await (await request('admin/bookshelf', { headers })).json()).entries[0].status, 'active');

  const changed = await request('admin/bookshelf/12', { ...move, headers });
  assert.equal(changed.status, 200);
  const { entry } = await changed.json();
  assert.equal(entry.status, 'want_to_read');
  assert.equal(entry.internalNotes, 'personal note');
  assert.deepEqual(await (await request('bookshelf')).json(), before);

  // Use real site content as well as the database stand-in. A page parser
  // error must not silently replace a successful privacy check with an error.
  for (const [name, args] of [['get_bookshelf', {}], ['search_site_content', { query: 'Myśli' }]]) {
    const response = await request('mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });
    const { result } = await response.json();
    assert.ok(result && !result.isError, JSON.stringify(result));
    assert.match(JSON.stringify(result), /Myśli/);
    assert.doesNotMatch(JSON.stringify(result), /want_to_read|personal note/);
  }
  const remove = { method: 'DELETE', headers };
  assert.equal((await request('admin/bookshelf/99', remove)).status, 404);
  assert.deepEqual(await (await request('admin/bookshelf/12', remove)).json(), { deleted: true });
});
