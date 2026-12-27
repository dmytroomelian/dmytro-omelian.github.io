import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import BookReview from './BookReview';
import { getPublicReadingList } from '../../api/siteData';

jest.mock('../../api/siteData', () => ({
  getPublicReadingList: jest.fn(),
}));

const routerFuture = { v7_startTransition: true, v7_relativeSplatPath: true };

const reviewBook = {
  id: 1,
  year: 2026,
  title: 'The Art of Learning',
  author: 'Josh Waitzkin',
  slug: 'the-art-of-learning',
  finishedOn: '2026-04-04',
  score: 4.5,
  relatedPostSlug: 'about-nvidia-way',
  relatedPostLabel: 'blog post',
  summaryMarkdown: [
    'Opening paragraph that should be rendered in full.',
    '',
    '## A useful heading',
    '',
    'A paragraph with **bold text** and a [link](https://example.com).',
    '',
    '- first list item',
    '- second list item',
    '',
    'Final paragraph marker that appears well past any old popup height so the review cannot be truncated.',
  ].join('\n'),
};

function renderReview(entry = '/books/the-art-of-learning') {
  return render(
    <MemoryRouter future={routerFuture} initialEntries={[entry]}>
      <Routes>
        <Route path="/books/:slug" element={<BookReview />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  getPublicReadingList.mockResolvedValue([reviewBook]);
});

describe('BookReview', () => {
  test('renders a direct review URL with metadata, full markdown, related link and back link', async () => {
    renderReview();

    expect(screen.getByText('Loading book review...')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go back to books' })).toHaveAttribute('href', '/books');

    expect(await screen.findByRole('heading', { level: 1, name: 'The Art of Learning' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('The Art of Learning — Book review | Dima Omelian'));
    expect(screen.getByText('by Josh Waitzkin')).toBeInTheDocument();
    expect(screen.getByText('Year: 2026')).toBeInTheDocument();
    expect(screen.getByText('Finished: 04/04/2026')).toBeInTheDocument();
    expect(screen.getByText('Score: 4.5/5')).toBeInTheDocument();

    const relatedLink = screen.getByRole('link', { name: 'blog post' });
    expect(relatedLink).toHaveAttribute('href', '/blog/about-nvidia-way');

    const body = document.querySelector('.book-review-body');
    expect(body).toBeInTheDocument();
    expect(within(body).getByText('Opening paragraph that should be rendered in full.')).toBeInTheDocument();
    expect(within(body).getByRole('heading', { name: 'A useful heading' })).toBeInTheDocument();
    expect(within(body).getByText('bold text')).toBeInTheDocument();
    expect(within(body).getByRole('link', { name: 'link' })).toHaveAttribute('href', 'https://example.com');
    expect(within(body).getAllByRole('listitem')).toHaveLength(2);
    expect(within(body).getByText(/Final paragraph marker/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('renders an external related blog URL as a new-tab link', async () => {
    getPublicReadingList.mockResolvedValue([
      {
        ...reviewBook,
        relatedPostSlug: 'https://domelian.substack.com/p/example',
      },
    ]);

    renderReview();

    const relatedLink = await screen.findByRole('link', { name: 'blog post' });
    expect(relatedLink).toHaveAttribute('href', 'https://domelian.substack.com/p/example');
    expect(relatedLink).toHaveAttribute('target', '_blank');
    expect(relatedLink).toHaveAttribute('rel', 'noreferrer');
  });

  test('shows a note placeholder when there is no summary', async () => {
    getPublicReadingList.mockResolvedValue([
      {
        id: 2,
        year: 2025,
        title: 'Plain Book',
        author: 'Plain Author',
        slug: 'plain-book',
      },
    ]);

    renderReview('/books/plain-book');

    expect(await screen.findByRole('heading', { level: 1, name: 'Plain Book' })).toBeInTheDocument();
    expect(screen.getByText('Year: 2025')).toBeInTheDocument();
    expect(screen.queryByText(/Finished:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Score:/)).not.toBeInTheDocument();
    expect(screen.getByText('No written note yet.')).toBeInTheDocument();
  });

  test('renders an error state when loading fails', async () => {
    getPublicReadingList.mockRejectedValue(new Error('Request failed.'));

    renderReview();

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed.');
    expect(screen.getByRole('link', { name: 'Go back to books' })).toHaveAttribute('href', '/books');
  });

  test('renders a not-found state for an unknown slug', async () => {
    renderReview('/books/missing-book');

    expect(await screen.findByRole('heading', { level: 1, name: 'Book not found' })).toBeInTheDocument();
    expect(screen.getByText('This book is not in the reading list.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go back to books' })).toHaveAttribute('href', '/books');
  });

  test('resolves an encoded unicode slug on direct load', async () => {
    getPublicReadingList.mockResolvedValue([
      {
        id: 3,
        year: 2023,
        title: 'Квіти для Елджернона',
        author: 'Деніел Кіз',
        slug: 'квіти-для-елджернона',
        summaryMarkdown: 'Нотатка',
      },
    ]);

    renderReview(`/books/${encodeURIComponent('квіти-для-елджернона')}`);

    expect(await screen.findByRole('heading', { level: 1, name: 'Квіти для Елджернона' })).toBeInTheDocument();
    expect(screen.getByText('Нотатка')).toBeInTheDocument();
  });
});
