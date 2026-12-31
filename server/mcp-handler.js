require('./loadEnv');

const packageJson = require('../package.json');
const {
  createBookshelfEntry,
  createReadingListEntry,
  createHttpError,
  deleteBookshelfEntry,
  deleteReadingListEntry,
  getAllPostViews,
  getBookshelfEntries,
  getBlogCommentCounts,
  getReadingListEntries,
  updateBookshelfEntry,
  updateReadingListEntry,
} = require('./db');
const { READING_LIST_SUMMARY_MARKDOWN_MAX_LENGTH } = require('./reading-list-limits');
const {
  createExcerpt,
  getStaticSiteContent,
  renderAboutMarkdown,
  renderBlogIndexMarkdown,
  renderBlogPostMarkdown,
  renderExperienceMarkdown,
  renderNewsMarkdown,
  renderSimpleTimelineMarkdown,
} = require('./site-content');

const SERVER_NAME = 'dmytro_website';
const SERVER_TITLE = 'Dmytro Omelian Website MCP';
const SERVER_DESCRIPTION = "Public MCP server for Dmytro Omelian\u2019s profile, timeline, blog, bookshelf, and reading list. Reading status, private notes and writes require an admin API key.";
const RESOURCE_SCHEME = 'portfolio';
const DEFAULT_PROTOCOL_VERSION = '2025-03-26';
const LATEST_PROTOCOL_VERSION = '2025-11-25';
const SUPPORTED_PROTOCOL_VERSIONS = [LATEST_PROTOCOL_VERSION, DEFAULT_PROTOCOL_VERSION];
const JSON_RPC_VERSION = '2.0';
const JSON_RPC_INVALID_REQUEST = -32600;
const JSON_RPC_METHOD_NOT_FOUND = -32601;
const JSON_RPC_INVALID_PARAMS = -32602;
const JSON_RPC_INTERNAL_ERROR = -32603;
const MCP_RESOURCE_NOT_FOUND = -32002;
const MCP_TOOL_EXECUTION_ERROR = -32010;

const RESOURCE_DEFINITIONS = [
  {
    uri: `${RESOURCE_SCHEME}://rules`,
    name: 'rules',
    title: 'Usage rules',
    description: 'Ground rules for consuming this public profile server.',
    mimeType: 'text/markdown',
  },
  {
    uri: `${RESOURCE_SCHEME}://about`,
    name: 'about',
    title: 'About Dmytro Omelian',
    description: 'Core profile facts and public links.',
    mimeType: 'text/markdown',
  },
  {
    uri: `${RESOURCE_SCHEME}://experience`,
    name: 'experience',
    title: 'Experience timeline',
    description: 'Education, work experience, and internships.',
    mimeType: 'text/markdown',
  },
  {
    uri: `${RESOURCE_SCHEME}://news`,
    name: 'news',
    title: 'Recent updates',
    description: 'Chronological public updates about work, writing, and milestones.',
    mimeType: 'text/markdown',
  },
  {
    uri: `${RESOURCE_SCHEME}://achievements`,
    name: 'achievements',
    title: 'Achievements',
    description: 'Selected public achievements and competitions.',
    mimeType: 'text/markdown',
  },
  {
    uri: `${RESOURCE_SCHEME}://activities`,
    name: 'activities',
    title: 'Activities',
    description: 'Community activities and side involvement.',
    mimeType: 'text/markdown',
  },
  {
    uri: `${RESOURCE_SCHEME}://blog/index`,
    name: 'blog_index',
    title: 'Blog index',
    description: 'List of published blog posts with previews and public stats.',
    mimeType: 'text/markdown',
  },
  {
    uri: `${RESOURCE_SCHEME}://bookshelf`,
    name: 'bookshelf',
    title: 'Bookshelf',
    description: 'Personal bookshelf with topic tags. Reading status is available to admins only.',
    mimeType: 'text/markdown',
  },
];

const RESOURCE_TEMPLATE_DEFINITIONS = [
  {
    name: 'blog_post',
    title: 'Blog post',
    uriTemplate: `${RESOURCE_SCHEME}://blog/{slug}`,
    description: 'Read a specific blog post by slug.',
    mimeType: 'text/markdown',
  },
];

const PROMPT_DEFINITIONS = [
  {
    name: 'site_rules',
    title: 'Website usage rules',
    description: 'Ground rules for using this portfolio MCP server as context.',
    arguments: [],
  },
  {
    name: 'introduce_dmytro',
    title: 'Introduce Dmytro',
    description: 'Compose an introduction using the profile and experience context.',
    arguments: [
      {
        name: 'audience',
        description: 'Target audience such as employer, collaborator, founder, or event organizer.',
        required: false,
      },
    ],
  },
];

