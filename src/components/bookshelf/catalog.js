import editionPairs from './editionPairs.json';
import untaggedSubjects from './untaggedSubjects.json';

export const subjects = {
  business: 'Business & startups',
  tech: 'Technology & engineering',
  polish: 'Polish books',
  fiction: 'Fiction & literature',
  lives: 'Biography & memoir',
  ideas: 'Philosophy & essays',
  money: 'Economics & investing',
  science: 'Science & mathematics',
  society: 'History & society',
  mind: 'Psychology & health',
  arts: 'Arts & creativity',
  other: 'More books',
};

// Tags arrive alphabetically. Prefer a specific genre to broad companion tags.
const subjectTags = {
  fiction: ['fiction', 'novel', 'short stories', 'science fiction', 'thriller', 'fantasy', 'poetry', 'horror', 'dystopia', 'historical fiction', 'mystery', 'spy fiction', 'graphic novel', "children's literature", 'western', 'satire', 'fable', 'adventure'],
  lives: ['biography', 'autobiography', 'memoir'],
  money: ['investing', 'finance', 'economics', 'private equity', 'venture capital', 'commodities', 'global trade'],
  business: ['startups', 'entrepreneurship', 'product', 'marketing', 'sales', 'management', 'leadership', 'retail', 'negotiation', 'strategy', 'career', 'growth', 'business'],
  tech: ['ai', 'technology', 'engineering', 'computer science', 'software', 'software engineering', 'machine learning', 'data visualization', 'semiconductors', 'manufacturing', 'cloud', 'internet', 'operating systems', 'devops', 'databases', 'energy', 'infrastructure', 'security', 'open source', 'cryptography', 'construction', 'reinforcement learning'],
  arts: ['art', 'design', 'architecture', 'writing', 'music', 'film', 'creativity', 'storytelling', 'game design', 'photography', 'fashion', 'books', 'reading', 'language', 'entertainment'],
  mind: ['psychology', 'self-help', 'productivity', 'health', 'medicine', 'behavioral science', 'cognitive science', 'relationships', 'neuroscience', 'learning', 'mental models', 'decision making', 'persuasion', 'mindfulness', 'motivation', 'longevity', 'communication', 'education', 'problem solving', 'sports', 'chess'],
  ideas: ['philosophy', 'essays', 'stoicism', 'religion', 'spirituality', 'wisdom', 'ethics', 'buddhism', 'christianity', 'logic', 'consciousness', 'philosophy of science'],
  science: ['science', 'mathematics', 'physics', 'biology', 'statistics', 'nature', 'evolution', 'space', 'climate', 'research', 'systems', 'chaos', 'complexity', 'genetics', 'quantum', 'game theory', 'environment', 'environmental', 'risk', 'dynamical systems'],
  society: ['history', 'politics', 'geopolitics', 'war', 'sociology', 'culture', 'military', 'travel', 'media', 'journalism', 'policy', 'historiography', 'mythology', 'urban studies', 'ukraine', 'russia', 'interviews', 'investigative'],
};

const fallbackSubjects = new Map(Object.entries(untaggedSubjects)
  .flatMap(([subject, ids]) => ids.map((id) => [id, subject])));

function getSubject({ id, tags }) {
  const matches = tags.map(tag => tag.toLowerCase());
  if (matches.includes('polish')) return 'polish';
  if (matches.length === 0) return fallbackSubjects.get(Number(id)) || 'other';
  const subject = Object.keys(subjectTags).find(key => matches.some(tag => subjectTags[key].includes(tag)));
  if (subject) return subject;
  return matches.some(tag => tag.includes('literature') || tag === 'classic') ? 'fiction' : 'other';
}

export function searchable(text) {
  return text.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function bookKey(title, author) {
  return [title, author.replace(/\band\b/gi, '&')].map(value => searchable(value).replaceAll(' ', '')).join('|');
}

// Only hide a translated/alternate edition while its counterpart is in the reading log.
function finishedKeys(readBooks) {
  const read = new Set(readBooks.map(({ title, author }) => bookKey(title, author)));
  for (const [left, right] of editionPairs) {
    const a = bookKey(...left);
    const b = bookKey(...right);
    if (read.has(a)) read.add(b);
    if (read.has(b)) read.add(a);
  }
  return read;
}

export const readingStatuses = {
  active: 'In progress',
  want_to_read: 'Next to read',
  backlog: 'Backlog',
};

const priority = Object.keys(readingStatuses);

export function unreadBooks(entries, readBooks, { admin = false } = {}) {
  const finished = finishedKeys(readBooks);
  const unique = new Map();
  const candidates = entries.filter(book => book.status === undefined || priority.includes(book.status));
  if (admin) candidates.sort((a, b) => priority.indexOf(a.status) - priority.indexOf(b.status));

  // A subtitle may be absent in one source. Keep distinct subtitled volumes separate.
  const shortKeys = new Set(candidates.map(book => bookKey(book.title, book.author)));
  const finishedTitles = new Set(readBooks.map(book => bookKey(book.title.split(':')[0], book.author)));
  for (const entry of candidates) {
    const full = bookKey(entry.title, entry.author);
    const short = bookKey(entry.title.split(':')[0], entry.author);
    const key = shortKeys.has(short) ? short : full;
    if (finished.has(full) || finished.has(short) || finishedTitles.has(full)) continue;

    const previous = unique.get(key);
    if (previous) {
      // The admin wall shows one spine for multiple records. Keep the originals
      // so removing a single record leaves the other editions intact.
      if (admin) {
        previous.copies ??= [{ ...previous }];
        previous.copies.push(entry);
      }
      // Prefer the printed author from the tagged Polish edition.
      if (entry.tags?.includes('polish')) previous.author = entry.author;
      previous.tags = [...new Set([...previous.tags, ...(entry.tags || [])])];
      if (full !== short && key === short) previous.title = entry.title;
      previous.url ||= entry.url;
      previous.isOnline ||= entry.isOnline;
    } else {
      unique.set(key, { ...entry, tags: entry.tags || [] });
    }
  }

  return Array.from(unique.values(), (book) => {
    if (!admin) delete book.status;
    const subject = getSubject(book);
    const search = searchable([book.title, book.author, subjects[subject], ...book.tags].join(' '));
    return { ...book, subject, search };
  });
}

export function groupBooks(books, query, subject, { admin = false } = {}) {
  const tag = query.startsWith('#') && searchable(query.slice(1));
  const terms = searchable(query).split(' ');
  const showQueue = admin && !subject;
  const keys = showQueue ? ['active', 'want_to_read', ...Object.keys(subjects)] : Object.keys(subjects);
  const groups = new Map(keys.map(key => [key, []]));
  for (const book of books) {
    if (subject && subject !== book.subject) continue;
    const matches = tag
      ? book.tags.some(value => searchable(value) === tag)
      : terms.every(term => book.search.includes(term));
    if (!matches) continue;
    const queued = showQueue && (book.status === 'active' || book.status === 'want_to_read');
    groups.get(queued ? book.status : book.subject).push(book);
  }
  return Array.from(groups).filter(([key, group]) =>
    group.length || (!query && showQueue && (key === 'active' || key === 'want_to_read'))
  );
}
