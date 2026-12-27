import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import Books from './Books';
import { normalizeReadingList } from './readingList';
import { getPublicReadingList } from '../../api/siteData';

jest.mock('../../api/siteData', () => ({
  getPublicReadingList: jest.fn(),
}));

const routerFuture = { v7_startTransition: true, v7_relativeSplatPath: true };

const sampleBooks = [
  { id: 4, year: 2025, title: 'Later book', author: 'Author 2', sortOrder: 2, finishedOn: '2025-02-01' },
  { id: 2, year: 2026, title: 'Second', author: 'Author 4', sortOrder: 1, finishedOn: '2026-01-01' },
  { id: 3, year: 2025, title: 'Earlier book', author: 'Author 1', sortOrder: 0, finishedOn: '2025-03-01' },
  {
    id: 1,
    year: 2026,
    title: 'First',
    author: 'Author 3',
    sortOrder: 0,
    finishedOn: '2026-02-01',
    relatedPostSlug: 'first-post',
  },
];

function renderBooks(initialEntries = ['/books']) {
  return render(
    <MemoryRouter future={routerFuture} initialEntries={initialEntries}>
      <Routes>
        <Route path="/books" element={<Books />} />
        <Route path="/books/:slug" element={<ReviewRouteProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

function ReviewRouteProbe() {
  const { slug } = useParams();
  return <p>Review route: {slug}</p>;
}

beforeEach(() => {
  jest.clearAllMocks();
  getPublicReadingList.mockResolvedValue(sampleBooks);
});

afterEach(() => {
  window.history.replaceState(null, '', '/books');
});

describe('Books', () => {
  test('loads API books, sorts them, and groups them by year', async () => {
    const { container } = renderBooks();

    expect(screen.getByText('Loading reading list...')).toBeInTheDocument();

    const headings = (await screen.findAllByRole('heading', { level: 3 })).map((heading) => heading.textContent);
    expect(headings).toEqual(['2026 · 2 books', '2025 · 2 books']);

    const yearSections = container.querySelectorAll('.books-by-year');
    expect(within(yearSections[0]).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'First by Author 3',
      'Second by Author 4',
    ]);
    expect(within(yearSections[1]).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Earlier book by Author 1',
      'Later book by Author 2',
    ]);
  });

  test('renders a year-grouped index covering every listed book with unique row anchors', async () => {
    const { container } = renderBooks();

    const nav = await screen.findByRole('navigation', { name: 'Books index' });
    const indexLinks = Array.from(nav.querySelectorAll('a.books-index-link'));
    const rows = Array.from(container.querySelectorAll('.books-list-main .book-row'));

    expect(indexLinks).toHaveLength(sampleBooks.length);
    expect(rows).toHaveLength(sampleBooks.length);

    const hrefs = indexLinks.map((link) => link.getAttribute('href'));
    expect(new Set(hrefs).size).toBe(indexLinks.length);
    hrefs.forEach((href) => {
      expect(href).toMatch(/^#reading-[a-z0-9-]+$/);
      expect(document.getElementById(href.slice(1))).toHaveClass('book-row');
    });
    expect(rows.map((row) => `#${row.id}`)).toEqual(hrefs);
    expect(indexLinks.map((link) => link.textContent)).toEqual([
      'First',
      'Second',
      'Earlier book',
      'Later book',
    ]);

    expect(within(nav).getByText('2026').closest('details')).toHaveAttribute('open');
    expect(within(nav).getByText('2025').closest('details')).not.toHaveAttribute('open');
  });

  test('scrolls to a book row from the index without changing the route', async () => {
    Element.prototype.scrollIntoView = jest.fn();
    renderBooks();

    const nav = await screen.findByRole('navigation', { name: 'Books index' });
    const link = within(nav).getByRole('link', { name: 'Earlier book' });
    const row = document.getElementById('reading-earlier-book');

    expect(fireEvent.click(link)).toBe(false);
    expect(row.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(screen.getByRole('heading', { level: 1, name: "Books I've read" })).toBeInTheDocument();
  });

  test('collapses the index disclosure on narrow screens', async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = jest.fn((query) => ({
      matches: query === '(max-width: 900px)',
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));

    try {
      renderBooks();

      const disclosure = (await screen.findByText('Index')).closest('details');
      expect(disclosure).not.toHaveAttribute('open');
      expect(screen.getByRole('navigation', { name: 'Books index', hidden: true }))
        .toBeInTheDocument();
      fireEvent.click(screen.getByText('Index'));
      await waitFor(() => expect(disclosure).toHaveAttribute('open'));
    } finally {
      if (originalMatchMedia) {
        window.matchMedia = originalMatchMedia;
      } else {
        delete window.matchMedia;
      }
    }
  });

  test('redirects a legacy book-summary hash link to the review route', async () => {
    getPublicReadingList.mockResolvedValue([
      {
        id: 1,
        year: 2026,
        title: 'Hash Book',
        author: 'Author',
        slug: 'hash-book',
        summaryMarkdown: 'A full note',
      },
    ]);

    renderBooks(['/books#book-hash-book']);

    expect(await screen.findByText('Review route: hash-book')).toBeInTheDocument();
  });

  test('decodes and redirects a legacy unicode book-summary hash link', async () => {
    getPublicReadingList.mockResolvedValue([
      {
        id: 1,
        year: 2023,
        title: 'Квіти для Елджернона',
        author: 'Деніел Кіз',
        slug: 'квіти-для-елджернона',
        summaryMarkdown: 'Нотатка',
      },
    ]);

    renderBooks([`/books#book-${encodeURIComponent('квіти-для-елджернона')}`]);

    expect(await screen.findByText('Review route: квіти-для-елджернона')).toBeInTheDocument();
  });

  test('renders an error state when loading fails', async () => {
    getPublicReadingList.mockRejectedValue(new Error('Request failed.'));

    renderBooks();

    expect(await screen.findByText('Request failed.')).toBeInTheDocument();
  });
});

describe('normalizeReadingList', () => {
  test('preserves titles, authors and order while assigning unique slugs and anchors', () => {
    const normalized = normalizeReadingList([
      { id: 2, year: 2025, title: 'Same Title', author: 'Author B', slug: 'same' },
      { id: 1, year: 2026, title: 'Same Title', author: 'Author A', slug: 'same' },
      { id: 3, year: 2024, title: 'No Slug', author: 'Author C' },
    ]);

    expect(normalized.map((book) => book.title)).toEqual(['Same Title', 'Same Title', 'No Slug']);
    expect(normalized.map((book) => book.author)).toEqual(['Author A', 'Author B', 'Author C']);
    expect(new Set(normalized.map((book) => book.slug)).size).toBe(3);
    expect(new Set(normalized.map((book) => book.anchorId)).size).toBe(3);
    expect(normalized[0].anchorId).toBe('reading-same');
    expect(normalized[2].slug).toBe('no-slug');
  });
});