const TOOL_DEFINITIONS = [
  {
    name: 'get_profile_overview',
    title: 'Get profile overview',
    description: 'Return the high-level profile, recent updates, achievements, and public links.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'get_experience_timeline',
    title: 'Get experience timeline',
    description: 'Return education, work experience, and internships.',
    inputSchema: {
      type: 'object',
      properties: {
        includeInternships: {
          type: 'boolean',
          description: 'Whether to include courses and internships.',
          default: true,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_blog_posts',
    title: 'List blog posts',
    description: 'List blog posts with previews and public stats.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          description: 'Maximum number of posts to return.',
          minimum: 1,
          maximum: 50,
          default: 20,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_blog_post',
    title: 'Get blog post',
    description: 'Return a specific blog post by slug.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description: 'Blog post slug.',
        },
      },
      required: ['slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_bookshelf',
    title: 'Get bookshelf',
    description: 'Return books from the personal bookshelf, optionally filtered by tag. Reading status and status filters require an admin API key.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          description: 'Filter by reading status. Requires an admin API key.',
          enum: ['active', 'want_to_read', 'backlog'],
        },
        tag: {
          type: 'string',
          description: 'Filter by tag name (case-insensitive).',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of books to return.',
          minimum: 1,
          maximum: 500,
          default: 100,
        },
        includePrivateNotes: {
          type: 'boolean',
          description: 'Include private bookshelf notes. Requires x-admin-key or Authorization: Bearer <key>.',
          default: false,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'add_missing_bookshelf_books',
    title: 'Add missing bookshelf books',
    description: 'Create missing bookshelf entries (backlog by default) only when normalized title+author is not already present. Requires an admin API key.',
    inputSchema: {
      type: 'object',
      properties: {
        books: {
          type: 'array',
          minItems: 1,
          maxItems: 50,
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', minLength: 1, maxLength: 200 },
              author: { type: 'string', minLength: 1, maxLength: 200 },
              status: { type: 'string', enum: ['active', 'want_to_read', 'backlog'], default: 'backlog' },
              isOnline: { type: 'boolean', default: false },
              url: { type: 'string', maxLength: 2000 },
              sortOrder: { type: 'integer', default: 0 },
              tags: { type: 'array', items: { type: 'string' }, maxItems: 50 },
              internalNotes: { type: 'string', maxLength: 20000 },
            },
            required: ['title', 'author'],
            additionalProperties: false,
          },
        },
        dryRun: { type: 'boolean', default: false },
      },
      required: ['books'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_bookshelf_book',
    title: 'Update bookshelf book',
    description: 'Update one bookshelf entry by numeric id. Requires an admin API key.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'integer', minimum: 1 },
        title: { type: 'string', minLength: 1, maxLength: 200 },
        author: { type: 'string', minLength: 1, maxLength: 200 },
        status: { type: 'string', enum: ['active', 'want_to_read', 'backlog'] },
        isOnline: { type: 'boolean' },
        url: { type: ['string', 'null'], maxLength: 2000 },
        sortOrder: { type: 'integer' },
        tags: { type: 'array', items: { type: 'string' }, maxItems: 50 },
        internalNotes: { type: 'string', maxLength: 20000 },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_bookshelf_books',
    title: 'Delete bookshelf books',
    description: 'Delete bookshelf entries by numeric id. Defaults to a dry run and requires an admin API key.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', minItems: 1, maxItems: 50, items: { type: 'integer', minimum: 1 } },
        dryRun: { type: 'boolean', default: true },
      },
      required: ['ids'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_missing_reading_list_books',
    title: 'Add missing reading-list books',
    description: 'Create reading-list entries for books that are not already present by title+author or slug. Requires x-admin-key or Authorization: Bearer <key>.',
    inputSchema: {
      type: 'object',
      properties: {
        books: {
          type: 'array',
          description: 'Books to add if missing.',
          minItems: 1,
          maxItems: 50,
          items: {
            type: 'object',
            properties: {
              year: {
                type: 'integer',
                description: 'Reading-list year.',
                minimum: 1,
              },
              title: {
                type: 'string',
                description: 'Book title in the visible/original language of the edition.',
                minLength: 1,
                maxLength: 200,
              },
              author: {
                type: 'string',
                description: 'Book author in the visible/original language of the edition.',
                minLength: 1,
                maxLength: 200,
              },
              slug: {
                type: 'string',
                description: 'Optional URL slug. If omitted, a unique slug is generated from the title.',
                maxLength: 160,
              },
              summaryMarkdown: {
                type: 'string',
                description: 'Optional reading summary in Markdown.',
                maxLength: READING_LIST_SUMMARY_MARKDOWN_MAX_LENGTH,
              },
              relatedPostSlug: {
                type: 'string',
                description: 'Optional related blog slug, /blog/... path, or URL.',
                maxLength: 2048,
              },
              relatedPostLabel: {
                type: 'string',
                description: 'Optional label for the related blog post link.',
                maxLength: 120,
              },
              finishedOn: {
                type: 'string',
                description: 'Optional finish date, preferably YYYY-MM-DD.',
              },
              score: {
                type: 'number',
                description: 'Optional score from 0 to 5.',
                minimum: 0,
                maximum: 5,
              },
              sortOrder: {
                type: 'integer',
                description: 'Optional year-local sort order. Defaults to the end of the year.',
              },
            },
            required: ['year', 'title', 'author'],
            additionalProperties: false,
          },
        },
        dryRun: {
          type: 'boolean',
          description: 'Preview which books would be created without writing to the database.',
          default: false,
        },
      },
      required: ['books'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_reading_list_books',
    title: 'Delete reading-list books',
    description: 'Delete reading-list entries matched exactly by normalized title+author or by slug. Defaults to a dry run and requires x-admin-key or Authorization: Bearer <key>.',
    inputSchema: {
      type: 'object',
      properties: {
        books: {
          type: 'array',
          description: 'Books to delete when an exact match exists.',
          minItems: 1,
          maxItems: 50,
          items: {
            type: 'object',
            properties: {
              title: {
                type: 'string',
                description: 'Book title in the visible/original language of the edition.',
                minLength: 1,
                maxLength: 200,
              },
              author: {
                type: 'string',
                description: 'Book author in the visible/original language of the edition.',
                minLength: 1,
                maxLength: 200,
              },
              slug: {
                type: 'string',
                description: 'Optional exact URL slug.',
                maxLength: 160,
              },
            },
            required: ['title', 'author'],
            additionalProperties: false,
          },
        },
        dryRun: {
          type: 'boolean',
          description: 'Preview which books would be deleted without writing to the database.',
          default: true,
        },
      },
      required: ['books'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_reading_list',
    title: 'Get reading list',
    description: 'Return reading-list books with their numeric ids and scores. Can filter by year and optionally include saved summary notes.',
    inputSchema: {
      type: 'object',
      properties: {
        year: {
          type: 'integer',
          description: 'Only return books from this reading-list year.',
          minimum: 1,
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of books to return.',
          minimum: 1,
          maximum: 500,
          default: 100,
        },
        includeNotes: {
          type: 'boolean',
          description: 'Include each book\'s saved summary Markdown. Defaults to false for compact responses.',
          default: false,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'update_reading_list_book',
    title: 'Update reading-list book',
    description: 'Update the score and/or summary Markdown of one reading-list entry by numeric id. Omit a field to keep it unchanged; pass null to clear it. Requires an admin API key.',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'integer',
          description: 'Reading-list entry id.',
          minimum: 1,
        },
        score: {
          type: ['number', 'null'],
          description: 'New score from 0 to 5, or null to clear the score. Omit to keep the current score.',
          minimum: 0,
          maximum: 5,
        },
        summaryMarkdown: {
          type: ['string', 'null'],
          description: 'New summary Markdown, or null to clear it. Omit to keep the current summary.',
          maxLength: READING_LIST_SUMMARY_MARKDOWN_MAX_LENGTH,
        },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'search_site_content',
    title: 'Search site content',
    description: 'Search across about, experience, news, blog, and bookshelf content.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of matches to return.',
          minimum: 1,
          maximum: 25,
          default: 8,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
];

function getHeaderValue(headers, headerName) {
  if (!headers) {
    return '';
  }

  if (typeof headers.get === 'function') {
    return String(headers.get(headerName) || '').trim();
  }

  const matchingKey = Object.keys(headers).find(
    (key) => key.toLowerCase() === headerName.toLowerCase(),
  );
  const headerValue = matchingKey ? headers[matchingKey] : '';
  const normalizedValue = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  return String(normalizedValue || '').trim();
}

function getAdminKeyFromHeaders(headers) {
  const directKey = getHeaderValue(headers, 'x-admin-key');

  if (directKey) {
    return directKey;
  }

  const authorization = getHeaderValue(headers, 'authorization');
  const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);

  return bearerMatch ? bearerMatch[1].trim() : '';
}

function hasPrivateMcpAccess(headers) {
  const adminApiKey = (process.env.ADMIN_API_KEY || '').trim();

  if (!adminApiKey) {
    return false;
  }

  return getAdminKeyFromHeaders(headers) === adminApiKey;
}

function ensurePrivateMcpAccess(headers) {
  if (!hasPrivateMcpAccess(headers)) {
    throw createHttpError(401, 'Private MCP access requires a valid admin API key.');
  }
}

function normalizeHostname(hostname) {
  return String(hostname || '').trim().toLowerCase().replace(/^\[(.*)\]$/, '$1');
}

function isLocalHostname(hostname) {
  const normalizedHostname = normalizeHostname(hostname);

  return (
    normalizedHostname === 'localhost'
    || normalizedHostname === '127.0.0.1'
    || normalizedHostname === '::1'
    || normalizedHostname.endsWith('.localhost')
  );
}

function validateOrigin(headers, requestUrl) {
  const rawOrigin = getHeaderValue(headers, 'origin');

  if (!rawOrigin) {
    return;
  }

  let originUrl;

  try {
    originUrl = new URL(rawOrigin);
  } catch (error) {
    throw createHttpError(403, 'Origin header is invalid.');
  }

  const requestHostname = normalizeHostname(requestUrl.hostname);
  const originHostname = normalizeHostname(originUrl.hostname);

  if (originHostname === requestHostname) {
    return;
  }

  if (isLocalHostname(originHostname) && isLocalHostname(requestHostname)) {
    return;
  }

  throw createHttpError(403, 'Origin header is not allowed.');
}

function normalizeBoolean(value, fallback = false) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (value === 'true' || value === '1') {
    return true;
  }

  if (value === 'false' || value === '0') {
    return false;
  }

  return fallback;
}

function normalizeLimit(value, fallback, { min = 1, max = 50 } = {}) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    throw createHttpError(400, 'limit must be a number.');
  }

  return Math.max(min, Math.min(max, Math.trunc(numericValue)));
}

function normalizeRequiredInteger(value, fieldName, { min, max } = {}) {
  if (value === undefined || value === null || value === '') {
    throw createHttpError(400, `${fieldName} is required.`);
  }

  const numericValue = Number(value);

  if (!Number.isInteger(numericValue)) {
    throw createHttpError(400, `${fieldName} must be an integer.`);
  }

  if (min !== undefined && numericValue < min) {
    throw createHttpError(400, `${fieldName} must be at least ${min}.`);
  }

  if (max !== undefined && numericValue > max) {
    throw createHttpError(400, `${fieldName} must be at most ${max}.`);
  }

  return numericValue;
}

function normalizeOptionalInteger(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  return normalizeRequiredInteger(value, fieldName);
}

function normalizeRequiredText(value, fieldName, { maxLength } = {}) {
  const normalizedValue = String(value ?? '').trim();

  if (!normalizedValue) {
    throw createHttpError(400, `${fieldName} is required.`);
  }

  if (maxLength && normalizedValue.length > maxLength) {
    throw createHttpError(400, `${fieldName} must be at most ${maxLength} characters.`);
  }

  return normalizedValue;
}

function normalizeOptionalText(value, fieldName, { maxLength } = {}) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const normalizedValue = String(value).trim();

  if (!normalizedValue) {
    return undefined;
  }

  if (maxLength && normalizedValue.length > maxLength) {
    throw createHttpError(400, `${fieldName} must be at most ${maxLength} characters.`);
  }

  return normalizedValue;
}

function slugifyReadingListValue(input) {
  return String(input ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]+/gu, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeReadingListDuplicatePart(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getReadingListDuplicateKey(book) {
  return [
    normalizeReadingListDuplicatePart(book.title),
    normalizeReadingListDuplicatePart(book.author),
  ].join('::');
}

function getUniqueReadingListSlug(book, usedSlugs) {
  const explicitSlug = normalizeOptionalText(book.slug, 'slug', { maxLength: 160 });
  const baseSlug = slugifyReadingListValue(explicitSlug || book.title) || 'book';
  const authorSlug = slugifyReadingListValue(book.author);
  let candidate = baseSlug;

  if (!explicitSlug && usedSlugs.has(candidate) && authorSlug) {
    candidate = `${baseSlug}-${authorSlug}`.slice(0, 150).replace(/-+$/g, '');
  }

  let uniqueSlug = candidate;
  let suffix = 2;

  while (usedSlugs.has(uniqueSlug)) {
    const suffixText = `-${suffix}`;
    uniqueSlug = `${candidate.slice(0, 160 - suffixText.length).replace(/-+$/g, '')}${suffixText}`;
    suffix += 1;
  }

  return uniqueSlug;
}

function normalizeReadingListScoreInput(value) {
  if (value === null) {
    return null;
  }

  if (value === undefined || value === '') {
    throw createHttpError(400, 'score is required; use null to clear it.');
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw createHttpError(400, 'score must be a number between 0 and 5.');
  }

  const numericValue = value;

  if (numericValue < 0 || numericValue > 5) {
    throw createHttpError(400, 'score must be between 0 and 5.');
  }

  return numericValue;
}

function normalizeReadingListSummaryMarkdownInput(value) {
  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw createHttpError(400, 'summaryMarkdown must be a string or null.');
  }

  const normalizedValue = value.trim();

  if (normalizedValue.length > READING_LIST_SUMMARY_MARKDOWN_MAX_LENGTH) {
    throw createHttpError(400, `summaryMarkdown must be at most ${READING_LIST_SUMMARY_MARKDOWN_MAX_LENGTH} characters.`);
  }

  return normalizedValue || null;
}

function normalizeReadingListUpdatePayload(args = {}) {
  const payload = {};
  let hasEditableField = false;

  if (args.summaryMarkdown !== undefined) {
    payload.summaryMarkdown = normalizeReadingListSummaryMarkdownInput(args.summaryMarkdown);
    hasEditableField = true;
  }

  if (args.score !== undefined) {
    payload.score = normalizeReadingListScoreInput(args.score);
    hasEditableField = true;
  }

  if (!hasEditableField) {
    throw createHttpError(400, 'At least one of score or summaryMarkdown is required.');
  }

  return payload;
}

function normalizeReadingListBookPayload(book, index, usedSlugs) {
  if (!book || typeof book !== 'object' || Array.isArray(book)) {
    throw createHttpError(400, `books[${index}] must be an object.`);
  }

  const payload = {
    year: normalizeRequiredInteger(book.year, `books[${index}].year`, { min: 1 }),
    title: normalizeRequiredText(book.title, `books[${index}].title`, { maxLength: 200 }),
    author: normalizeRequiredText(book.author, `books[${index}].author`, { maxLength: 200 }),
  };

  payload.slug = getUniqueReadingListSlug({
    ...book,
    title: payload.title,
    author: payload.author,
  }, usedSlugs);

  const summaryMarkdown = normalizeOptionalText(book.summaryMarkdown, `books[${index}].summaryMarkdown`, { maxLength: READING_LIST_SUMMARY_MARKDOWN_MAX_LENGTH });
  const relatedPostSlug = normalizeOptionalText(book.relatedPostSlug, `books[${index}].relatedPostSlug`, { maxLength: 2048 });
  const relatedPostLabel = normalizeOptionalText(book.relatedPostLabel, `books[${index}].relatedPostLabel`, { maxLength: 120 });
  const finishedOn = normalizeOptionalText(book.finishedOn, `books[${index}].finishedOn`);
  const score = book.score === undefined || book.score === null || book.score === ''
    ? undefined
    : Number(book.score);
  const sortOrder = normalizeOptionalInteger(book.sortOrder, `books[${index}].sortOrder`);

  if (score !== undefined && (!Number.isFinite(score) || score < 0 || score > 5)) {
    throw createHttpError(400, `books[${index}].score must be between 0 and 5.`);
  }

  if (summaryMarkdown !== undefined) payload.summaryMarkdown = summaryMarkdown;
  if (relatedPostSlug !== undefined) payload.relatedPostSlug = relatedPostSlug;
  if (relatedPostLabel !== undefined) payload.relatedPostLabel = relatedPostLabel;
  if (finishedOn !== undefined) payload.finishedOn = finishedOn;
  if (score !== undefined) payload.score = score;
  if (sortOrder !== undefined) payload.sortOrder = sortOrder;

  return payload;
}

function toMarkdownList(title, items, formatter) {
  return [
    `# ${title}`,
    '',
    ...(items.length > 0 ? items.map(formatter) : ['No items found.']),
  ].join('\n');
}

function createTextContent(text) {
  return {
    type: 'text',
    text,
  };
}

function createTextResource(uri, text, mimeType = 'text/markdown') {
  return {
    uri,
    mimeType,
    text,
  };
}

function createResourceLink(uri, name, title, description, mimeType = 'text/markdown') {
  return {
    type: 'resource_link',
    uri,
    name,
    title,
    description,
    mimeType,
  };
}

function createEmbeddedResource(uri, text, mimeType = 'text/markdown') {
  return {
    type: 'resource',
    resource: createTextResource(uri, text, mimeType),
  };
}

function createToolResult({ text, structuredContent, resourceLinks = [], isError = false }) {
  return {
    content: [
      createTextContent(text),
      ...resourceLinks,
    ],
    structuredContent,
    ...(isError ? { isError: true } : {}),
  };
}

function createJsonRpcSuccess(id, result) {
  return {
    jsonrpc: JSON_RPC_VERSION,
    id,
    result,
  };
}

function createJsonRpcError(id, code, message, data) {
  return {
    jsonrpc: JSON_RPC_VERSION,
    ...(id !== undefined ? { id } : {}),
    error: {
      code,
      message,
      ...(data !== undefined ? { data } : {}),
    },
  };
}

function createResponse(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      'Cache-Control': 'no-store',
      ...headers,
    },
    body,
  };
}

function createJsonResponse(statusCode, payload, headers = {}) {
  return createResponse(
    statusCode,
    JSON.stringify(payload),
    {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  );
}

function createEmptyResponse(statusCode, headers = {}) {
  return createResponse(statusCode, '', headers);
}

function getResponseProtocolVersion(headers) {
  const requestedVersion = getHeaderValue(headers, 'MCP-Protocol-Version');

  if (!requestedVersion) {
    return DEFAULT_PROTOCOL_VERSION;
  }

  if (!SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)) {
    throw createHttpError(400, 'Unsupported MCP-Protocol-Version header.');
  }

  return requestedVersion;
}

function negotiateProtocolVersion(requestedVersion) {
  const normalizedRequestedVersion = String(requestedVersion || '').trim();

  if (!normalizedRequestedVersion) {
    return LATEST_PROTOCOL_VERSION;
  }

  if (SUPPORTED_PROTOCOL_VERSIONS.includes(normalizedRequestedVersion)) {
    return normalizedRequestedVersion;
  }

  return LATEST_PROTOCOL_VERSION;
}

function getServerInstructions() {
  return [
    'Use this server as public context about Dmytro Omelian.',
    'Reading status, private bookshelf notes and bookshelf/reading-list write tools are available only when the request includes a valid admin API key.',
    'Use get_reading_list to find reading-list book ids and current scores before calling update_reading_list_book; pass includeNotes to read saved summaries.',
    'Prefer exact dates and distinguish between blog posts, reading notes, and career timeline items.',
    'If information is not present in the resources or tool results, say so instead of guessing.',
  ].join(' ');
}

function buildRulesMarkdown() {
  return [
    '# Usage rules',
    '',
    '- Public resources and tools are read-only.',
    '- Reading status, private notes and writes require a valid admin API key.',
    '- Prefer exact dates when summarizing experience, updates, or blog posts.',
    '- If information is missing from the provided resources or tool results, say so explicitly.',
    '- When possible, cite the resource URI or tool result you used.',
  ].join('\n');
}

const BOOKSHELF_STATUS_LABELS = {
  active: 'In progress',
  want_to_read: 'Next to read',
  backlog: 'Backlog',
};

const BOOKSHELF_STATUS_ORDER = ['active', 'want_to_read', 'backlog'];

function renderBookshelfMarkdown(entries, { statusFilter, tagFilter, includeStatus = false, includePrivateNotes = false } = {}) {
  if (entries.length === 0) {
    const filters = [statusFilter, tagFilter].filter(Boolean).join(', ');
    return filters
      ? `# Bookshelf\n\nNo books found matching: ${filters}.`
      : '# Bookshelf\n\nNo books on the shelf yet.';
  }

  const title = statusFilter || tagFilter
    ? `# Bookshelf (filtered: ${[statusFilter, tagFilter].filter(Boolean).join(', ')})`
    : `# Bookshelf (${entries.length} books)`;

  function renderBook(entry) {
    const tags = entry.tags?.length ? ` [${entry.tags.join(', ')}]` : '';
    const online = entry.isOnline ? ' (online)' : '';
    const notes = includePrivateNotes && entry.internalNotes
      ? `\n  - Private notes: ${entry.internalNotes.replace(/\n+/g, '\n    ')}`
      : '';
    return `- **${entry.title}** — ${entry.author}${online}${tags}${notes}`;
  }

  if (!includeStatus) {
    return `${title}\n\n${entries.map(renderBook).join('\n')}`;
  }

  const sections = [title];
  for (const status of BOOKSHELF_STATUS_ORDER) {
    const group = entries.filter((entry) => entry.status === status);
    if (group.length) {
      sections.push(`## ${BOOKSHELF_STATUS_LABELS[status]} (${group.length})\n\n${group.map(renderBook).join('\n')}`);
    }
  }
  return sections.join('\n\n');
}

async function getBlogStats(posts) {
  const slugs = posts.map((post) => post.slug);

  const [viewCounts, commentCounts] = await Promise.all([
    getAllPostViews().catch(() => ({})),
    getBlogCommentCounts(slugs).catch(() => ({})),
  ]);

  return {
    viewCounts,
    commentCounts,
  };
}

async function getStaticContext() {
  const siteContent = await getStaticSiteContent();
  const blogStats = await getBlogStats(siteContent.blogPosts);
  return {
    ...siteContent,
    ...blogStats,
  };
}

async function readResource(uri, headers) {
  if (uri === `${RESOURCE_SCHEME}://bookshelf`) {
    const includeStatus = hasPrivateMcpAccess(headers);
    const allEntries = await getBookshelfEntries({ includeStatus });
    return createTextResource(uri, renderBookshelfMarkdown(allEntries, { includeStatus }));
  }

  const staticContext = await getStaticContext();

  if (uri === `${RESOURCE_SCHEME}://rules`) {
    return createTextResource(uri, buildRulesMarkdown());
  }

  if (uri === `${RESOURCE_SCHEME}://about`) {
    return createTextResource(uri, renderAboutMarkdown(staticContext.about));
  }

  if (uri === `${RESOURCE_SCHEME}://experience`) {
    return createTextResource(uri, renderExperienceMarkdown(staticContext.experience));
  }

  if (uri === `${RESOURCE_SCHEME}://news`) {
    return createTextResource(uri, renderNewsMarkdown(staticContext.news));
  }

  if (uri === `${RESOURCE_SCHEME}://achievements`) {
    return createTextResource(
      uri,
      renderSimpleTimelineMarkdown('Achievements', staticContext.achievements),
    );
  }

  if (uri === `${RESOURCE_SCHEME}://activities`) {
    return createTextResource(
      uri,
      renderSimpleTimelineMarkdown('Activities', staticContext.activities),
    );
  }

  if (uri === `${RESOURCE_SCHEME}://blog/index`) {
    return createTextResource(
      uri,
      renderBlogIndexMarkdown(staticContext.blogPosts, {
        viewCounts: staticContext.viewCounts,
        commentCounts: staticContext.commentCounts,
      }),
    );
  }

  let parsedUri;

  try {
    parsedUri = new URL(uri);
  } catch (error) {
    throw createHttpError(404, `Resource "${uri}" was not found.`);
  }

  if (parsedUri.protocol !== `${RESOURCE_SCHEME}:`) {
    throw createHttpError(404, `Resource "${uri}" was not found.`);
  }

  if (parsedUri.hostname === 'blog') {
    const slug = parsedUri.pathname.replace(/^\/+/, '').trim();
    const post = staticContext.blogPosts.find((item) => item.slug === slug);

    if (!post) {
      throw createHttpError(404, `Blog post "${slug}" was not found.`);
    }

    return createTextResource(
      uri,
      renderBlogPostMarkdown(post, {
        viewCount: staticContext.viewCounts[post.slug],
        commentCount: staticContext.commentCounts[post.slug],
      }),
    );
  }

  throw createHttpError(404, `Resource "${uri}" was not found.`);
}

async function getPrompt(name, args = {}) {
  const staticContext = await getStaticContext();

  if (name === 'site_rules') {
    return {
      description: 'Ground rules for using the website MCP server.',
      messages: [
        {
          role: 'user',
          content: createTextContent('Use these rules when working with Dmytro Omelian website data.'),
        },
        {
          role: 'user',
          content: createEmbeddedResource(`${RESOURCE_SCHEME}://rules`, buildRulesMarkdown()),
        },
      ],
    };
  }

  if (name === 'introduce_dmytro') {
    const audience = String(args.audience || '').trim() || 'a collaborator';
    const aboutMarkdown = renderAboutMarkdown(staticContext.about);
    const experienceMarkdown = renderExperienceMarkdown(staticContext.experience);

    return {
      description: 'A reusable prompt for creating a tailored introduction.',
      messages: [
        {
          role: 'user',
          content: createTextContent(
            `Write a concise introduction of Dmytro Omelian for ${audience}. Prefer exact dates, current role, and active work. If something is missing, say so.`,
          ),
        },
        {
          role: 'user',
          content: createEmbeddedResource(`${RESOURCE_SCHEME}://about`, aboutMarkdown),
        },
        {
          role: 'user',
          content: createEmbeddedResource(`${RESOURCE_SCHEME}://experience`, experienceMarkdown),
        },
      ],
    };
  }

  throw createHttpError(404, `Prompt "${name}" was not found.`);
}

function scoreText(value, query, tokens) {
  const haystack = String(value || '').toLowerCase();

  if (!haystack) {
    return 0;
  }

  let score = haystack.includes(query) ? query.length + 3 : 0;

  tokens.forEach((token) => {
    if (haystack.includes(token)) {
      score += token.length > 3 ? 2 : 1;
    }
  });

  return score;
}

async function searchSiteContent({ query, limit, includeStatus }) {
  const normalizedQuery = String(query || '').trim().toLowerCase();

  if (!normalizedQuery) {
    throw createHttpError(400, 'query is required.');
  }

  const tokens = [...new Set(normalizedQuery.split(/\s+/).filter(Boolean))];
  const staticContext = await getStaticContext();
  const searchCandidates = [];

  searchCandidates.push({
    type: 'about',
    title: 'About Dmytro Omelian',
    uri: `${RESOURCE_SCHEME}://about`,
    body: [
      staticContext.about.summary,
      staticContext.about.role,
      staticContext.about.location,
      staticContext.about.focusAreas.join(' '),
    ].join(' '),
  });

  staticContext.experience.experiences.forEach((entry) => {
    searchCandidates.push({
      type: 'experience',
      title: `${entry.title} @ ${entry.company}`,
      uri: `${RESOURCE_SCHEME}://experience`,
      body: [entry.dates, entry.title, entry.company, entry.city, ...entry.descriptions].join(' '),
    });
  });

  staticContext.experience.internships.forEach((entry) => {
    searchCandidates.push({
      type: 'experience',
      title: `${entry.title} @ ${entry.company}`,
      uri: `${RESOURCE_SCHEME}://experience`,
      body: [entry.dates, entry.title, entry.company, entry.city, ...entry.descriptions].join(' '),
    });
  });

  staticContext.news.forEach((item) => {
    searchCandidates.push({
      type: 'news',
      title: item.date,
      uri: `${RESOURCE_SCHEME}://news`,
      body: [item.date, item.description, item.suffix].join(' '),
    });
  });

  staticContext.blogPosts.forEach((post) => {
    searchCandidates.push({
      type: 'blog',
      title: post.title,
      uri: post.externalUrl || `${RESOURCE_SCHEME}://blog/${post.slug}`,
      body: [
        post.date,
        post.title,
        post.preview,
        post.externalUrl,
        post.externalStats ? JSON.stringify(post.externalStats) : '',
        ...post.content.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))),
      ].join(' '),
    });
  });

  const bookshelfEntries = await getBookshelfEntries({ includeStatus }).catch(() => []);

  bookshelfEntries.forEach((entry) => {
    searchCandidates.push({
      type: 'bookshelf',
      title: `${entry.title} — ${entry.author}`,
      uri: `${RESOURCE_SCHEME}://bookshelf`,
      body: [entry.title, entry.author, ...(includeStatus ? [entry.status] : []), ...(entry.tags || [])].join(' '),
    });
  });

  return searchCandidates
    .map((candidate) => ({
      ...candidate,
      score: scoreText(candidate.body, normalizedQuery, tokens),
      excerpt: createExcerpt(candidate.body, normalizedQuery),
    }))
    .filter((candidate) => candidate.score > 0)
    .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title))
    .slice(0, limit);
}

