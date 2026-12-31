import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { getAdminBookshelf, getPublicBookshelf, getPublicReadingList, updateAdminBookshelfEntry } from '../../api/siteData';
import { fitShelves } from './Book';
import Bookshelf from './Bookshelf';

jest.mock('../../api/siteData', () => ({
  getAdminBookshelf: jest.fn(),
  updateAdminBookshelfEntry: jest.fn(),
  getPublicBookshelf: jest.fn(),
  getPublicReadingList: jest.fn(),
}));

const books = [
  { id: 1, title: 'Deep Learning', author: 'Ian Goodfellow', tags: ['ai'], status: 'backlog' },
  { id: 2, title: 'The Brain', author: 'David Eagleman', tags: ['science'], status: 'active' },
  { id: 3, title: 'The Innovators', author: 'Walter Isaacson', tags: [], status: 'backlog' },
];

function renderShelf(url = '/bookshelf', props = {}) {
  render(
    <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Bookshelf {...props} />
    </MemoryRouter>
  );
}

test('a failed reading log never flashes finished books and retry restores the wall', async () => {
  getPublicBookshelf.mockResolvedValue(books);
  getPublicReadingList.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([books[2]]);
  renderShelf();
  fireEvent.click(await screen.findByText('Try again'));
  expect(await screen.findByText('2 books to read')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Innovators/ })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Deep Learning/ }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Ian Goodfellow', { selector: 'p' })).toBeVisible();
  fireEvent.click(dialog.getByText('ai'));
  expect(screen.getByRole('searchbox')).toHaveValue('#ai');
  expect(screen.getByText('1 book')).toBeVisible();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'science' } });
  fireEvent.click(screen.getByText('Show all books'));
  expect(screen.getByText('2 books to read')).toBeVisible();
});

test.each([20, 27, 72, 94])('every book fits on exactly one page at %i em', width => {
  const library = Array.from({ length: 117 }, (_, id) => ({ ...books[id % 3], id }));
  const pages = fitShelves(library, width);
  expect(pages.every(page => page.some(item => item.faceOut))).toBe(true);
  expect(pages.flat().map(({ book }) => book.id).sort((a, b) => a - b)).toEqual(library.map(book => book.id));
});

test('the public deep link only shows Polish books and never exposes status controls', async () => {
  getPublicBookshelf.mockResolvedValueOnce([...books, { ...books[0], id: 4, title: 'Myśli', tags: ['Polish'] }]);
  getPublicReadingList.mockResolvedValueOnce([]);
  renderShelf('/bookshelf?category=polish');
  expect(await screen.findByRole('heading', { name: 'Polish books' })).toBeVisible();
  expect(screen.queryByText('In progress')).not.toBeInTheDocument();
  expect(screen.queryByText('Deep Learning')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Myśli/ }));
  expect(screen.queryByRole('group', { name: 'Reading status' })).not.toBeInTheDocument();
  expect(screen.queryByText('Backlog')).not.toBeInTheDocument();
  expect(getAdminBookshelf).not.toHaveBeenCalled();
});

test('only a confirmed admin move changes shelves, without overwriting metadata', async () => {
  getAdminBookshelf.mockResolvedValueOnce(books);
  getPublicReadingList.mockResolvedValueOnce([books[2]]);
  updateAdminBookshelfEntry.mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ entry: { ...books[1], status: 'want_to_read' } });
  renderShelf('/admin?view=shelves', { adminKeyword: 'test' });
  const active = await screen.findByRole('region', { name: 'In progress' });
  const next = screen.getByRole('region', { name: 'Next to read' });
  fireEvent.click(within(active).getByRole('button', { name: /The Brain/ }));
  const dialog = within(screen.getByRole('dialog'));
  const move = dialog.getByRole('button', { name: 'Next to read' });
  fireEvent.click(move);
  expect(await dialog.findByText(/Couldn’t move/)).toBeVisible();
  expect(dialog.getByRole('button', { name: 'In progress' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(move);
  await waitFor(() => expect(move).toHaveAttribute('aria-pressed', 'true'));
  expect(updateAdminBookshelfEntry).toHaveBeenLastCalledWith('test', 2, { status: 'want_to_read' });
  fireEvent.click(dialog.getByRole('button', { name: 'Close book' }));
  expect(within(next).getByRole('button', { name: /The Brain/ })).toBeVisible();
  expect(within(active).queryByRole('button', { name: /The Brain/ })).not.toBeInTheDocument();
});
