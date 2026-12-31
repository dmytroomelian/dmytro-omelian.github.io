const mockGetReadingListEntries = jest.fn();
const mockDeleteReadingListEntry = jest.fn();
const mockCreateBookshelfEntry = jest.fn();
const mockDeleteBookshelfEntry = jest.fn();
const mockGetBookshelfEntries = jest.fn();
const mockUpdateBookshelfEntry = jest.fn();
const mockUpdateReadingListEntry = jest.fn();

jest.mock('./db', () => ({
  createBookshelfEntry: mockCreateBookshelfEntry,
  createReadingListEntry: jest.fn(),
  createHttpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
  },
  deleteBookshelfEntry: mockDeleteBookshelfEntry,
  deleteReadingListEntry: mockDeleteReadingListEntry,
  getAllPostViews: async () => ({}),
  getBookshelfEntries: mockGetBookshelfEntries,
  getBlogCommentCounts: async () => ({}),
  getReadingListEntries: mockGetReadingListEntries,
  updateBookshelfEntry: mockUpdateBookshelfEntry,
  updateReadingListEntry: mockUpdateReadingListEntry,
}));

jest.mock('./site-content', () => ({
  ...jest.requireActual('./site-content'),
  getStaticSiteContent: async () => ({
    about: { focusAreas: [] },
    experience: { experiences: [], internships: [] },
    news: [],
    blogPosts: [],
  }),
}));

const { handleMcpRequest } = require('./mcp-handler');

const ADMIN_KEY = 'test-admin-key';
const REQUEST_URL = new URL('https://example.test/mcp');

function getBook(overrides = {}) {
  return {
    id: 42,
    year: 2026,
    title: 'The Example Book',
    author: 'Example Author',
    slug: 'the-example-book',
    ...overrides,
  };
}

async function callTool(name, args, headers = { 'x-admin-key': ADMIN_KEY }) {
  const response = await handleMcpRequest({
    method: 'POST',
    requestUrl: REQUEST_URL,
    headers,
    readJsonBody: async () => ({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name,
        arguments: args,
      },
    }),
  });

  return JSON.parse(response.body).result;
}