function createReadingListBookReference(book) {
  return {
    id: book.id ?? null,
    year: book.year,
    title: book.title,
    author: book.author,
    slug: book.slug,
    score: book.score ?? null,
  };
}

function formatReadingListBookLine(book) {
  return `- ${book.year}: **${book.title}** — ${book.author} (${book.slug})`;
}

function formatReadingListBookDetailLine(book) {
  const score = book.score === null || book.score === undefined ? 'unrated' : `score: ${book.score}`;
  return `- [id ${book.id}] ${book.year}: **${book.title}** — ${book.author} (${book.slug}) — ${score}`;
}

function renderReadingListMarkdown(books, { yearFilter, includeNotes = false } = {}) {
  if (books.length === 0) {
    return yearFilter
      ? `# Reading list\n\nNo books found for ${yearFilter}.`
      : '# Reading list\n\nNo books on the reading list yet.';
  }

  return [
    yearFilter ? `# Reading list (${yearFilter})` : '# Reading list',
    '',
    ...books.map((book) => {
      const line = formatReadingListBookDetailLine(book);

      if (!includeNotes || !book.summaryMarkdown) {
        return line;
      }

      return `${line}\n\n${book.summaryMarkdown}`;
    }),
  ].join('\n');
}

function getBookshelfDuplicateKey(book) {
  return getReadingListDuplicateKey(book);
}

