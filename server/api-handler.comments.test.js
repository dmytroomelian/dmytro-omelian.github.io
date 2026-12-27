const test = require('node:test');
const assert = require('node:assert/strict');
const { handleWebApiRequest } = require('./api-handler');

test('the retired public comment endpoint rejects new comments', async () => {
  const response = await handleWebApiRequest(new Request('https://domelian.com/api/comments/example', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ authorName: 'Reader', body: 'A comment' }),
  }));

  assert.equal(response.status, 410);
  assert.deepEqual(await response.json(), {
    error: 'Comments are closed here. Please comment on Substack.',
  });
});
