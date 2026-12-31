import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { getPublicBookshelf, getPublicReadingList } from '../../api/siteData';
import { fitShelves } from './Book';
import Bookshelf from './Bookshelf';

jest.mock('../../api/siteData', () => ({
  getPublicBookshelf: jest.fn(),
  getPublicReadingList: jest.fn(),
}));

const books = [
  { id: 1, title: 'Deep Learning', author: 'Ian Goodfellow', tags: ['ai'], status: 'backlog' },
  { id: 2, title: 'The Brain', author: 'David Eagleman', tags: ['science'], status: 'active' },
  { id: 3, title: 'The Innovators', author: 'Walter Isaacson', tags: [], status: 'backlog' },
];

test('a failed reading log never flashes finished books and retry restores the wall', async () => {
  getPublicBookshelf.mockResolvedValue(books);
  getPublicReadingList.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue([books[2]]);
  render(<Bookshelf />);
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