function createBookshelfBookReference(book) {
  return {
    id: book.id ?? null,
    title: book.title,
    author: book.author,
    status: book.status || 'backlog',
    isOnline: Boolean(book.isOnline),
    url: book.url || null,
    sortOrder: Number.isInteger(book.sortOrder) ? book.sortOrder : 0,
    tags: Array.isArray(book.tags) ? book.tags : [],
  };
}

function normalizeBookshelfTags(tags, fieldName) {
  if (tags === undefined) {
    return [];
  }

  if (!Array.isArray(tags)) {
    throw createHttpError(400, `${fieldName} must be an array.`);
  }

  if (tags.length > 50) {
    throw createHttpError(400, `${fieldName} can include at most 50 tags.`);
  }

  const normalizedTags = tags.map((tag, index) =>
    normalizeRequiredText(tag, `${fieldName}[${index}]`, { maxLength: 100 })
  );

  return [...new Set(normalizedTags.map((tag) => tag.toLowerCase()))];
}

function normalizeBookshelfPayload(book, index) {
  if (!book || typeof book !== 'object' || Array.isArray(book)) {
    throw createHttpError(400, `books[${index}] must be an object.`);
  }

  const status = book.status === undefined ? 'backlog' : String(book.status);
  if (!['active', 'want_to_read', 'backlog'].includes(status)) {
    throw createHttpError(400, `books[${index}].status is invalid.`);
  }

  const tags = normalizeBookshelfTags(book.tags, `books[${index}].tags`);

  return {
    title: normalizeRequiredText(book.title, `books[${index}].title`, { maxLength: 200 }),
    author: normalizeRequiredText(book.author, `books[${index}].author`, { maxLength: 200 }),
    status,
    isOnline: normalizeBoolean(book.isOnline, false),
    url: normalizeOptionalText(book.url, `books[${index}].url`, { maxLength: 2000 }) || null,
    sortOrder: normalizeOptionalInteger(book.sortOrder, `books[${index}].sortOrder`) ?? 0,
    tags,
    internalNotes: normalizeOptionalText(book.internalNotes, `books[${index}].internalNotes`, { maxLength: 20000 }) || '',
  };
}