describe('bookshelf status privacy', () => {
  beforeEach(() => {
    process.env.ADMIN_API_KEY = ADMIN_KEY;
    // Return private fields even for public reads to exercise the output boundary.
    mockGetBookshelfEntries.mockReset().mockResolvedValue([
      { id: 5, title: 'Orchards', author: 'Al', status: 'want_to_read', tags: ['trees'], internalNotes: 'secret' },
      { id: 9, title: 'Pines', author: 'Bo', status: 'active', tags: ['trees'] },
      { id: 4, title: 'Lakes', author: 'Cy', status: 'backlog', tags: [] },
    ]);
  });

  test('public tag filtering retains order without status metadata or headings', async () => {
    const result = await callTool('get_bookshelf', { tag: 'Trees' }, {});
    expect(mockGetBookshelfEntries).toHaveBeenCalledWith({ includeStatus: false, includeInternalNotes: false });
    expect(result.structuredContent.entries.map(book => book.id)).toEqual([5, 9]);
    expect(JSON.stringify(result)).not.toMatch(/status|active|want.to.read|backlog|secret/i);
    expect(result.content[0].text).toMatch(/Orchards[\s\S]*Pines/);
  });

  test('requires admin access to filter by status, including for counts', async () => {
    const result = await callTool('get_bookshelf', { status: 'active' }, { 'x-admin-key': 'invalid' });
    expect(result.isError).toBe(true);
    expect(result.structuredContent.error).toMatch(/admin API key/i);
    expect(mockGetBookshelfEntries).not.toHaveBeenCalled();
  });

  test('admin access enables statuses without implicitly returning private notes', async () => {
    const result = await callTool('get_bookshelf', { status: 'want_to_read' }, { authorization: 'Bearer ' + ADMIN_KEY });
    expect(mockGetBookshelfEntries).toHaveBeenCalledWith({ includeStatus: true, includeInternalNotes: false });
    expect(result.structuredContent.entries).toMatchObject([{ id: 5, status: 'want_to_read' }]);
    expect(result.content[0].text).toContain('## Next to read (1)');
    expect(JSON.stringify(result)).not.toContain('secret');
    const notes = await callTool('get_bookshelf', { includePrivateNotes: true });
    expect(notes.structuredContent.entries[0].internalNotes).toBe('secret');
  });

  test('the public bookshelf resource does not group or sort by reading status', async () => {
    const response = await handleMcpRequest({
      method: 'POST',
      requestUrl: REQUEST_URL,
      headers: {},
      readJsonBody: async () => ({
        jsonrpc: '2.0', id: 1, method: 'resources/read', params: { uri: 'portfolio://bookshelf' },
      }),
    });
    const text = JSON.parse(response.body).result.contents[0].text;
    expect(text).toMatch(/Orchards[\s\S]*Pines[\s\S]*Lakes/);
    expect(text).not.toMatch(/##|active|want.to.read|backlog|secret/i);
  });

  test('public search cannot reveal statuses in matches or excerpts', async () => {
    const result = await callTool('search_site_content', { query: 'Orchards' }, {});
    expect(result.structuredContent.matches[0].type).toBe('bookshelf');
    expect(JSON.stringify(result)).not.toMatch(/want_to_read|secret/);
    const byStatus = await callTool('search_site_content', { query: 'want_to_read' }, {});
    expect(byStatus.structuredContent.matches).toEqual([]);
  });
});

describe('bookshelf write tools', () => {
  beforeEach(() => {
    process.env.ADMIN_API_KEY = ADMIN_KEY;
    mockCreateBookshelfEntry.mockReset();
    mockDeleteBookshelfEntry.mockReset();
    mockGetBookshelfEntries.mockReset();
    mockUpdateBookshelfEntry.mockReset();
  });

  test('advertises authenticated add, update, and safe delete operations', async () => {
    const response = await handleMcpRequest({
      method: 'POST',
      requestUrl: REQUEST_URL,
      headers: {},
      readJsonBody: async () => ({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    const tools = JSON.parse(response.body).result.tools;

    expect(tools.map((tool) => tool.name)).toEqual(expect.arrayContaining([
      'add_missing_bookshelf_books',
      'update_bookshelf_book',
      'delete_bookshelf_books',
    ]));
    expect(tools.find((tool) => tool.name === 'delete_bookshelf_books').inputSchema.properties.dryRun.default).toBe(true);
  });

  test('adds only books missing by normalized title and author', async () => {
    mockGetBookshelfEntries.mockResolvedValue([
      { id: 7, title: 'Existing Book', author: 'Known Author', status: 'backlog', tags: [] },
    ]);
    mockCreateBookshelfEntry.mockImplementation(async (payload) => ({ id: 8, ...payload }));

    const result = await callTool('add_missing_bookshelf_books', {
      books: [
        { title: ' existing  book ', author: 'KNOWN AUTHOR' },
        { title: 'New Book', author: 'New Author', tags: ['History'] },
      ],
    });

    expect(result.structuredContent.created).toEqual([
      expect.objectContaining({ book: expect.objectContaining({ id: 8, title: 'New Book', tags: ['history'] }) }),
    ]);
    expect(result.structuredContent.skipped).toEqual([
      expect.objectContaining({ reason: 'title_author_match', existingBook: expect.objectContaining({ id: 7 }) }),
    ]);
    expect(mockCreateBookshelfEntry).toHaveBeenCalledTimes(1);
  });

  test('requires authentication before bookshelf writes', async () => {
    const result = await callTool('add_missing_bookshelf_books', {
      books: [{ title: 'New Book', author: 'New Author' }],
    }, {});

    expect(result.isError).toBe(true);
    expect(result.structuredContent.error).toMatch(/admin API key/i);
    expect(mockGetBookshelfEntries).not.toHaveBeenCalled();
  });

  test('updates one exact bookshelf id', async () => {
    mockUpdateBookshelfEntry.mockResolvedValue({
      id: 9,
      title: 'Updated Book',
      author: 'Author',
      status: 'active',
      tags: ['business'],
    });

    const result = await callTool('update_bookshelf_book', { id: 9, status: 'active' });

    expect(mockUpdateBookshelfEntry).toHaveBeenCalledWith(9, { status: 'active' });
    expect(result.structuredContent.book).toMatchObject({ id: 9, status: 'active' });
  });

  test('defaults bookshelf deletion to a dry run', async () => {
    mockGetBookshelfEntries.mockResolvedValue([
      { id: 10, title: 'Delete Me', author: 'Author', status: 'backlog', tags: [] },
    ]);

    const result = await callTool('delete_bookshelf_books', { ids: [10, 11] });

    expect(result.structuredContent.dryRun).toBe(true);
    expect(result.structuredContent.wouldDelete).toEqual([expect.objectContaining({ id: 10 })]);
    expect(result.structuredContent.skipped).toEqual([{ id: 11, reason: 'not_found' }]);
    expect(mockDeleteBookshelfEntry).not.toHaveBeenCalled();
  });

  test('defaults new books to backlog and never writes during a dry run', async () => {
    mockGetBookshelfEntries.mockResolvedValue([]);

    const result = await callTool('add_missing_bookshelf_books', {
      books: [{ title: ' Тіні забутих предків ', author: 'Михайло Коцюбинський' }],
      dryRun: true,
    });

    expect(mockCreateBookshelfEntry).not.toHaveBeenCalled();
    expect(result.structuredContent).toMatchObject({
      dryRun: true,
      createdCount: 0,
      skippedCount: 0,
    });
    expect(result.structuredContent.wouldCreate).toEqual([
      expect.objectContaining({
        index: 0,
        book: expect.objectContaining({
          title: 'Тіні забутих предків',
          author: 'Михайло Коцюбинський',
          status: 'backlog',
          isOnline: false,
          url: null,
          sortOrder: 0,
          tags: [],
        }),
      }),
    ]);
  });

  test('skips normalized duplicates within one batch', async () => {
    mockGetBookshelfEntries.mockResolvedValue([]);
    mockCreateBookshelfEntry.mockImplementation(async (payload) => ({ id: 8, ...payload }));

    const result = await callTool('add_missing_bookshelf_books', {
      books: [
        { title: 'Book', author: 'Author' },
        { title: '  book ', author: 'AUTHOR' },
      ],
    });

    expect(mockCreateBookshelfEntry).toHaveBeenCalledTimes(1);
    expect(result.structuredContent.created).toHaveLength(1);
    expect(result.structuredContent.skipped).toEqual([
      expect.objectContaining({
        index: 1,
        reason: 'title_author_match',
        existingBook: expect.objectContaining({ title: 'Book', author: 'Author' }),
      }),
    ]);
  });

  test('accepts 50 books and rejects more than 50', async () => {
    let nextId = 1;
    mockGetBookshelfEntries.mockResolvedValue([]);
    mockCreateBookshelfEntry.mockImplementation(async (payload) => ({ id: nextId++, ...payload }));

    const books = Array.from({ length: 50 }, (_, index) => ({
      title: `Book ${index + 1}`,
      author: 'Author',
    }));
    const accepted = await callTool('add_missing_bookshelf_books', { books });

    expect(accepted.structuredContent.createdCount).toBe(50);
    expect(mockCreateBookshelfEntry).toHaveBeenCalledTimes(50);

    const rejected = await callTool('add_missing_bookshelf_books', {
      books: [...books, { title: 'Book 51', author: 'Author' }],
    });

    expect(rejected.isError).toBe(true);
    expect(rejected.structuredContent.error).toMatch(/1 to 50/);
    expect(mockCreateBookshelfEntry).toHaveBeenCalledTimes(50);
    expect(mockGetBookshelfEntries).toHaveBeenCalledTimes(1);
  });

  test('rejects invalid bookshelf input before writing', async () => {
    mockGetBookshelfEntries.mockResolvedValue([]);

    const result = await callTool('add_missing_bookshelf_books', {
      books: [{ title: 'Book', author: 'Author', status: 'finished' }],
    });

    expect(result.isError).toBe(true);
    expect(result.structuredContent.error).toMatch(/status is invalid/);
    expect(mockCreateBookshelfEntry).not.toHaveBeenCalled();
  });

  test('rejects invalid tags instead of clearing them', async () => {
    mockGetBookshelfEntries.mockResolvedValue([]);

    const addResult = await callTool('add_missing_bookshelf_books', {
      books: [{ title: 'Book', author: 'Author', tags: 'history' }],
    });
    const updateResult = await callTool('update_bookshelf_book', { id: 1, tags: 'history' });
    const tooManyTags = Array.from({ length: 51 }, (_, index) => `tag-${index}`);

    expect(addResult.isError).toBe(true);
    expect(addResult.structuredContent.error).toMatch(/tags must be an array/);
    expect(updateResult.isError).toBe(true);
    expect(updateResult.structuredContent.error).toMatch(/tags must be an array/);
    expect(mockCreateBookshelfEntry).not.toHaveBeenCalled();
    expect(mockUpdateBookshelfEntry).not.toHaveBeenCalled();

    const tooManyResult = await callTool('update_bookshelf_book', { id: 1, tags: tooManyTags });

    expect(tooManyResult.isError).toBe(true);
    expect(tooManyResult.structuredContent.error).toMatch(/at most 50 tags/);
    expect(mockUpdateBookshelfEntry).not.toHaveBeenCalled();
  });

  test('requires authentication for update and delete writes too', async () => {
    const updateResult = await callTool('update_bookshelf_book', { id: 1, status: 'active' }, {});
    const deleteResult = await callTool('delete_bookshelf_books', { ids: [1], dryRun: false }, {});

    expect(updateResult.isError).toBe(true);
    expect(deleteResult.isError).toBe(true);
    expect(updateResult.structuredContent.error).toMatch(/admin API key/i);
    expect(deleteResult.structuredContent.error).toMatch(/admin API key/i);
    expect(mockUpdateBookshelfEntry).not.toHaveBeenCalled();
    expect(mockDeleteBookshelfEntry).not.toHaveBeenCalled();
    expect(mockGetBookshelfEntries).not.toHaveBeenCalled();
  });

  test('deletes matched entries only when dryRun is explicitly false', async () => {
    mockGetBookshelfEntries.mockResolvedValue([
      { id: 10, title: 'Delete Me', author: 'Author', status: 'backlog', tags: [] },
    ]);
    mockDeleteBookshelfEntry.mockResolvedValue(true);

    const result = await callTool('delete_bookshelf_books', { ids: [10], dryRun: false });

    expect(mockDeleteBookshelfEntry).toHaveBeenCalledWith(10);
    expect(result.structuredContent.deleted).toEqual([expect.objectContaining({ id: 10 })]);
    expect(result.structuredContent.wouldDelete).toEqual([]);
  });

  test('publishes the bookshelf write tools in public discovery docs', async () => {
    const response = await handleMcpRequest({
      method: 'GET',
      requestUrl: REQUEST_URL,
      headers: {},
      readJsonBody: async () => {
        throw new Error('GET must not read a request body.');
      },
    });
    const docs = JSON.parse(response.body);
    const writeToolNames = docs.authentication.privateWrites.toolCalls.map((toolCall) => toolCall.name);

    expect(docs.tools.map((tool) => tool.name)).toEqual(expect.arrayContaining([
      'add_missing_bookshelf_books',
      'update_bookshelf_book',
      'delete_bookshelf_books',
    ]));
    expect(writeToolNames).toEqual(expect.arrayContaining([
      'add_missing_bookshelf_books',
      'update_bookshelf_book',
      'delete_bookshelf_books',
    ]));
    expect(docs.rules.some((rule) => /bookshelf\/reading-list write tools/.test(rule))).toBe(true);
  });
});

describe('reading-list read and score tools', () => {
  beforeEach(() => {
    process.env.ADMIN_API_KEY = ADMIN_KEY;
    mockGetReadingListEntries.mockReset();
    mockUpdateReadingListEntry.mockReset();
  });

  test('advertises the public read tool and the authenticated score update schema', async () => {
    const response = await handleMcpRequest({
      method: 'POST',
      requestUrl: REQUEST_URL,
      headers: {},
      readJsonBody: async () => ({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    const tools = JSON.parse(response.body).result.tools;
    const readTool = tools.find((tool) => tool.name === 'get_reading_list');
    const updateTool = tools.find((tool) => tool.name === 'update_reading_list_book');

    expect(readTool).toBeDefined();
    expect(readTool.inputSchema.properties.year.minimum).toBe(1);
    expect(readTool.inputSchema.properties.limit.default).toBe(100);
    expect(readTool.inputSchema.properties.includeNotes.type).toBe('boolean');
    expect(readTool.inputSchema.properties.includeNotes.default).toBe(false);
    expect(updateTool).toBeDefined();
    expect(updateTool.inputSchema.properties.score.type).toEqual(['number', 'null']);
    expect(updateTool.inputSchema.properties.summaryMarkdown.type).toEqual(['string', 'null']);
    expect(updateTool.inputSchema.properties.summaryMarkdown.maxLength).toBe(100000);
    expect(updateTool.inputSchema.required).toEqual(['id']);
  });

  test('returns public books with numeric ids and scores, filtered by year', async () => {
    mockGetReadingListEntries.mockResolvedValue([
      getBook({ id: 42, year: 2026, score: 4.5, finishedOn: '2026-02-01' }),
      getBook({ id: 43, year: 2026, title: 'Unrated Book', slug: 'unrated-book', score: null }),
      getBook({ id: 44, year: 2025, title: 'Older Book', slug: 'older-book', score: 5 }),
    ]);

    const result = await callTool('get_reading_list', { year: 2026, limit: 10 }, {});

    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({
      totalCount: 2,
      returnedCount: 2,
      yearFilter: 2026,
    });
    expect(result.structuredContent.books).toEqual([
      expect.objectContaining({ id: 42, title: 'The Example Book', score: 4.5, finishedOn: '2026-02-01' }),
      expect.objectContaining({ id: 43, title: 'Unrated Book', score: null }),
    ]);
    expect(result.content[0].text).toContain('[id 42]');
    expect(result.content[0].text).toContain('score: 4.5');
    expect(result.content[0].text).toContain('[id 43]');
    expect(result.content[0].text).toContain('unrated');
    expect(mockGetReadingListEntries).toHaveBeenCalledWith();
  });

  test('omits notes by default and includes them when includeNotes is true', async () => {
    mockGetReadingListEntries.mockResolvedValue([
      getBook({ id: 42, summaryMarkdown: 'Saved **note**' }),
    ]);

    const compactResult = await callTool('get_reading_list', { year: 2026 }, {});
    const detailedResult = await callTool('get_reading_list', { year: 2026, includeNotes: true }, {});

    expect(compactResult.structuredContent.includeNotes).toBe(false);
    expect(compactResult.structuredContent.books[0]).not.toHaveProperty('summaryMarkdown');
    expect(compactResult.content[0].text).not.toContain('Saved **note**');
    expect(detailedResult.structuredContent.includeNotes).toBe(true);
    expect(detailedResult.structuredContent.books[0].summaryMarkdown).toBe('Saved **note**');
    expect(detailedResult.content[0].text).toContain('Saved **note**');
  });

  test('updates only the score and preserves unspecified fields', async () => {
    const existing = getBook({ id: 42, score: 3, summaryMarkdown: 'Keep me' });
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...existing,
      ...payload,
      id,
    }));

    const result = await callTool('update_reading_list_book', { id: 42, score: 4.5 });

    expect(mockUpdateReadingListEntry).toHaveBeenCalledWith(42, { score: 4.5 });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.book).toMatchObject({
      id: 42,
      year: 2026,
      title: 'The Example Book',
      author: 'Example Author',
      slug: 'the-example-book',
      score: 4.5,
    });
  });

  test('updates only the summary and omits score from the DB payload', async () => {
    const existing = getBook({ id: 42, score: 3, summaryMarkdown: 'Old note' });
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...existing,
      ...payload,
      id,
    }));

    const result = await callTool('update_reading_list_book', { id: 42, summaryMarkdown: 'New note' });

    expect(mockUpdateReadingListEntry).toHaveBeenCalledWith(42, { summaryMarkdown: 'New note' });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.book.score).toBe(3);
    expect(result.content[0].text).toMatch(/Updated the summary/);
  });

  test('keeps summary updates out of score-only calls', async () => {
    const existing = getBook({ id: 42, score: 3, summaryMarkdown: 'Keep me' });
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...existing,
      ...payload,
      id,
    }));

    const result = await callTool('update_reading_list_book', { id: 42, score: 4.5 });

    expect(mockUpdateReadingListEntry).toHaveBeenCalledWith(42, { score: 4.5 });
    expect(result.structuredContent.book.score).toBe(4.5);
    expect(result.content[0].text).toMatch(/Set the score/);
  });

  test('updates score and summary in one call', async () => {
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...getBook({ id }),
      ...payload,
      id,
    }));

    const result = await callTool('update_reading_list_book', {
      id: 42,
      score: 5,
      summaryMarkdown: 'Both fields',
    });

    expect(mockUpdateReadingListEntry).toHaveBeenCalledWith(42, {
      score: 5,
      summaryMarkdown: 'Both fields',
    });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.book.score).toBe(5);
  });

  test('clears the summary with null while preserving the score', async () => {
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...getBook({ id, score: 3, summaryMarkdown: 'Old note' }),
      ...payload,
      id,
    }));

    const result = await callTool('update_reading_list_book', { id: 42, summaryMarkdown: null });

    expect(mockUpdateReadingListEntry).toHaveBeenCalledWith(42, { summaryMarkdown: null });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.book.score).toBe(3);
    expect(result.content[0].text).toMatch(/Cleared the summary/);
  });

  test('rejects non-string summary types before writing', async () => {
    for (const summaryMarkdown of [true, false, 4, 0, [], ['note'], {}, { text: 'note' }]) {
      const result = await callTool('update_reading_list_book', { id: 42, summaryMarkdown });

      expect(result.isError).toBe(true);
      expect(result.structuredContent.error).toMatch(/summaryMarkdown must be a string or null/);
    }

    expect(mockUpdateReadingListEntry).not.toHaveBeenCalled();
  });

  test('accepts notes above the old limit and at the 100,000-character boundary', async () => {
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...getBook({ id }),
      ...payload,
      id,
    }));

    const longNote = 'a'.repeat(26393);
    const boundaryNote = 'b'.repeat(100000);

    const longResult = await callTool('update_reading_list_book', { id: 42, summaryMarkdown: longNote });
    const boundaryResult = await callTool('update_reading_list_book', { id: 42, summaryMarkdown: boundaryNote });

    expect(longResult.isError).toBeUndefined();
    expect(boundaryResult.isError).toBeUndefined();
    expect(mockUpdateReadingListEntry).toHaveBeenNthCalledWith(1, 42, { summaryMarkdown: longNote });
    expect(mockUpdateReadingListEntry).toHaveBeenNthCalledWith(2, 42, { summaryMarkdown: boundaryNote });
  });

  test('rejects notes over 100,000 characters without truncating or writing', async () => {
    const overLimitNote = 'c'.repeat(100001);
    const result = await callTool('update_reading_list_book', { id: 42, summaryMarkdown: overLimitNote });

    expect(result.isError).toBe(true);
    expect(result.structuredContent.error).toMatch(/summaryMarkdown must be at most 100000 characters/);
    expect(mockUpdateReadingListEntry).not.toHaveBeenCalled();
  });

  test('requires the existing admin key for score updates', async () => {
    const result = await callTool('update_reading_list_book', { id: 42, score: 5 }, {});

    expect(result.isError).toBe(true);
    expect(result.structuredContent.error).toMatch(/admin API key/i);
    expect(mockUpdateReadingListEntry).not.toHaveBeenCalled();
  });

  test('rejects invalid scores before writing', async () => {
    for (const score of [-0.5, 5.5, 'excellent']) {
      const result = await callTool('update_reading_list_book', { id: 42, score });

      expect(result.isError).toBe(true);
      expect(result.structuredContent.error).toMatch(/score must be (a number between 0 and 5|between 0 and 5)/);
    }

    const missingResult = await callTool('update_reading_list_book', { id: 42 });

    expect(missingResult.isError).toBe(true);
    expect(missingResult.structuredContent.error).toMatch(/At least one of score or summaryMarkdown is required/);
    expect(mockUpdateReadingListEntry).not.toHaveBeenCalled();
  });

  test('rejects non-number score types before writing', async () => {
    for (const score of [true, false, [], [4], {}, '4', ' ']) {
      const result = await callTool('update_reading_list_book', { id: 42, score });

      expect(result.isError).toBe(true);
      expect(result.structuredContent.error).toMatch(/score must be a number between 0 and 5/);
    }

    expect(mockUpdateReadingListEntry).not.toHaveBeenCalled();
  });

  test('accepts the inclusive 0 and 5 boundaries', async () => {
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...getBook({ id }),
      score: payload.score,
    }));

    for (const score of [0, 5]) {
      const result = await callTool('update_reading_list_book', { id: 42, score });

      expect(result.isError).toBeUndefined();
      expect(result.structuredContent.book.score).toBe(score);
    }

    expect(mockUpdateReadingListEntry).toHaveBeenNthCalledWith(1, 42, { score: 0 });
    expect(mockUpdateReadingListEntry).toHaveBeenNthCalledWith(2, 42, { score: 5 });
  });

  test('reports a nonexistent id without a partial write', async () => {
    mockUpdateReadingListEntry.mockResolvedValue(null);

    const result = await callTool('update_reading_list_book', { id: 999, score: 5 });

    expect(mockUpdateReadingListEntry).toHaveBeenCalledWith(999, { score: 5 });
    expect(result.isError).toBe(true);
    expect(result.structuredContent.error).toMatch(/999 was not found/);
  });

  test('clears a score when null is passed', async () => {
    mockUpdateReadingListEntry.mockImplementation(async (id, payload) => ({
      ...getBook({ id }),
      score: payload.score,
    }));

    const result = await callTool('update_reading_list_book', { id: 42, score: null });

    expect(mockUpdateReadingListEntry).toHaveBeenCalledWith(42, { score: null });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.book.score).toBeNull();
    expect(result.content[0].text).toMatch(/Cleared the score/);
  });

  test('publishes the new tools in public discovery docs', async () => {
    const response = await handleMcpRequest({
      method: 'GET',
      requestUrl: REQUEST_URL,
      headers: {},
      readJsonBody: async () => {
        throw new Error('GET must not read a request body.');
      },
    });
    const docs = JSON.parse(response.body);
    const writeToolNames = docs.authentication.privateWrites.toolCalls.map((toolCall) => toolCall.name);

    expect(docs.tools.map((tool) => tool.name)).toEqual(expect.arrayContaining([
      'get_reading_list',
      'update_reading_list_book',
    ]));
    expect(writeToolNames).toContain('update_reading_list_book');
    expect(writeToolNames).not.toContain('get_reading_list');
    expect(docs.examples.getReadingList.params.name).toBe('get_reading_list');
    expect(docs.examples.updateReadingListBook.params).toMatchObject({
      name: 'update_reading_list_book',
      arguments: { id: 1, score: 5 },
    });
  });
});

