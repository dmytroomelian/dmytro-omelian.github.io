import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BooksYearSection from './BooksYearSection';

const renderSection = (books, year = '2026') => render(
  <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <BooksYearSection year={year} books={books} />
  </MemoryRouter>,
);

describe('BooksYearSection', () => {
  test('shows the number of books next to the year', () => {
    renderSection([{ id: 1, title: 'Only Book', author: 'Author' }]);

    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('2026 · 1 book');
  });

  test('links a book with a summary to its review page and keeps the related blog link', () => {
    renderSection([
      {
        id: 1,
        title: 'Reviewed Book',
        author: 'Author',
        slug: 'reviewed-book',
        anchorId: 'reading-reviewed-book',
        summaryMarkdown: 'A full note',
        relatedPostSlug: 'about-nvidia-way',
        relatedPostLabel: 'blog post',
      },
    ]);

    const row = document.getElementById('reading-reviewed-book');
    expect(row).toHaveClass('book-row');

    const reviewLink = screen.getByRole('link', { name: 'Reviewed Book' });
    expect(reviewLink).toHaveAttribute('href', '/books/reviewed-book');

    const blogLink = screen.getByRole('link', { name: 'blog post' });
    expect(blogLink).toHaveAttribute('href', '/blog/about-nvidia-way');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('does not link a book without a summary to a review page', () => {
    const { container } = renderSection([
      {
        id: 1,
        title: 'Meta Only',
        author: 'Author',
        slug: 'meta-only',
        anchorId: 'reading-meta-only',
        score: 3.5,
        finishedOn: '2026-04-04',
      },
    ]);

    expect(screen.queryByRole('link', { name: 'Meta Only' })).not.toBeInTheDocument();
    expect(screen.getByText('Meta Only')).toBeInTheDocument();
    expect(container.querySelector('#reading-meta-only')?.getAttribute('data-book-meta'))
      .toBe('04/04/2026 · 3.5/5');
  });

  test('renders an internal blog slug as an app blog link', () => {
    renderSection([
      {
        id: 1,
        title: 'Internal Blog',
        author: 'Author',
        slug: 'internal-blog',
        anchorId: 'reading-internal-blog',
        relatedPostSlug: 'about-nvidia-way',
      },
    ]);

    const link = screen.getByRole('link', { name: 'Internal Blog' });
    expect(link).toHaveAttribute('href', '/blog/about-nvidia-way');
    expect(link).not.toHaveAttribute('target');
  });

  test('renders an external blog URL as a new-tab link', () => {
    renderSection([
      {
        id: 1,
        title: 'External Blog',
        author: 'Author',
        slug: 'external-blog',
        anchorId: 'reading-external-blog',
        relatedPostSlug: 'https://domelian.substack.com/p/read-this-before-your-next-long-project',
      },
    ]);

    const link = screen.getByRole('link', { name: 'External Blog' });
    expect(link).toHaveAttribute('href', 'https://domelian.substack.com/p/read-this-before-your-next-long-project');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  test('encodes unicode review slugs in the row link', () => {
    renderSection([
      {
        id: 1,
        title: 'Квіти для Елджернона',
        author: 'Деніел Кіз',
        slug: 'квіти-для-елджернона',
        anchorId: 'reading-квіти-для-елджернона',
        summaryMarkdown: 'Summary copy',
      },
    ], '2023');

    const link = screen.getByRole('link', { name: 'Квіти для Елджернона' });
    expect(link).toHaveAttribute('href', `/books/${encodeURIComponent('квіти-для-елджернона')}`);
  });
});
