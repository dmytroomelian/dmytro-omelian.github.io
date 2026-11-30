import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import NewsletterSignup from './NewsletterSignup';

let contentTop;
let contentHeight;
let inlineBottom;
let contentRef;

function advanceTime(milliseconds) {
  act(() => jest.advanceTimersByTime(milliseconds));
}

function scrollToReadingProgress() {
  window.scrollY = 1000;
  contentTop = -800;
  inlineBottom = -900;
  fireEvent.scroll(window);
  advanceTime(20);
}

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0, writable: true });
  contentTop = 200;
  contentHeight = 2800;
  inlineBottom = 180;
  contentRef = {
    current: {
      getBoundingClientRect: () => ({ top: contentTop, height: contentHeight }),
    },
  };
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ bottom: inlineBottom }));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('waits for both ten seconds and enough reading progress', () => {
  render(<NewsletterSignup contentRef={contentRef} />);
  scrollToReadingProgress();
  advanceTime(9900);
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  advanceTime(100);
  expect(screen.getByRole('complementary', { name: 'Subscribe to new writing' })).toBeInTheDocument();
});

test('time alone does not show a prompt and short content never prompts', () => {
  render(<NewsletterSignup contentRef={contentRef} />);
  advanceTime(12000);
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  contentHeight = 600;
  scrollToReadingProgress();
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
});

test('does not interrupt an active input', () => {
  render(<><input aria-label="Comment" /><NewsletterSignup contentRef={contentRef} /></>);
  screen.getByRole('textbox', { name: 'Comment' }).focus();
  scrollToReadingProgress();
  advanceTime(10000);
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  screen.getByRole('textbox', { name: 'Comment' }).blur();
  scrollToReadingProgress();
  expect(screen.getByRole('complementary')).toBeInTheDocument();
});

test.each(['button', 'Escape'])('dismisses with %s and stays dismissed across sessions for 30 days', (method) => {
  const { unmount } = render(<NewsletterSignup contentRef={contentRef} />);
  scrollToReadingProgress();
  advanceTime(10000);
  if (method === 'button') {
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss subscription prompt' }));
  } else {
    fireEvent.keyDown(window, { key: 'Escape' });
  }
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  unmount();
  window.sessionStorage.clear();
  advanceTime(29 * 24 * 60 * 60 * 1000);
  const nextVisit = render(<NewsletterSignup contentRef={contentRef} />);
  advanceTime(10000);
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  nextVisit.unmount();
  advanceTime(24 * 60 * 60 * 1000);
  render(<NewsletterSignup contentRef={contentRef} />);
  advanceTime(10000);
  expect(screen.getByRole('complementary')).toBeInTheDocument();
});

test('shows once per session across pages, without treating signup intent as a subscription', () => {
  const firstPage = render(<NewsletterSignup contentRef={contentRef} />);
  scrollToReadingProgress();
  advanceTime(10000);
  expect(screen.getByRole('complementary')).toBeInTheDocument();
  firstPage.unmount();
  render(<NewsletterSignup contentRef={contentRef} />);
  advanceTime(10000);
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  expect(window.localStorage.getItem('newsletter-prompt-dismissed-at')).toBeNull();
});

test('publication links subscribe inline and in the prompt, and suppress the automatic prompt even when storage is blocked', () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  render(<NewsletterSignup contentRef={contentRef} />);
  const link = screen.getByRole('link', { name: 'Subscribe' });
  expect(link).toHaveAttribute('href', 'https://www.learnedanyway.com/welcome');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  link.addEventListener('click', (event) => event.preventDefault());
  fireEvent.click(link);
  scrollToReadingProgress();
  advanceTime(10000);
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
});

test('uses the same subscribe link in the automatic prompt', () => {
  render(<NewsletterSignup contentRef={contentRef} />);
  scrollToReadingProgress();
  advanceTime(10000);
  const prompt = screen.getByRole('complementary', { name: 'Subscribe to new writing' });
  const promptLink = within(prompt).getByRole('link', { name: 'Subscribe' });
  expect(promptLink).toHaveAttribute('href', 'https://www.learnedanyway.com/welcome');
});