describe('delete_reading_list_books', () => {
  beforeEach(() => {
    process.env.ADMIN_API_KEY = ADMIN_KEY;
    mockGetReadingListEntries.mockReset();
    mockDeleteReadingListEntry.mockReset();
  });

  test('is advertised with a safe dry-run default and a 1-50 item input', async () => {
    const response = await handleMcpRequest({
      method: 'POST',
      requestUrl: REQUEST_URL,
      headers: {},
      readJsonBody: async () => ({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
      }),
    });
    const payload = JSON.parse(response.body);
    const tool = payload.result.tools.find((candidate) => candidate.name === 'delete_reading_list_books');

    expect(tool.inputSchema.properties.books.minItems).toBe(1);
    expect(tool.inputSchema.properties.books.maxItems).toBe(50);
    expect(tool.inputSchema.properties.dryRun.default).toBe(true);
  });

  test('requires the existing admin key', async () => {
    const result = await callTool('delete_reading_list_books', {
      books: [{ title: 'The Example Book', author: 'Example Author' }],
    }, {});

    expect(result.isError).toBe(true);
    expect(result.structuredContent.error).toMatch(/admin API key/i);
    expect(mockGetReadingListEntries).not.toHaveBeenCalled();
    expect(mockDeleteReadingListEntry).not.toHaveBeenCalled();
  });

  test('defaults to dry-run and matches only the normalized duplicate key', async () => {
    mockGetReadingListEntries.mockResolvedValue([getBook()]);

    const result = await callTool('delete_reading_list_books', {
      books: [{ title: '  THE   EXAMPLE BOOK ', author: ' example author ' }],
    });
    const content = result.structuredContent;

    expect(content.dryRun).toBe(true);
    expect(content.wouldDelete).toHaveLength(1);
    expect(content.wouldDelete[0]).toMatchObject({
      matchReason: 'title_author_match',
      matchedRecord: { id: 42, slug: 'the-example-book' },
    });
    expect(content.deleted).toEqual([]);
    expect(mockDeleteReadingListEntry).not.toHaveBeenCalled();
  });

  test('uses an exact canonical slug fallback and never a fuzzy title match', async () => {
    mockGetReadingListEntries.mockResolvedValue([getBook()]);

    const result = await callTool('delete_reading_list_books', {
      books: [
        { title: 'Different title', author: 'Different author', slug: 'The Example Book' },
        { title: 'Example Book', author: 'Example Author' },
      ],
    });
    const content = result.structuredContent;

    expect(content.wouldDelete).toHaveLength(1);
    expect(content.wouldDelete[0]).toMatchObject({
      matchReason: 'slug_match',
      matchedRecord: { id: 42, slug: 'the-example-book' },
    });
    expect(content.skipped).toEqual([
      expect.objectContaining({
        index: 1,
        reason: 'not_found',
        matchedRecord: null,
      }),
    ]);
  });

  test('deletes once and reports an identical repeated call as skipped', async () => {
    let books = [getBook()];
    mockGetReadingListEntries.mockImplementation(async () => books);
    mockDeleteReadingListEntry.mockImplementation(async (id) => {
      const originalLength = books.length;
      books = books.filter((book) => book.id !== id);
      return books.length < originalLength;
    });
    const args = {
      books: [{ title: 'The Example Book', author: 'Example Author' }],
      dryRun: false,
    };

    const firstResult = await callTool('delete_reading_list_books', args);
    const secondResult = await callTool('delete_reading_list_books', args);

    expect(firstResult.structuredContent.deleted).toEqual([
      expect.objectContaining({ matchedRecord: expect.objectContaining({ id: 42, slug: 'the-example-book' }) }),
    ]);
    expect(secondResult.structuredContent.deleted).toEqual([]);
    expect(secondResult.structuredContent.failed).toEqual([]);
    expect(secondResult.structuredContent.skipped).toEqual([
      expect.objectContaining({ reason: 'not_found', matchedRecord: null }),
    ]);
  });

  test('treats a concurrent prior deletion as skipped with the matched record', async () => {
    mockGetReadingListEntries.mockResolvedValue([getBook()]);
    mockDeleteReadingListEntry.mockResolvedValue(false);

    const result = await callTool('delete_reading_list_books', {
      books: [{ title: 'The Example Book', author: 'Example Author' }],
      dryRun: false,
    });

    expect(result.structuredContent.deleted).toEqual([]);
    expect(result.structuredContent.failed).toEqual([]);
    expect(result.structuredContent.skipped).toEqual([
      expect.objectContaining({
        reason: 'already_deleted',
        matchedRecord: expect.objectContaining({ id: 42, slug: 'the-example-book' }),
      }),
    ]);
  });
});
