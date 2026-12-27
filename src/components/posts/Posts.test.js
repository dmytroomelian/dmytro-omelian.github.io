import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Posts, {
  PostDetail,
  getPostAnchorId,
  getPublishedPosts,
  groupPostsByYear,
  publishedPosts,
} from './Posts';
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

    expect(screen.getByRole('heading', { level: 1, name: 'Blog' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Writing' })).not.toBeInTheDocument();

    expect(screen.queryByText(/1984 — нотатка/)).not.toBeInTheDocument();
    expect(screen.queryByText(/do it monthly!/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Here is my first piece/)).not.toBeInTheDocument();

    const birthdayHeading = screen.getByRole('heading', { level: 3, name: "I'm 23 today" });
    expect(birthdayHeading.closest('a')).toHaveAttribute('href', '/blog/im-23-today');
    expect(birthdayHeading.closest('a')).toHaveAttribute('id', 'post-im-23-today');

    expect(screen.queryByText('Substack')).not.toBeInTheDocument();
    expect(screen.queryByText(/\bviews?\b/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /How to keep writing/ }))
      .toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /How to keep writing/ })
      .every((link) => link.getAttribute('href') === '/blog/how-to-keep-writing'
        || link.getAttribute('href') === '#post-how-to-keep-writing')).toBe(true);

    const requestedSlugs = getCommentCounts.mock.calls[0][0];
    expect(requestedSlugs).toContain('im-23-today');
    expect(requestedSlugs).not.toContain('1984-book-note');
    expect(requestedSlugs).not.toContain('do-it-monthly-well-or-just-from-time-to-time');
    expect(requestedSlugs).not.toContain('trying-to-experiment-with-different-concepts-of-writing');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('groups the same published posts by year in the index and opens the latest year only', async () => {
    render(
      <MemoryRouter future={routerFuture}>
        <Posts />
      </MemoryRouter>,
    );

    const indexNav = screen.getByRole('navigation', { name: 'Blog index' });
    const indexLinks = Array.from(indexNav.querySelectorAll('a.blog-index-link'));
    const cards = Array.from(document.querySelectorAll('.items-list .post-item'));

    expect(indexLinks).toHaveLength(publishedPosts.length);
    expect(cards).toHaveLength(publishedPosts.length);

    const indexHrefs = indexLinks.map((link) => link.getAttribute('href'));
    expect(new Set(indexHrefs).size).toBe(indexLinks.length);
    indexLinks.forEach((link) => {
      const href = link.getAttribute('href');
      expect(href).toMatch(/^#post-[a-z0-9_-]+$/);
      expect(document.getElementById(href.slice(1))).toHaveClass('post-item');
    });
    expect(cards.map((card) => `#${card.id}`)).toEqual(indexHrefs);

    const latestYear = groupPostsByYear(publishedPosts)[0].year;
    const olderYear = groupPostsByYear(publishedPosts)[1].year;
    expect(screen.getByText(latestYear).closest('details')).toHaveAttribute('open');
    const olderSummary = screen.getByText(olderYear);
    expect(olderSummary.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(olderSummary);
    await waitFor(() => expect(olderSummary.closest('details')).toHaveAttribute('open'));

    await waitFor(() => expect(getCommentCounts).toHaveBeenCalledTimes(1));
  });

  test('scrolls to the matching article card from the index without changing the route', async () => {
    Element.prototype.scrollIntoView = jest.fn();

    render(
      <MemoryRouter future={routerFuture} initialEntries={['/blog']}>
        <Routes>
          <Route path="/blog" element={<Posts />} />
          <Route path="*" element={<p>Navigated away</p>} />
        </Routes>
      </MemoryRouter>,
    );

    const indexNav = screen.getByRole('navigation', { name: 'Blog index' });
    const indexLink = within(indexNav).getByRole('link', { name: "I'm 23 today" });
    const card = document.getElementById(getPostAnchorId({ slug: 'im-23-today' }));

    expect(indexLink).toHaveAttribute('href', '#post-im-23-today');
    expect(fireEvent.click(indexLink)).toBe(false);
    expect(card.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(screen.getByRole('heading', { level: 1, name: 'Blog' })).toBeInTheDocument();
    expect(screen.queryByText('Navigated away')).not.toBeInTheDocument();

    await waitFor(() => expect(getCommentCounts).toHaveBeenCalledTimes(1));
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
      render(
        <MemoryRouter future={routerFuture}>
          <Posts />
        </MemoryRouter>,
      );

      const disclosure = screen.getByText('Index').closest('details');
      expect(disclosure).not.toHaveAttribute('open');
      expect(screen.getByRole('navigation', { name: 'Blog index', hidden: true }))
        .toBeInTheDocument();
      fireEvent.click(screen.getByText('Index'));
      await waitFor(() => expect(disclosure).toHaveAttribute('open'));
      await waitFor(() => expect(getCommentCounts).toHaveBeenCalledTimes(1));
    } finally {
      if (originalMatchMedia) {
        window.matchMedia = originalMatchMedia;
      } else {
        delete window.matchMedia;
      }
    }
  });
});

describe('published post selection', () => {
  test('deduplicates, hides unlisted posts, sorts by date, and groups by year', () => {
    const selected = getPublishedPosts([
      { slug: 'old', title: 'Old', date: 'December 20, 2025' },
      { slug: 'dup', title: 'First', date: 'March 1, 2026' },
      { slug: 'dup', title: 'Duplicate', date: 'February 28, 2026' },
      { slug: 'hidden', title: 'Hidden', date: 'April 1, 2026', unlisted: true },
      { slug: 'ext', title: 'External', date: 'May 1, 2026', externalUrl: 'https://example.com/a' },
      { slug: 'ext-2', title: 'External duplicate', date: 'April 30, 2026', externalUrl: 'https://example.com/a' },
      { slug: 'new', title: 'New', date: 'June 1, 2026' },
    ]);

    expect(selected.map((post) => post.title)).toEqual(['New', 'External', 'First', 'Old']);
    expect(groupPostsByYear(selected).map((group) => group.year)).toEqual(['2026', '2025']);
    expect(groupPostsByYear(selected)[0].posts.map((post) => post.title))
      .toEqual(['New', 'External', 'First']);
    expect(getPostAnchorId({ slug: 'new' })).toBe('post-new');
    expect(getPostAnchorId({ slug: 'New Post! 2026' })).toMatch(/^post-[a-z0-9_-]+$/);
    expect(getPostAnchorId({ slug: 'new' })).toBe(getPostAnchorId({ slug: 'new' }));
  });

  test('exposes one sorted, unique list of listed posts with stable anchors', () => {
    expect(publishedPosts).toEqual(getPublishedPosts());
    expect(publishedPosts.every((post) => !post.unlisted)).toBe(true);
    expect(new Set(publishedPosts.map((post) => post.externalUrl || post.slug)).size)
      .toBe(publishedPosts.length);
    expect(new Set(publishedPosts.map(getPostAnchorId)).size).toBe(publishedPosts.length);
    expect(publishedPosts.map(getPostAnchorId).every((id) => /^post-[a-z0-9_-]+$/.test(id))).toBe(true);

    const timestamps = publishedPosts.map((post) => new Date(post.date).getTime());
    expect(timestamps).toEqual([...timestamps].sort((a, b) => b - a));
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
