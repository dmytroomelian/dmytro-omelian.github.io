import { getPublicReadingList } from './siteData';

function mockResponse(payload, contentType = 'application/json') {
  return {
    ok: true,
    status: 200,
    headers: {
      get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null),
    },
    json: async () => payload,
  };
}

describe('getPublicReadingList', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('returns valid books from the payload', async () => {
    const books = [{ id: 1, title: 'Book', author: 'Author', year: 2026 }];
    global.fetch = jest.fn().mockResolvedValue(mockResponse({ books }));

    await expect(getPublicReadingList()).resolves.toBe(books);
    expect(global.fetch).toHaveBeenCalledWith('/api/reading-list', expect.objectContaining({
      headers: expect.any(Headers),
    }));
  });

  test('returns an empty array for a valid empty payload', async () => {
    global.fetch = jest.fn().mockResolvedValue(mockResponse({ books: [] }));

    await expect(getPublicReadingList()).resolves.toEqual([]);
  });

  test('rejects a missing payload with a friendly error', async () => {
    global.fetch = jest.fn().mockResolvedValue(mockResponse(null, 'text/html'));

    await expect(getPublicReadingList()).rejects.toThrow(
      'Could not load the reading list right now. Please try again in a moment.',
    );
  });

  test('rejects a malformed books value with a friendly error', async () => {
    global.fetch = jest.fn().mockResolvedValue(mockResponse({ books: 'not-an-array' }));

    await expect(getPublicReadingList()).rejects.toThrow(
      'Could not load the reading list right now. Please try again in a moment.',
    );
  });
});
