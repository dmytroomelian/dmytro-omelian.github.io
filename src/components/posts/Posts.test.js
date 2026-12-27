import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Posts, { PostDetail } from './Posts';
import { getCommentCounts, getPublicComments } from '../../api/siteData';

jest.mock('../../api/siteData', () => ({
  getCommentCounts: jest.fn(),
  getPublicComments: jest.fn(),
  createPublicComment: jest.fn(),
}));

jest.mock('../forms/NewsletterSignup', () => () => null);

const routerFuture = { v7_startTransition: true, v7_relativeSplatPath: true };

beforeEach(() => {
  jest.clearAllMocks();
  getCommentCounts.mockResolvedValue({});
  getPublicComments.mockResolvedValue([]);
  global.fetch = jest.fn();
});

afterEach(() => {
  delete global.fetch;
});

describe('writing index', () => {
  test('hides unlisted entries, promotes the renamed birthday post, and keeps article links', async () => {
    getCommentCounts.mockResolvedValue({ 'im-23-today': 2 });

    render(
      <MemoryRouter future={routerFuture}>
        <Posts />
      </MemoryRouter>,
    );

    await waitFor(() => expect(getCommentCounts).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('2 comments')).toBeInTheDocument();

    expect(screen.queryByText(/1984 — нотатка/)).not.toBeInTheDocument();
    expect(screen.queryByText(/do it monthly!/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Here is my first piece/)).not.toBeInTheDocument();

    const birthdayHeading = screen.getByRole('heading', { level: 3, name: "I'm 23 today" });
    expect(birthdayHeading.closest('a')).toHaveAttribute('href', '/blog/im-23-today');

    expect(screen.queryByText('Substack')).not.toBeInTheDocument();
    expect(screen.queryByText(/\bviews?\b/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /How to keep writing/ }))
      .toHaveAttribute('href', '/blog/how-to-keep-writing');

    const requestedSlugs = getCommentCounts.mock.calls[0][0];
    expect(requestedSlugs).toContain('im-23-today');
    expect(requestedSlugs).not.toContain('1984-book-note');
    expect(requestedSlugs).not.toContain('do-it-monthly-well-or-just-from-time-to-time');
    expect(requestedSlugs).not.toContain('trying-to-experiment-with-different-concepts-of-writing');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('post detail', () => {
  test('renders the renamed post without view tracking and keeps comments working', async () => {
    render(
      <MemoryRouter future={routerFuture} initialEntries={['/blog/im-23-today']}>
        <Routes>
          <Route path="/blog/:slug" element={<PostDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: "I'm 23 today" })).toBeInTheDocument();
    expect(screen.getByText("i'm 23 today.")).toBeInTheDocument();
    expect(screen.queryByText(/\bviews?\b/i)).not.toBeInTheDocument();

    expect(await screen.findByRole('heading', { name: '0 comments' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeInTheDocument());
    expect(getPublicComments).toHaveBeenCalledWith('im-23-today');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('keeps the direct route for an unlisted essay', async () => {
    render(
      <MemoryRouter future={routerFuture} initialEntries={['/blog/1984-book-note']}>
        <Routes>
          <Route path="/blog/:slug" element={<PostDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: /1984/ })).toBeInTheDocument();
    expect(screen.getByText('Мій перший роман-антиутопія і приємне знайомство з жанром.')).toBeInTheDocument();
    await waitFor(() => expect(getPublicComments).toHaveBeenCalledWith('1984-book-note'));
    await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeInTheDocument());
  });

  test('loads an imported article as markdown and links to its Substack source at the top', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      text: async () => 'First paragraph.[^1]\n\n![A leaf](/images/leaf.webp)\nThe caption\n\n[^1]: A note.\n',
    });

    render(
      <MemoryRouter future={routerFuture} initialEntries={['/blog/how-to-keep-writing']}>
        <Routes>
          <Route path="/blog/:slug" element={<PostDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/First paragraph/)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/blog/how-to-keep-writing.md');
    expect(screen.getByRole('img', { name: 'A leaf' })).toHaveAttribute('src', '/images/leaf.webp');
    expect(screen.getByText('The caption').tagName).toBe('FIGCAPTION');
    const sourceLink = screen.getByRole('link', { name: 'Substack' });
    expect(sourceLink).toHaveAttribute('href', 'https://www.learnedanyway.com/p/how-to-keep-writing');
    expect(sourceLink.closest('.post-source')).toHaveTextContent('Originally published on Substack.');
    expect(sourceLink.compareDocumentPosition(screen.getByText(/First paragraph/)) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
    expect(document.title).toBe('How to Keep Writing Online: Lessons From 2 Years of Daily Posts');
    await waitFor(() => expect(getPublicComments).toHaveBeenCalledWith('how-to-keep-writing'));
  });

  test('shows an error when an article cannot be loaded', async () => {
    global.fetch.mockResolvedValue({ ok: false });

    render(
      <MemoryRouter future={routerFuture} initialEntries={['/blog/how-to-keep-writing']}>
        <Routes>
          <Route path="/blog/:slug" element={<PostDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Could not load the article/)).toBeInTheDocument();
  });
});
