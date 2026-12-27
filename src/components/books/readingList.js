export function normalizeBookYear(value) {
  const year = Number(value);
  return Number.isFinite(year) ? year : 0;
}

export function normalizeBookSortOrder(value) {
  const sortOrder = Number(value);
  return Number.isFinite(sortOrder) ? sortOrder : 0;
}

export function slugifyReadingListValue(input) {
  return String(input ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]+/gu, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function sortReadingListEntries(entries = []) {
  return [...entries].sort((leftBook, rightBook) => (
    normalizeBookYear(rightBook.year) - normalizeBookYear(leftBook.year)
    || String(getBookFinishedOn(rightBook) || '').localeCompare(String(getBookFinishedOn(leftBook) || ''))
    || normalizeBookSortOrder(rightBook.sortOrder) - normalizeBookSortOrder(leftBook.sortOrder)
    || String(leftBook.title || '').localeCompare(String(rightBook.title || ''))
    || Number(leftBook.id || 0) - Number(rightBook.id || 0)
  ));
}

export function getBookSlug(book) {
  if (typeof book === 'string') {
    return book.trim();
  }

  const explicitSlug = String(book?.slug || '').trim();
  if (explicitSlug) {
    return explicitSlug;
  }

  const derivedSlug = slugifyReadingListValue(book?.title);
  if (derivedSlug) {
    return derivedSlug;
  }

  const id = book?.id;
  return id === undefined || id === null || id === '' ? 'book' : `book-${id}`;
}

/** Row anchors deliberately use a prefix distinct from legacy `#book-<slug>` review links. */
export function getBookAnchorId(book) {
  return `reading-${getBookSlug(book)}`;
}

export function getBookReviewPath(book) {
  return `/books/${encodeURIComponent(getBookSlug(book))}`;
}

export function getLegacyBookSlugFromHash(hash) {
  const rawHash = String(hash || '');

  if (!rawHash.startsWith('#book-')) {
    return null;
  }

  const rawSlug = rawHash.slice('#book-'.length);
  if (!rawSlug) {
    return null;
  }

  try {
    return decodeURIComponent(rawSlug) || null;
  } catch (error) {
    return null;
  }
}

/**
 * One sorted, normalized list shared by the /books list, its year index and
 * review pages. Each entry gets a unique slug/anchor without changing its
 * visible title, author or reading-list order.
 */
export function normalizeReadingList(entries = []) {
  const source = Array.isArray(entries)
    ? entries.filter((book) => book && typeof book === 'object')
    : [];
  const usedSlugs = new Set();

  return sortReadingListEntries(source).map((book, index) => {
    const baseSlug = getBookSlug(book) || `book-${index + 1}`;
    let slug = baseSlug;
    let suffix = 2;

    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    usedSlugs.add(slug);

    return {
      ...book,
      year: normalizeBookYear(book.year),
      slug,
      anchorId: getBookAnchorId({ slug }),
    };
  });
}

export function groupBooksByYear(entries = []) {
  const groupedBooks = new Map();

  sortReadingListEntries(entries).forEach((book) => {
    const year = normalizeBookYear(book.year);

    if (!groupedBooks.has(year)) {
      groupedBooks.set(year, []);
    }

    groupedBooks.get(year).push(book);
  });

  return Array.from(groupedBooks.entries()).map(([year, books]) => ({
    year,
    books,
  }));
}

export function getBookSummary(book) {
  return String(book?.summaryMarkdown || book?.summary || '').trim();
}

export function hasBookSummary(book) {
  return Boolean(getBookSummary(book));
}

export function getBookFinishedOn(book) {
  const value = String(book?.finishedOn || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export function getBookScore(book) {
  const rawScore = book?.score;

  if (rawScore === undefined || rawScore === null || rawScore === '') {
    return null;
  }

  const numericScore = Number(rawScore);
  return Number.isFinite(numericScore) ? numericScore : null;
}

export function formatBookFinishedDate(value) {
  const dateMatch = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!dateMatch) {
    return null;
  }

  return `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]}`;
}

export function formatBookScore(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const numericScore = Number(value);

  if (!Number.isFinite(numericScore)) {
    return null;
  }

  const normalizedScore = numericScore % 1 === 0 ? `${numericScore.toFixed(0)}` : `${numericScore.toFixed(1)}`;
  return `${normalizedScore}/5`;
}
