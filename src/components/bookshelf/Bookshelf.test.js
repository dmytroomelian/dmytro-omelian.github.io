import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  deleteAdminBookshelfEntry, getAdminBookshelf, getPublicBookshelf, getPublicReadingList, updateAdminBookshelfEntry,
} from '../../api/siteData';
import Book, { Cover, fitShelves } from './Book';
import Bookshelf from './Bookshelf';

jest.mock('../../api/siteData', () => ({
  deleteAdminBookshelfEntry: jest.fn(),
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

test.each([[20, 117], [27, 117], [52, 12], [72, 117], [94, 9]])('spines fit and have support at %i em', (width, count) => {
  const library = Array.from({ length: count }, (_, id) => ({ ...books[id % 3], id }));
  const pages = fitShelves(library, width);
  expect(pages.every(page => page.some(item => item.faceOut))).toBe(true);
  expect(pages.flat().map(({ book }) => book.id).sort((a, b) => a - b)).toEqual(library.map(book => book.id));
  const { container } = render(
    <>
      {pages.map((page, index) => (
        <div key={index}>{page.map(item => <Book {...item} key={item.book.id} />)}</div>
      ))}
    </>
  );
  if (width >= 52) expect(pages.flat().some(item => item.lean > 0)).toBe(true);
  for (const row of container.children) {
    let used = 0;
    let previous = null;
    for (const button of row.children) {
      if (button.classList.contains('face-out')) {
        used += parseFloat(button.style.getPropertyValue('--cover-width')) + .44;
        previous = null;
        continue;
      }

      const thickness = parseFloat(button.style.flexBasis);
      const height = parseFloat(button.style.getPropertyValue('--height'));
      const angle = -parseFloat(button.style.getPropertyValue('--lean')) * Math.PI / 180;
      const base = used + parseFloat(button.style.marginLeft);
      expect(angle).toBeGreaterThanOrEqual(0);
      expect(angle).toBeLessThan(.12);
      if (previous) {
        // At least one end of the shared edge touches, and neither crosses.
        const separation = y => base - y * Math.tan(angle) - previous.rightAt(y);
        const bottom = separation(previous.bottom);
        const top = separation(Math.min(previous.top, height * Math.cos(angle)));
        expect(Math.min(top, bottom)).toBeCloseTo(0, 5);
      } else {
        expect(angle).toBeCloseTo(0);
      }
      const bottom = thickness * Math.sin(angle);
      previous = {
        bottom,
        top: bottom + height * Math.cos(angle),
        rightAt: y => base + thickness * Math.cos(angle) - (y - bottom) * Math.tan(angle),
      };
      used = base + thickness;
    }
    expect(used).toBeLessThanOrEqual(width);
  }
});

test('a cover follows its title and author, with an illustrated fallback if unavailable', () => {
  const book = { title: 'No Filter: The Inside Story of Instagram', author: 'Sarah Frier' };
  const { container, rerender } = render(<Cover book={{ ...book, author: 'Someone else' }} />);
  expect(container.querySelector('img')).toBeNull();
  rerender(<Cover book={book} />);
  const image = container.querySelector('img');
  expect(image).toHaveAttribute('src', '/images/books/covers/113.webp');
  Object.defineProperties(image, { naturalWidth: { value: 200 }, naturalHeight: { value: 300 } });
  fireEvent.load(image);
  expect(container.querySelector('.jacket-title')).toBeNull();
  expect(image.parentElement).toHaveClass('printed');
  fireEvent.error(image);
  expect(container.querySelector('img')).toBeNull();
  expect(screen.getByText('No Filter')).toBeVisible();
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
  expect(screen.queryByRole('button', { name: 'Remove from shelf' })).not.toBeInTheDocument();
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

test('admins can cancel, retry and remove a book without losing their search', async () => {
  getAdminBookshelf.mockResolvedValueOnce(books);
  getPublicReadingList.mockResolvedValueOnce([]);
  deleteAdminBookshelfEntry.mockResolvedValueOnce({ deleted: false }).mockResolvedValueOnce({ deleted: true });
  renderShelf('/admin?view=shelves', { adminKeyword: 'test' });
  const search = await screen.findByRole('searchbox');
  fireEvent.change(search, { target: { value: 'Eagleman' } });
  fireEvent.click(screen.getByRole('button', { name: /The Brain/ }));
  const dialog = within(screen.getByRole('dialog'));
  const startRemoval = () => fireEvent.click(dialog.getByRole('button', { name: 'Remove from shelf' }));
  startRemoval();
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  expect(cancel).toHaveFocus();
  fireEvent.click(cancel);
  expect(deleteAdminBookshelfEntry).not.toHaveBeenCalled();
  startRemoval();
  fireEvent.click(dialog.getByRole('button', { name: 'Remove' }));
  expect(await dialog.findByRole('alert')).toHaveTextContent('Couldn’t remove');
  expect(deleteAdminBookshelfEntry).toHaveBeenCalledWith('test', 2);
  fireEvent.click(dialog.getByRole('button', { name: 'Remove' }));
  expect(await screen.findByText(/No books match/)).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(search).toHaveValue('Eagleman');
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(screen.getByText('2 books to read')).toBeVisible();
  expect(screen.queryByRole('button', { name: /The Brain/ })).not.toBeInTheDocument();
});

test('removing one merged entry keeps the other copy and its own reading status', async () => {
  const other = { ...books[1], id: 42, status: 'want_to_read' };
  getAdminBookshelf.mockResolvedValueOnce([other, books[1]]);
  getPublicReadingList.mockResolvedValueOnce([]);
  deleteAdminBookshelfEntry.mockResolvedValueOnce({ deleted: true });
  renderShelf('/admin?view=shelves', { adminKeyword: 'test' });
  fireEvent.click(await screen.findByRole('button', { name: /The Brain/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove from shelf' }));
  expect(screen.getByText(/Other copies will stay/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const next = screen.getByRole('region', { name: 'Next to read' });
  expect(within(next).getByRole('button', { name: /The Brain/ })).toBeVisible();
  expect(deleteAdminBookshelfEntry).toHaveBeenCalledTimes(1);
  expect(deleteAdminBookshelfEntry).toHaveBeenCalledWith('test', 2);
});
