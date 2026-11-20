const mockGetReadingListEntries = jest.fn();
const mockDeleteReadingListEntry = jest.fn();
const mockCreateBookshelfEntry = jest.fn();
const mockDeleteBookshelfEntry = jest.fn();
const mockGetBookshelfEntries = jest.fn();
const mockUpdateBookshelfEntry = jest.fn();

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
  getAllPostViews: jest.fn(),
  getBookshelfEntries: mockGetBookshelfEntries,
  getBlogCommentCounts: jest.fn(),
  getReadingListEntries: mockGetReadingListEntries,
  updateBookshelfEntry: mockUpdateBookshelfEntry,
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