async function addMissingBookshelfBooks(args = {}, context = {}) {
  ensurePrivateMcpAccess(context.headers);
  if (!Array.isArray(args.books) || args.books.length === 0 || args.books.length > 50) {
    throw createHttpError(400, 'books must be an array with 1 to 50 books.');
  }

  const dryRun = normalizeBoolean(args.dryRun, false);
  const existingBooks = await getBookshelfEntries({ includeInternalNotes: true });
  const booksByKey = new Map(existingBooks.map((book) => [getBookshelfDuplicateKey(book), book]));
  const skipped = [];
  const candidates = [];

  args.books.forEach((book, index) => {
    const payload = normalizeBookshelfPayload(book, index);
    const duplicateKey = getBookshelfDuplicateKey(payload);
    if (booksByKey.has(duplicateKey)) {
      skipped.push({
        index,
        reason: 'title_author_match',
        input: createBookshelfBookReference(payload),
        existingBook: createBookshelfBookReference(booksByKey.get(duplicateKey)),
      });
      return;
    }
    candidates.push({ index, payload });
    booksByKey.set(duplicateKey, payload);
  });

  const created = [];
  const failed = [];
  if (!dryRun) {
    for (const candidate of candidates) {
      try {
        const book = await createBookshelfEntry(candidate.payload);
        created.push({ index: candidate.index, book: createBookshelfBookReference(book) });
      } catch (error) {
        failed.push({ index: candidate.index, input: candidate.payload, error: error.message });
      }
    }
  }

  const wouldCreate = candidates.map(({ index, payload }) => ({
    index,
    book: createBookshelfBookReference(payload),
  }));
  return createToolResult({
    text: dryRun
      ? `Would create ${wouldCreate.length} missing bookshelf book(s); skipped ${skipped.length}.`
      : `Created ${created.length} missing bookshelf book(s); skipped ${skipped.length}; failed ${failed.length}.`,
    structuredContent: {
      dryRun,
      requestedCount: args.books.length,
      createdCount: created.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      wouldCreate: dryRun ? wouldCreate : [],
      created,
      skipped,
      failed,
    },
  });
}

async function updateBookshelfBook(args = {}, context = {}) {
  ensurePrivateMcpAccess(context.headers);
  const id = normalizeRequiredInteger(args.id, 'id', { min: 1 });
  const editableFields = ['title', 'author', 'status', 'isOnline', 'url', 'sortOrder', 'tags', 'internalNotes'];
  const payload = Object.fromEntries(editableFields
    .filter((field) => Object.prototype.hasOwnProperty.call(args, field))
    .map((field) => [field, args[field]]));
  if (payload.tags !== undefined) {
    payload.tags = normalizeBookshelfTags(payload.tags, 'tags');
  }
  if (Object.keys(payload).length === 0) {
    throw createHttpError(400, 'At least one editable field is required.');
  }
  const updatedBook = await updateBookshelfEntry(id, payload);
  if (!updatedBook) {
    throw createHttpError(404, `Bookshelf entry ${id} was not found.`);
  }
  return createToolResult({
    text: `Updated **${updatedBook.title}** — ${updatedBook.author}.`,
    structuredContent: { book: createBookshelfBookReference(updatedBook) },
  });
}

async function deleteBookshelfBooks(args = {}, context = {}) {
  ensurePrivateMcpAccess(context.headers);
  if (!Array.isArray(args.ids) || args.ids.length === 0 || args.ids.length > 50) {
    throw createHttpError(400, 'ids must be an array with 1 to 50 ids.');
  }
  const ids = [...new Set(args.ids.map((id, index) =>
    normalizeRequiredInteger(id, `ids[${index}]`, { min: 1 })
  ))];
  const dryRun = normalizeBoolean(args.dryRun, true);
  const existingBooks = await getBookshelfEntries({ includeInternalNotes: true });
  const booksById = new Map(existingBooks.map((book) => [book.id, book]));
  const matched = ids.filter((id) => booksById.has(id)).map((id) => createBookshelfBookReference(booksById.get(id)));
  const skipped = ids.filter((id) => !booksById.has(id)).map((id) => ({ id, reason: 'not_found' }));
  const deleted = [];
  const failed = [];
  if (!dryRun) {
    for (const book of matched) {
      try {
        if (await deleteBookshelfEntry(book.id)) deleted.push(book);
        else skipped.push({ id: book.id, reason: 'already_deleted' });
      } catch (error) {
        failed.push({ book, error: error.message });
      }
    }
  }
  return createToolResult({
    text: dryRun
      ? `Would delete ${matched.length} bookshelf book(s); skipped ${skipped.length}.`
      : `Deleted ${deleted.length} bookshelf book(s); skipped ${skipped.length}; failed ${failed.length}.`,
    structuredContent: {
      dryRun,
      wouldDelete: dryRun ? matched : [],
      deleted,
      skipped,
      failed,
    },
  });
}

async function addMissingReadingListBooks(args = {}, context = {}) {
  ensurePrivateMcpAccess(context.headers);

  if (!Array.isArray(args.books)) {
    throw createHttpError(400, 'books must be an array.');
  }

  if (args.books.length === 0) {
    throw createHttpError(400, 'books must include at least one book.');
  }

  if (args.books.length > 50) {
    throw createHttpError(400, 'books can include at most 50 books.');
  }

  const dryRun = normalizeBoolean(args.dryRun, false);
  const existingBooks = await getReadingListEntries();
  const duplicateBooksByKey = new Map();
  const usedSlugs = new Set();

  existingBooks.forEach((book) => {
    duplicateBooksByKey.set(getReadingListDuplicateKey(book), book);
    if (book.slug) {
      usedSlugs.add(String(book.slug));
    }
  });

  const skipped = [];
  const candidates = [];

  args.books.forEach((book, index) => {
    if (!book || typeof book !== 'object' || Array.isArray(book)) {
      throw createHttpError(400, `books[${index}] must be an object.`);
    }

    const title = normalizeRequiredText(book.title, `books[${index}].title`, { maxLength: 200 });
    const author = normalizeRequiredText(book.author, `books[${index}].author`, { maxLength: 200 });
    const duplicateKey = getReadingListDuplicateKey({ title, author });
    const explicitSlug = normalizeOptionalText(book.slug, `books[${index}].slug`, { maxLength: 160 });
    const normalizedExplicitSlug = explicitSlug ? slugifyReadingListValue(explicitSlug) : '';

    if (duplicateBooksByKey.has(duplicateKey)) {
      skipped.push({
        index,
        reason: 'title_author_match',
        input: { title, author },
        existingBook: createReadingListBookReference(duplicateBooksByKey.get(duplicateKey)),
      });
      return;
    }

    if (normalizedExplicitSlug && usedSlugs.has(normalizedExplicitSlug)) {
      const existingBook = existingBooks.find((candidate) => candidate.slug === normalizedExplicitSlug) || null;
      skipped.push({
        index,
        reason: 'slug_match',
        input: { title, author, slug: normalizedExplicitSlug },
        ...(existingBook ? { existingBook: createReadingListBookReference(existingBook) } : {}),
      });
      return;
    }

    const payload = normalizeReadingListBookPayload(book, index, usedSlugs);
    candidates.push({ index, payload });
    duplicateBooksByKey.set(getReadingListDuplicateKey(payload), payload);
    usedSlugs.add(payload.slug);
  });

  const created = [];
  const failed = [];

  if (!dryRun) {
    for (const candidate of candidates) {
      try {
        const book = await createReadingListEntry(candidate.payload);
        created.push({
          index: candidate.index,
          book: createReadingListBookReference(book),
        });
      } catch (error) {
        failed.push({
          index: candidate.index,
          input: candidate.payload,
          error: error.message,
        });
      }
    }
  }

  const wouldCreate = candidates.map((candidate) => ({
    index: candidate.index,
    book: createReadingListBookReference(candidate.payload),
  }));

  const summaryLines = [
    dryRun ? '# Reading list dry run' : '# Reading list update',
    '',
    dryRun
      ? `Would create ${wouldCreate.length} missing book(s); skipped ${skipped.length}.`
      : `Created ${created.length} missing book(s); skipped ${skipped.length}; failed ${failed.length}.`,
  ];

  const visibleCreated = dryRun ? wouldCreate : created;

  if (visibleCreated.length > 0) {
    summaryLines.push(
      '',
      dryRun ? '## Would create' : '## Created',
      '',
      ...visibleCreated.map((item) => formatReadingListBookLine(item.book)),
    );
  }

  if (skipped.length > 0) {
    summaryLines.push(
      '',
      '## Skipped',
      '',
      ...skipped.map((item) => {
        const inputTitle = item.input?.title || item.existingBook?.title || 'Unknown title';
        const inputAuthor = item.input?.author || item.existingBook?.author || 'Unknown author';
        return `- ${inputTitle} — ${inputAuthor}: ${item.reason}`;
      }),
    );
  }

  if (failed.length > 0) {
    summaryLines.push(
      '',
      '## Failed',
      '',
      ...failed.map((item) => `- ${item.input.title} — ${item.input.author}: ${item.error}`),
    );
  }

  return createToolResult({
    text: summaryLines.join('\n'),
    structuredContent: {
      dryRun,
      requestedCount: args.books.length,
      createdCount: created.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      wouldCreate: dryRun ? wouldCreate : [],
      created,
      skipped,
      failed,
    },
  });
}

