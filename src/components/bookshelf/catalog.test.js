import { groupBooks, unreadBooks } from './catalog';

function book(title, author, options = {}) {
  return { title, author, status: 'backlog', ...options };
}

test('only active, planned and backlogged books appear on the wall', () => {
  const entries = ['read', 'backlog', 'completed', 'want_to_read', 'active']
    .map(status => book(status, 'Author', { status }));
  expect(unreadBooks(entries, [], { admin: true }).map(entry => entry.status))
    .toEqual(['active', 'want_to_read', 'backlog']);
});

test('matches the reading log by normalized title and author, independent of IDs and dates', () => {
  const entries = [
    book('Elon Musk', 'Walter Isaacson', { id: 1 }),
    book('Elon Musk', 'Ashlee Vance', { id: 2 }),
  ];
  const read = [{ id: 2, title: '🔥 ELON MUSK!', author: 'Walter  Isaacson' }];
  expect(unreadBooks(entries, read).map(entry => entry.author)).toEqual(['Ashlee Vance']);
});

test('hides a translated edition only while its counterpart is in the reading log', () => {
  const english = book('The Innovators', 'Walter Isaacson');
  const ukrainian = book('Інноватори', 'Walter Isaacson');
  expect(unreadBooks([english], [])).toHaveLength(1);
  expect(unreadBooks([english], [ukrainian])).toEqual([]);
  expect(unreadBooks([ukrainian], [english])).toEqual([]);
});

test('combines duplicate metadata while preserving the higher priority edition', () => {
  const copy = book('Ignition!', 'John D. Clark', {
    tags: ['science', 'engineering'], isOnline: true, url: 'https://example.com/book',
  });
  const planned = book('Ignition', 'John D Clark', { status: 'want_to_read', tags: ['science'] });
  expect(unreadBooks([copy, planned], [], { admin: true })).toMatchObject([{
    ...planned, tags: ['science', 'engineering'], isOnline: true, url: copy.url,
  }]);
  expect(planned.tags).toEqual(['science']);
});

test('search combines title, author, tags and subject with a category filter', () => {
  const books = unreadBooks([
    book('Білий попіл', 'Іларіон Павлюк', { tags: ['thriller'] }),
    book('Euclid’s Window', 'Léonard Mlodinow', { tags: ['mathematics'] }),
  ], []);
  expect(groupBooks(books, 'ПАВЛЮК попіл thriller literature', 'fiction'))
    .toEqual([['fiction', [books[0]]]]);
  expect(groupBooks(books, "Euclid's Leonard", '')).toEqual([['science', [books[1]]]]);
  expect(groupBooks(books, 'попіл', 'science')).toEqual([]);
});

test('a tag selection excludes incidental substrings', () => {
  const books = unreadBooks([
    book('Deep Learning', 'Author', { tags: ['ai'] }),
    book('The Brain', 'Author', { tags: ['science'] }),
  ], []);
  expect(groupBooks(books, '#ai', '')).toEqual([['tech', [books[0]]]]);
});

test('matches a missing subtitle while preserving distinct volumes', () => {
  const first = book('Essays: Volume One', 'Author');
  const second = book('Essays: Volume Two', 'Author');
  expect(unreadBooks([first, second], [first]).map(item => item.title)).toEqual([second.title]);
  expect(unreadBooks([book('Essays', 'Author')], [first])).toEqual([]);
});

test('public rows without status work, and private status cannot affect public order', () => {
  const entries = [book('First', 'A'), book('Second', 'B', { status: 'active' }), { title: 'Third', author: 'C' }];
  const visible = unreadBooks(entries, []);
  expect(visible.map(item => item.title)).toEqual(['First', 'Second', 'Third']);
  expect(visible.every(item => !('status' in item))).toBe(true);
});

test('Polish editions are grouped once, including an untagged edition, and stay searchable', () => {
  const entries = [
    book('Mały Książę', 'Antoine de Saintexupery', { id: 692, status: 'want_to_read' }),
    book('Mały Książę', 'Antoine de Saint-Exupéry', { id: 512, tags: ['fiction', 'polish'] }),
    book('Wichrowe Wzgórza', 'Emily Bronte', { id: 746 }),
    book('The Little Prince', 'Antoine de Saint-Exupéry', { id: 11, tags: ['fiction'] }),
  ];
  const admin = { admin: true };
  const shelf = unreadBooks(entries, [], admin);
  expect(shelf).toHaveLength(3);
  expect(groupBooks(shelf, '', 'polish', admin)[0][1].map(b => b.id)).toEqual([692, 746]);
  expect(groupBooks(shelf, 'maly ksiaze', '')[0][1][0].author).toBe('Antoine de Saint-Exupéry');
  expect(groupBooks(shelf, '', '', admin).flatMap(([, group]) => group)).toHaveLength(3);
});
