import React from 'react';
import { render, screen, within } from '@testing-library/react';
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

  test('keeps the original single-column reading list', async () => {
    const { container } = renderBooks();

    await screen.findByRole('heading', { level: 3, name: /2026/ });
    expect(container.querySelector('.books-list-container')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Books index' })).not.toBeInTheDocument();
    expect(container.querySelector('.books-layout')).not.toBeInTheDocument();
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