async function deleteReadingListBooks(args = {}, context = {}) {
  ensurePrivateMcpAccess(context.headers);

  if (!Array.isArray(args.books)) {
    throw createHttpError(400, 'books must be an array.');
  }

  if (args.books.length === 0) {
    throw createHttpError(400, 'books must include at least one book.');
  }

  if (args.books.length > 50) {
    throw createHttpError(400, 'books can include at most 50 books.');
  }

  const dryRun = normalizeBoolean(args.dryRun, true);
  const existingBooks = await getReadingListEntries();
  const duplicateBooksByKey = new Map();
  const booksBySlug = new Map();

  existingBooks.forEach((book) => {
    duplicateBooksByKey.set(getReadingListDuplicateKey(book), book);
    if (book.slug) {
      booksBySlug.set(String(book.slug), book);
    }
  });

  const skipped = [];
  const candidates = [];
  const matchedRecordIds = new Set();

  args.books.forEach((book, index) => {
    if (!book || typeof book !== 'object' || Array.isArray(book)) {
      throw createHttpError(400, `books[${index}] must be an object.`);
    }

    const title = normalizeRequiredText(book.title, `books[${index}].title`, { maxLength: 200 });
    const author = normalizeRequiredText(book.author, `books[${index}].author`, { maxLength: 200 });
    const explicitSlug = normalizeOptionalText(book.slug, `books[${index}].slug`, { maxLength: 160 });
    const normalizedExplicitSlug = explicitSlug ? slugifyReadingListValue(explicitSlug) : '';
    const input = {
      title,
      author,
      ...(normalizedExplicitSlug ? { slug: normalizedExplicitSlug } : {}),
    };
    const duplicateKey = getReadingListDuplicateKey(input);
    const titleAuthorMatch = duplicateBooksByKey.get(duplicateKey) || null;
    const slugMatch = normalizedExplicitSlug ? booksBySlug.get(normalizedExplicitSlug) || null : null;
    const matchedBook = titleAuthorMatch || slugMatch;

    if (!matchedBook) {
      skipped.push({
        index,
        reason: 'not_found',
        input,
        matchedRecord: null,
      });
      return;
    }

    const matchedRecord = createReadingListBookReference(matchedBook);

    if (matchedRecordIds.has(matchedRecord.id)) {
      skipped.push({
        index,
        reason: 'duplicate_request',
        input,
        matchReason: titleAuthorMatch ? 'title_author_match' : 'slug_match',
        matchedRecord,
      });
      return;
    }

    matchedRecordIds.add(matchedRecord.id);
    candidates.push({
      index,
      input,
      matchReason: titleAuthorMatch ? 'title_author_match' : 'slug_match',
      matchedRecord,
    });
  });

  const deleted = [];
  const failed = [];

  if (!dryRun) {
    for (const candidate of candidates) {
      try {
        const wasDeleted = await deleteReadingListEntry(candidate.matchedRecord.id);

        if (wasDeleted) {
          deleted.push(candidate);
        } else {
          skipped.push({
            ...candidate,
            reason: 'already_deleted',
          });
        }
      } catch (error) {
        failed.push({
          ...candidate,
          error: error.message,
        });
      }
    }
  }

  const wouldDelete = dryRun ? candidates : [];
  const visibleDeleted = dryRun ? wouldDelete : deleted;
  const summaryLines = [
    dryRun ? '# Reading list deletion dry run' : '# Reading list deletion',
    '',
    dryRun
      ? `Would delete ${wouldDelete.length} book(s); skipped ${skipped.length}.`
      : `Deleted ${deleted.length} book(s); skipped ${skipped.length}; failed ${failed.length}.`,
  ];

  if (visibleDeleted.length > 0) {
    summaryLines.push(
      '',
      dryRun ? '## Would delete' : '## Deleted',
      '',
      ...visibleDeleted.map((item) => formatReadingListBookLine(item.matchedRecord)),
    );
  }

  if (skipped.length > 0) {
    summaryLines.push(
      '',
      '## Skipped',
      '',
      ...skipped.map((item) => `- ${item.input.title} — ${item.input.author}: ${item.reason}`),
    );
  }

  if (failed.length > 0) {
    summaryLines.push(
      '',
      '## Failed',
      '',
      ...failed.map((item) => `- ${item.input.title} — ${item.input.author}: ${item.error}`),
    );
  }

  return createToolResult({
    text: summaryLines.join('\n'),
    structuredContent: {
      dryRun,
      requestedCount: args.books.length,
      wouldDeleteCount: wouldDelete.length,
      deletedCount: deleted.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      wouldDelete,
      deleted,
      skipped,
      failed,
    },
  });
}

async function getReadingList(args = {}) {
  const yearFilter = args.year === undefined || args.year === null || args.year === ''
    ? null
    : normalizeRequiredInteger(args.year, 'year', { min: 1 });
  const limit = normalizeLimit(args.limit, 100, { min: 1, max: 500 });
  const includeNotes = normalizeBoolean(args.includeNotes, false);
  const allBooks = await getReadingListEntries();
  const filteredBooks = yearFilter ? allBooks.filter((book) => book.year === yearFilter) : allBooks;
  const books = filteredBooks.slice(0, limit);

  return createToolResult({
    text: renderReadingListMarkdown(books, { yearFilter, includeNotes }),
    structuredContent: {
      totalCount: filteredBooks.length,
      returnedCount: books.length,
      yearFilter,
      includeNotes,
      books: books.map((book) => ({
        id: book.id,
        year: book.year,
        title: book.title,
        author: book.author,
        slug: book.slug,
        score: book.score ?? null,
        finishedOn: book.finishedOn ?? null,
        ...(includeNotes ? { summaryMarkdown: book.summaryMarkdown ?? null } : {}),
      })),
    },
  });
}

async function updateReadingListBook(args = {}, context = {}) {
  ensurePrivateMcpAccess(context.headers);
  const id = normalizeRequiredInteger(args.id, 'id', { min: 1 });
  const payload = normalizeReadingListUpdatePayload(args);
  const updatedBook = await updateReadingListEntry(id, payload);

  if (!updatedBook) {
    throw createHttpError(404, `Reading-list entry ${id} was not found.`);
  }

  let text;

  if (payload.summaryMarkdown === undefined) {
    text = payload.score === null
      ? `Cleared the score for **${updatedBook.title}** — ${updatedBook.author}.`
      : `Set the score for **${updatedBook.title}** — ${updatedBook.author} to ${updatedBook.score}.`;
  } else if (payload.score === undefined) {
    text = `${payload.summaryMarkdown === null ? 'Cleared' : 'Updated'} the summary for **${updatedBook.title}** — ${updatedBook.author}.`;
  } else {
    const scoreAction = payload.score === null ? 'cleared the score' : `set the score to ${updatedBook.score}`;
    const summaryAction = payload.summaryMarkdown === null ? 'cleared the summary' : 'updated the summary';
    text = `Updated **${updatedBook.title}** — ${updatedBook.author}: ${scoreAction}; ${summaryAction}.`;
  }

  return createToolResult({
    text,
    structuredContent: { book: createReadingListBookReference(updatedBook) },
  });
}

