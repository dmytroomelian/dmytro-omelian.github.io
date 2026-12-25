import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LatestPostPopup, {
  DISMISSED_STORAGE_PREFIX,
  getLatestListedPost,
} from './LatestPostPopup';

const routerFuture = { v7_startTransition: true, v7_relativeSplatPath: true };
const latestPost = getLatestListedPost();
const latestSlug = latestPost.slug;

function renderPopup(props = {}) {
  return render(
    <MemoryRouter future={routerFuture}>
      <Routes>
        <Route path="/" element={<LatestPostPopup {...props} />} />
        <Route path="/blog/:slug" element={<p>Post detail route</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function advanceTime(milliseconds) {
  act(() => jest.advanceTimersByTime(milliseconds));
}

beforeEach(() => {
  jest.useFakeTimers();
  window.sessionStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('waits five seconds, then links to the newest listed post', () => {
  renderPopup();

  advanceTime(4999);
  expect(screen.queryByRole('heading', { name: 'Check out my latest post!' })).not.toBeInTheDocument();

  advanceTime(1);
  expect(screen.getByRole('heading', { name: 'Check out my latest post!' })).toBeInTheDocument();
  const link = screen.getByRole('link', { name: latestPost.title });
  expect(link).toHaveAttribute('href', `/blog/${latestSlug}`);
  expect(link).not.toHaveAttribute('target');
});

test('selects the newest dated listed post and handles an empty list', () => {
  const newestButUnlisted = {
    slug: 'newest-unlisted',
    title: 'Newest unlisted',
    date: 'November 20, 2026',
    unlisted: true,
  };
  const olderListed = {
    slug: 'older-listed',
    title: 'Older listed',
    date: 'November 1, 2026',
  };
  const newestListed = {
    slug: 'newest-listed',
    title: 'Newest listed',
    date: 'November 17, 2026',
  };
  const invalidDate = {
    slug: 'invalid-date',
    title: 'Invalid date',
    date: 'not a date',
  };

  expect(getLatestListedPost([olderListed, newestButUnlisted, newestListed, invalidDate])).toBe(newestListed);
  expect(getLatestListedPost([])).toBeNull();
  expect(getLatestListedPost([newestButUnlisted, invalidDate])).toBeNull();
});

test('uses an internal route for posts without an external destination', () => {
  const localPost = {
    slug: 'a-local-post',
    title: 'A local post',
    date: 'November 1, 2026',
  };

  renderPopup({ post: localPost });
  advanceTime(5000);

  const link = screen.getByRole('link', { name: 'A local post' });
  expect(link).toHaveAttribute('href', '/blog/a-local-post');
  expect(link).not.toHaveAttribute('target');

  fireEvent.click(link);
  expect(screen.getByText('Post detail route')).toBeInTheDocument();
});

test('opens a post with an external destination in a new tab', () => {
  renderPopup({
    post: {
      slug: 'external-post',
      title: 'An external post',
      date: 'November 1, 2026',
      externalUrl: 'https://example.com/post',
    },
  });
  advanceTime(5000);

  const link = screen.getByRole('link', { name: 'An external post' });
  expect(link).toHaveAttribute('href', 'https://example.com/post');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

test.each(['button', 'Escape'])('dismisses with the %s and remembers it per post for the session', (method) => {
  const firstVisit = renderPopup();
  advanceTime(5000);

  if (method === 'button') {
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss latest post prompt' }));
  } else {
    fireEvent.keyDown(window, { key: 'Escape' });
  }

  expect(screen.queryByRole('heading', { name: 'Check out my latest post!' })).not.toBeInTheDocument();
  expect(window.sessionStorage.getItem(`${DISMISSED_STORAGE_PREFIX}${latestSlug}`)).toBe('1');

  firstVisit.unmount();
  renderPopup();
  advanceTime(5000);
  expect(screen.queryByRole('heading', { name: 'Check out my latest post!' })).not.toBeInTheDocument();

  renderPopup({
    post: { slug: 'future-post', title: 'Future post', date: 'December 1, 2026' },
  });
  advanceTime(5000);
  expect(screen.getByRole('link', { name: 'Future post' })).toBeInTheDocument();
});

test('clears its delay timer on unmount', () => {
  const { unmount } = renderPopup();
  expect(jest.getTimerCount()).toBeGreaterThan(0);

  unmount();
  expect(jest.getTimerCount()).toBe(0);

  advanceTime(5000);
  expect(screen.queryByRole('heading', { name: 'Check out my latest post!' })).not.toBeInTheDocument();
});

test('does not schedule a prompt when there is no listed post', () => {
  renderPopup({ post: null });

  expect(jest.getTimerCount()).toBe(0);
  advanceTime(5000);
  expect(screen.queryByRole('heading', { name: 'Check out my latest post!' })).not.toBeInTheDocument();
});

test('still shows and dismisses when session storage is blocked', () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });

  renderPopup();
  advanceTime(5000);

  expect(screen.getByRole('heading', { name: 'Check out my latest post!' })).toBeInTheDocument();
  expect(() => fireEvent.click(screen.getByRole('button', { name: 'Dismiss latest post prompt' }))).not.toThrow();
  expect(screen.queryByRole('heading', { name: 'Check out my latest post!' })).not.toBeInTheDocument();
});