async function callTool(name, args = {}, context = {}) {
  if (name === 'add_missing_bookshelf_books') {
    return addMissingBookshelfBooks(args, context);
  }

  if (name === 'update_bookshelf_book') {
    return updateBookshelfBook(args, context);
  }

  if (name === 'delete_bookshelf_books') {
    return deleteBookshelfBooks(args, context);
  }

  if (name === 'add_missing_reading_list_books') {
    return addMissingReadingListBooks(args, context);
  }

  if (name === 'delete_reading_list_books') {
    return deleteReadingListBooks(args, context);
  }

  if (name === 'get_reading_list') {
    return getReadingList(args, context);
  }

  if (name === 'update_reading_list_book') {
    return updateReadingListBook(args, context);
  }

  if (name === 'get_bookshelf') {
    const limit = normalizeLimit(args.limit, 100, { min: 1, max: 500 });
    const statusFilter = args.status || null;
    const tagFilter = args.tag ? String(args.tag).trim().toLowerCase() : null;
    const includePrivateNotes = normalizeBoolean(args.includePrivateNotes, false);

    if (includePrivateNotes || statusFilter) {
      ensurePrivateMcpAccess(context.headers);
    }

    const includeStatus = hasPrivateMcpAccess(context.headers);
    let allEntries = await getBookshelfEntries({ includeStatus, includeInternalNotes: includePrivateNotes });

    if (statusFilter) {
      allEntries = allEntries.filter((e) => e.status === statusFilter);
    }

    if (tagFilter) {
      allEntries = allEntries.filter((e) =>
        (e.tags || []).some((t) => t.toLowerCase() === tagFilter)
      );
    }

    const entries = allEntries.slice(0, limit);

    return createToolResult({
      text: renderBookshelfMarkdown(entries, { statusFilter, tagFilter, includeStatus, includePrivateNotes }),
      structuredContent: {
        totalCount: allEntries.length,
        returnedCount: entries.length,
        ...(includeStatus ? { statusFilter } : {}),
        tagFilter,
        includePrivateNotes,
        entries: entries.map((e) => ({
          id: e.id,
          title: e.title,
          author: e.author,
          ...(includeStatus ? { status: e.status } : {}),
          isOnline: e.isOnline,
          tags: e.tags || [],
          ...(includePrivateNotes ? { internalNotes: e.internalNotes || '' } : {}),
        })),
      },
      resourceLinks: [
        createResourceLink(`${RESOURCE_SCHEME}://bookshelf`, 'bookshelf', 'Bookshelf', 'Personal bookshelf'),
      ],
    });
  }

  if (name === 'search_site_content') {
    const query = String(args.query || '').trim();
    const limit = normalizeLimit(args.limit, 8, { min: 1, max: 25 });
    const matches = await searchSiteContent({ query, limit, includeStatus: hasPrivateMcpAccess(context.headers) });

    return createToolResult({
      text: toMarkdownList('Search results', matches, (match) => `- [${match.title}](${match.uri}) [${match.type}]\n  ${match.excerpt}`),
      structuredContent: {
        query,
        matches,
      },
      resourceLinks: matches.slice(0, 5).map((match) => createResourceLink(
        match.uri,
        `${match.type}_match`,
        match.title,
        `${match.type} match`,
      )),
    });
  }

  const staticContext = await getStaticContext();

  if (name === 'get_profile_overview') {
    const overviewText = [
      renderAboutMarkdown(staticContext.about),
      '',
      renderNewsMarkdown(staticContext.news.slice(0, 8)),
      '',
      renderSimpleTimelineMarkdown('Achievements', staticContext.achievements),
      '',
      renderSimpleTimelineMarkdown('Activities', staticContext.activities),
    ].join('\n');

    return createToolResult({
      text: overviewText,
      structuredContent: {
        about: staticContext.about,
        recentNews: staticContext.news.slice(0, 8),
        achievements: staticContext.achievements,
        activities: staticContext.activities,
      },
      resourceLinks: [
        createResourceLink(`${RESOURCE_SCHEME}://about`, 'about', 'About Dmytro Omelian', 'Core profile facts'),
        createResourceLink(`${RESOURCE_SCHEME}://experience`, 'experience', 'Experience timeline', 'Career timeline and education'),
        createResourceLink(`${RESOURCE_SCHEME}://news`, 'news', 'Recent updates', 'Public timeline updates'),
      ],
    });
  }

  if (name === 'get_experience_timeline') {
    const includeInternships = normalizeBoolean(args.includeInternships, true);
    const sections = [
      '# Experience timeline',
      '',
      renderExperienceMarkdown({
        ...staticContext.experience,
        internships: includeInternships ? staticContext.experience.internships : [],
      }),
    ].join('\n');

    return createToolResult({
      text: sections,
      structuredContent: {
        education: staticContext.experience.education,
        experiences: staticContext.experience.experiences,
        internships: includeInternships ? staticContext.experience.internships : [],
      },
      resourceLinks: [
        createResourceLink(`${RESOURCE_SCHEME}://experience`, 'experience', 'Experience timeline', 'Career timeline and education'),
      ],
    });
  }

  if (name === 'list_blog_posts') {
    const limit = normalizeLimit(args.limit, 20, { min: 1, max: 50 });
    const posts = staticContext.blogPosts.slice(0, limit);

    return createToolResult({
      text: renderBlogIndexMarkdown(posts, {
        viewCounts: staticContext.viewCounts,
        commentCounts: staticContext.commentCounts,
      }),
      structuredContent: {
        // Full articles are long. get_blog_post returns the content of one of them.
        posts: posts.map(({ content, ...post }) => ({
          ...post,
          viewCount: staticContext.viewCounts[post.slug] || 0,
          commentCount: staticContext.commentCounts[post.slug] || 0,
        })),
      },
      resourceLinks: [
        createResourceLink(`${RESOURCE_SCHEME}://blog/index`, 'blog_index', 'Blog index', 'Published blog posts'),
      ],
    });
  }

  if (name === 'get_blog_post') {
    const slug = String(args.slug || '').trim();

    if (!slug) {
      throw createHttpError(400, 'slug is required.');
    }

    const post = staticContext.blogPosts.find((item) => item.slug === slug);

    if (!post) {
      throw createHttpError(404, `Blog post "${slug}" was not found.`);
    }

    return createToolResult({
      text: renderBlogPostMarkdown(post, {
        viewCount: staticContext.viewCounts[post.slug],
        commentCount: staticContext.commentCounts[post.slug],
      }),
      structuredContent: {
        post: {
          ...post,
          viewCount: staticContext.viewCounts[post.slug] || 0,
          commentCount: staticContext.commentCounts[post.slug] || 0,
        },
      },
      resourceLinks: [
        createResourceLink(
          `${RESOURCE_SCHEME}://blog/${post.slug}`,
          'blog_post',
          post.title,
          'Full blog post resource',
        ),
      ],
    });
  }

  const error = createHttpError(404, `Tool "${name}" was not found.`);
  error.isToolLookupError = true;
  throw error;
}

function createInitializeResult(protocolVersion, requestUrl) {
  return {
    protocolVersion,
    capabilities: {
      prompts: {},
      resources: {},
      tools: {},
    },
    serverInfo: {
      name: SERVER_NAME,
      title: SERVER_TITLE,
      version: packageJson.version,
      description: SERVER_DESCRIPTION,
      websiteUrl: requestUrl.origin,
    },
    instructions: getServerInstructions(),
  };
}

function buildDocsPayload(requestUrl) {
  return {
    name: SERVER_NAME,
    title: SERVER_TITLE,
    description: SERVER_DESCRIPTION,
    endpoint: `${requestUrl.origin}/mcp`,
    transport: {
      type: 'streamable-http',
      sse: false,
      sessions: false,
      notes: 'Use HTTP POST for JSON-RPC requests. This endpoint returns JSON responses and does not expose SSE streams.',
    },
    authentication: {
      requiredForPublicContent: false,
      privateNotes: {
        required: true,
        headers: ['x-admin-key', 'Authorization: Bearer <admin-key>'],
        toolCall: {
          name: 'get_bookshelf',
          arguments: {
            includePrivateNotes: true,
          },
        },
      },
      privateWrites: {
        required: true,
        headers: ['x-admin-key', 'Authorization: Bearer <admin-key>'],
        toolCalls: [
          {
            name: 'add_missing_bookshelf_books',
            arguments: {
              books: [{ title: 'The Art of Learning', author: 'Josh Waitzkin' }],
              dryRun: true,
            },
          },
          {
            name: 'update_bookshelf_book',
            arguments: { id: 1, status: 'active' },
          },
          {
            name: 'delete_bookshelf_books',
            arguments: { ids: [1], dryRun: true },
          },
          {
            name: 'add_missing_reading_list_books',
            arguments: {
              books: [
                {
                  year: new Date().getFullYear(),
                  title: 'The Art of Learning',
                  author: 'Josh Waitzkin',
                },
              ],
            },
          },
          {
            name: 'delete_reading_list_books',
            arguments: {
              books: [
                {
                  title: 'The Art of Learning',
                  author: 'Josh Waitzkin',
                },
              ],
              dryRun: true,
            },
          },
          {
            name: 'update_reading_list_book',
            arguments: { id: 1, score: 5 },
          },
        ],
      },
    },
    supportedProtocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
    capabilities: {
      prompts: true,
      resources: true,
      resourceTemplates: true,
      tools: true,
    },
    rules: getServerInstructions().split('. ').filter(Boolean).map((item) => item.replace(/\.$/, '')),
    resources: RESOURCE_DEFINITIONS,
    resourceTemplates: RESOURCE_TEMPLATE_DEFINITIONS,
    prompts: PROMPT_DEFINITIONS,
    tools: TOOL_DEFINITIONS,
    examples: {
      initialize: {
        jsonrpc: JSON_RPC_VERSION,
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: LATEST_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: {
            name: 'example-client',
            version: '1.0.0',
          },
        },
      },
      listTools: {
        jsonrpc: JSON_RPC_VERSION,
        id: 2,
        method: 'tools/list',
      },
      getBlogPost: {
        jsonrpc: JSON_RPC_VERSION,
        id: 3,
        method: 'tools/call',
        params: {
          name: 'get_blog_post',
          arguments: {
            slug: 'read-this-before-your-next-long-project',
          },
        },
      },
      getBookshelfWithPrivateNotes: {
        jsonrpc: JSON_RPC_VERSION,
        id: 4,
        method: 'tools/call',
        params: {
          name: 'get_bookshelf',
          arguments: {
            includePrivateNotes: true,
          },
        },
      },
      addMissingReadingListBooks: {
        jsonrpc: JSON_RPC_VERSION,
        id: 5,
        method: 'tools/call',
        params: {
          name: 'add_missing_reading_list_books',
          arguments: {
            books: [
              {
                year: new Date().getFullYear(),
                title: 'The Art of Learning',
                author: 'Josh Waitzkin',
              },
            ],
          },
        },
      },
      deleteReadingListBooks: {
        jsonrpc: JSON_RPC_VERSION,
        id: 6,
        method: 'tools/call',
        params: {
          name: 'delete_reading_list_books',
          arguments: {
            books: [
              {
                title: 'The Art of Learning',
                author: 'Josh Waitzkin',
              },
            ],
            dryRun: true,
          },
        },
      },
      getReadingList: {
        jsonrpc: JSON_RPC_VERSION,
        id: 7,
        method: 'tools/call',
        params: {
          name: 'get_reading_list',
          arguments: {
            year: new Date().getFullYear(),
            includeNotes: true,
          },
        },
      },
      updateReadingListBook: {
        jsonrpc: JSON_RPC_VERSION,
        id: 8,
        method: 'tools/call',
        params: {
          name: 'update_reading_list_book',
          arguments: {
            id: 1,
            score: 5,
          },
        },
      },
      updateReadingListBookNotes: {
        jsonrpc: JSON_RPC_VERSION,
        id: 9,
        method: 'tools/call',
        params: {
          name: 'update_reading_list_book',
          arguments: {
            id: 1,
            summaryMarkdown: 'Saved reading notes in Markdown.',
          },
        },
      },
    },
  };
}

async function handleJsonRpcMessage(message, { headers, requestUrl }) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return {
      protocolVersion: getResponseProtocolVersion(headers),
      payload: createJsonRpcError(null, JSON_RPC_INVALID_REQUEST, 'Request body must be a single JSON-RPC object.'),
    };
  }

  if (message.jsonrpc !== JSON_RPC_VERSION) {
    return {
      protocolVersion: getResponseProtocolVersion(headers),
      payload: createJsonRpcError(message.id ?? null, JSON_RPC_INVALID_REQUEST, 'jsonrpc must be "2.0".'),
    };
  }

  if (typeof message.method !== 'string' || !message.method.trim()) {
    return {
      protocolVersion: getResponseProtocolVersion(headers),
      payload: createJsonRpcError(message.id ?? null, JSON_RPC_INVALID_REQUEST, 'method is required.'),
    };
  }

  const isRequest = Object.prototype.hasOwnProperty.call(message, 'id');

  if (!isRequest) {
    if (message.method === 'notifications/initialized') {
      return {
        protocolVersion: getResponseProtocolVersion(headers),
        acceptedNotification: true,
      };
    }

    return {
      protocolVersion: getResponseProtocolVersion(headers),
      acceptedNotification: true,
    };
  }

  if (message.method === 'initialize') {
    const protocolVersion = negotiateProtocolVersion(message.params?.protocolVersion);
    return {
      protocolVersion,
      payload: createJsonRpcSuccess(
        message.id,
        createInitializeResult(protocolVersion, requestUrl),
      ),
    };
  }

  const protocolVersion = getResponseProtocolVersion(headers);

  try {
    switch (message.method) {
      case 'ping':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(message.id, {}),
        };
      case 'prompts/list':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(message.id, {
            prompts: PROMPT_DEFINITIONS,
          }),
        };
      case 'prompts/get':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(
            message.id,
            await getPrompt(message.params?.name, message.params?.arguments),
          ),
        };
      case 'resources/list':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(message.id, {
            resources: RESOURCE_DEFINITIONS,
          }),
        };
      case 'resources/templates/list':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(message.id, {
            resourceTemplates: RESOURCE_TEMPLATE_DEFINITIONS,
          }),
        };
      case 'resources/read':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(message.id, {
            contents: [await readResource(String(message.params?.uri || '').trim(), headers)],
          }),
        };
      case 'tools/list':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(message.id, {
            tools: TOOL_DEFINITIONS,
          }),
        };
      case 'tools/call':
        return {
          protocolVersion,
          payload: createJsonRpcSuccess(
            message.id,
            await callTool(
              String(message.params?.name || '').trim(),
              message.params?.arguments || {},
              { headers, requestUrl },
            ),
          ),
        };
      default:
        return {
          protocolVersion,
          payload: createJsonRpcError(
            message.id,
            JSON_RPC_METHOD_NOT_FOUND,
            `Method "${message.method}" was not found.`,
          ),
        };
    }
  } catch (error) {
    if (message.method === 'tools/call' && !error.isToolLookupError) {
      return {
        protocolVersion,
        payload: createJsonRpcSuccess(
          message.id,
          createToolResult({
            text: error.message,
            structuredContent: {
              error: error.message,
            },
            isError: true,
          }),
        ),
      };
    }

    const errorCode = error.statusCode === 404
      ? (message.method === 'resources/read' ? MCP_RESOURCE_NOT_FOUND : JSON_RPC_METHOD_NOT_FOUND)
      : error.statusCode === 400
        ? JSON_RPC_INVALID_PARAMS
        : error.statusCode >= 500
          ? JSON_RPC_INTERNAL_ERROR
          : MCP_TOOL_EXECUTION_ERROR;

    return {
      protocolVersion,
      payload: createJsonRpcError(message.id, errorCode, error.message),
    };
  }
}

async function handleMcpRequest({ method, requestUrl, headers, readJsonBody }) {
  validateOrigin(headers, requestUrl);

  const normalizedMethod = String(method || 'GET').toUpperCase();

  if (normalizedMethod === 'GET') {
    const acceptHeader = getHeaderValue(headers, 'accept').toLowerCase();

    if (acceptHeader.includes('text/event-stream')) {
      return createJsonResponse(
        405,
        {
          error: 'This endpoint does not provide an SSE stream. Use HTTP POST for JSON-RPC calls.',
        },
        {
          Allow: 'GET, POST',
          'MCP-Protocol-Version': DEFAULT_PROTOCOL_VERSION,
        },
      );
    }

    return createJsonResponse(200, buildDocsPayload(requestUrl), {
      'MCP-Protocol-Version': DEFAULT_PROTOCOL_VERSION,
    });
  }

  if (normalizedMethod === 'DELETE') {
    return createJsonResponse(405, { error: 'Sessions are not enabled on this MCP endpoint.' }, {
      Allow: 'GET, POST',
      'MCP-Protocol-Version': DEFAULT_PROTOCOL_VERSION,
    });
  }

  if (normalizedMethod !== 'POST') {
    return createJsonResponse(405, { error: 'Method not allowed.' }, {
      Allow: 'GET, POST',
      'MCP-Protocol-Version': DEFAULT_PROTOCOL_VERSION,
    });
  }

  try {
    const message = await readJsonBody();
    const result = await handleJsonRpcMessage(message, {
      headers,
      requestUrl,
    });

    if (result.acceptedNotification) {
      return createEmptyResponse(202, {
        'MCP-Protocol-Version': result.protocolVersion,
      });
    }

    return createJsonResponse(200, result.payload, {
      'MCP-Protocol-Version': result.protocolVersion,
    });
  } catch (error) {
    if (error.statusCode) {
      return createJsonResponse(
        error.statusCode,
        createJsonRpcError(undefined, JSON_RPC_INVALID_REQUEST, error.message),
        {
          'MCP-Protocol-Version': DEFAULT_PROTOCOL_VERSION,
        },
      );
    }

    console.error(`[mcp] ${error.message}`);
    return createJsonResponse(
      500,
      createJsonRpcError(undefined, JSON_RPC_INTERNAL_ERROR, 'Internal server error'),
      {
        'MCP-Protocol-Version': DEFAULT_PROTOCOL_VERSION,
      },
    );
  }
}

module.exports = {
  handleMcpRequest,
};
