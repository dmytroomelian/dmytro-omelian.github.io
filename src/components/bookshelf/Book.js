import React, { useState } from 'react';
import { bookKey } from './catalog';
import covers from './covers.json';

// Match editions by the same title and author as the wall, including duplicate imports.
function coverUrl(book) {
  const id = covers[bookKey(book.title, book.author)];
  if (!id) return null;
  return id.startsWith('ol-')
    ? `https://covers.openlibrary.org/b/id/${id.slice(3)}-M.jpg?default=false`
    : `/images/books/covers/${id}.webp`;
}

// Cloth, ink and a second printing color. Each title keeps its binding across searches.
const inks = [
  ['#183a64', '#fff4da', '#f4a447'], ['#dfd5b8', '#242d35', '#a02a1b'],
  ['#9d322a', '#ffeed3', '#eab968'], ['#243d38', '#f5dfa8', '#d5af60'],
  ['#eeae3b', '#2d2622', '#962e19'], ['#a9c6d1', '#152d47', '#245b77'],
  ['#272522', '#f7ecd5', '#d99451'], ['#e7e2cf', '#23211d', '#204292'],
  ['#d84921', '#fff9ea', '#20201e'], ['#274c9a', '#f8edd4', '#ffce69'],
  ['#6f2433', '#f6dfb8', '#e0bb72'], ['#72918a', '#121f21', '#f6e5bd'],
  ['#fff1d2', '#1c201d', '#ad3219'], ['#443b54', '#f3e4bd', '#dfa8a0'],
  ['#235d65', '#fff4df', '#ebb766'], ['#cca187', '#301e1c', '#7a2b17'],
];
const bindings = ['folio', 'block', 'classic', 'stripe', 'paper', 'modern', 'panel', 'type'];

function binding(book) {
  let seed = 0;
  for (const letter of book.title + book.author) {
    seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0;
  }
  const color = book.title === 'Founders at Work' ? 8
    : book.title === 'The Infinity Machine' ? 0 : seed % inks.length;
  const [cloth, ink, print] = inks[color];
  const style = bindings[(seed >>> 8) % bindings.length];
  const author = book.author === 'Unknown Author' ? '' : book.author.split(/,| & | and | \(/)[0].split(' ').pop();
  const characters = printTitle(book.title).length;
  // Give longer bylines room without squeezing the title off the binding.
  const tall = characters > 20 && author.length > 9;
  const height = Math.max(tall ? 16.7 : 0, 13.8 + ((seed >>> 12) % 33) / 10);
  const minimum = characters > 60 ? 4.05 : characters > 43 ? 3.6 : characters > 26 ? 3.05 : 2.15;
  const width = Math.max(minimum, 2.15 + ((seed >>> 20) % 14) / 10);
  return {
    style, width, height, author,
    mark: (seed >>> 6) % 5,
    vars: { '--cloth': cloth, '--ink-color': ink, '--print': print, '--height': height + 'em', '--width': width + 'em' },
  };
}

function Imprint({ mark }) {
  return (
    <svg className="binding-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      {[
        <path d="M2 19 12 3l10 16H2Zm5 0 5-8 5 8" />,
        <g><circle cx="9" cy="12" r="6.5" /><circle cx="15" cy="12" r="6.5" /></g>,
        <path d="M3 4v15l9 2 9-2V4l-9 2-9-2Zm9 2v15M7 7v10m10-10v10" />,
        <path d="M12 1v22M1 12h22M4 4l16 16M4 20 20 4M2 8l20 8M8 2l8 20M2 16l20-8M8 22l8-20" />,
        <path d="M12 1 21 12 12 23 3 12Zm0 5v12l5-6Z" fill="currentColor" fillRule="evenodd" />,
      ][mark]}
    </svg>
  );
}

// Original, two-ink jacket illustrations sized to the book, including the detail view.
function Illustration({ book }) {
  const lines = Array.from({ length: 15 }, (_, i) => i);
  let art;
  switch (book.subject) {
    case 'polish':
      if (book.title === 'Czarny kot') {
        art = <>
          <circle cx="60" cy="31" r="26" fill="currentColor" />
          <path fill="#181619" d="M0 72V67H38Q24 45 43 31L42 12 53 23Q59 21 64 23L76 12 74 32Q72 39 66 43Q78 50 81 67H100V72Z" />
          <path d="M47 30 56 33Q48 37 47 30M69 30 60 33Q68 37 69 30" fill="currentColor" />
          <path d="M44 68Q7 69 15 35Q19 24 24 33" stroke="#181619" strokeWidth="5" strokeLinecap="round" fill="none" />
        </>;
      } else if (book.title === 'Mały Książę') {
        art = <>
          <circle cx="42" cy="68" r="37" />
          <ellipse cx="42" cy="63" rx="52" ry="8" transform="rotate(-21 42 63)" fill="none" stroke="currentColor" />
          <path fill="currentColor" d="M75 3 77 14 88 16 77 18 75 29 73 18 62 16 73 14Z" />
        </>;
      } else {
        art = lines.map(i => <path key={i} fill="none" stroke="currentColor" d={`M0 ${44 + i * 2} 32 ${7 + i * 3} 56 ${38 + i * 2} 76 ${17 + i * 3} 100 ${46 + i * 2}`} />);
      }
      break;
    case 'business':
      art = <>
        <circle cx="71" cy="24" r="16" fill="currentColor" />
        {lines.slice(0, 9).map(i => (
          <path key={i} d={`M${i * 10 - 6} 75v${-11 - i * 6}l8 -4v${15 + i * 6}Z`} />
        ))}
      </>;
      break;
    case 'tech':
      art = lines.map(i => <ellipse key={i} cx="50" cy="36" rx="41" ry="15" transform={`rotate(${i * 12} 50 36)`} fill="none" stroke="currentColor" strokeWidth=".65" />);
      break;
    case 'lives':
    case 'fiction':
      art = <>
        <circle cx="65" cy="26" r="19" fill="currentColor" />
        {lines.map(i => <path key={i} d={`M0 ${21 + i * 4}q22 -10 48 6t52 -7`} fill="none" stroke="var(--print)" strokeWidth="2.8" />)}
      </>;
      break;
    case 'science':
    case 'mind':
      art = lines.map(i => <circle key={i} cx={24 + i * 3.6} cy="36" r={9 + i * 1.65} stroke="currentColor" fill="none" strokeWidth="1" />);
      break;
    default:
      art = lines.map(i => <rect key={i} x="20" y="6" width="60" height="60" transform={`rotate(${i * 6} 50 36) scale(${1 - i / 45})`} fill="none" stroke="currentColor" strokeWidth="1" />);
  }
  return <svg className="jacket-print" viewBox="0 0 100 72" fill="var(--print)">{art}</svg>;
}

// The same em measurements drive both page breaks and printed bindings.
const coverWidth = 11.5;
const coverSpace = coverWidth + .44;

// Each run starts with an upright support. A spine rests against its left
// neighbor until the next upright book starts a new group.
function placeSpine(book, previous) {
  const { width, height, mark } = binding(book);
  let lean = 0;
  if (previous && previous.lean < 5) {
    // Bindings in a leaning group are nearly parallel. Use the stable
    // variation of each binding so the arrangement survives a re-render.
    if (previous.lean) lean = previous.lean + .45 + mark * .28;
    else if (mark >= 2) lean = 1.8 + mark * .4;
  }
  const angle = lean * Math.PI / 180;
  const slope = Math.tan(angle);
  const top = height * Math.cos(angle);
  let gap = 0;
  if (previous) {
    // Compare the two edges at their highest shared point of contact.
    // When a run ends, the upright book touches the lower corner instead.
    gap = lean
      ? previous.projection + Math.min(previous.top, top) * (slope - previous.slope)
      : previous.base - previous.width;
  }
  return {
    book, faceOut: false, lean, width, gap, slope,
    top: top + width * Math.sin(angle),
    base: width * Math.cos(angle),
    projection: width / Math.cos(angle) - width,
  };
}

// Repack a short row when an end book turns to face the reader.
function showCover(page, index, width) {
  const result = [];
  let used = 0;
  for (const volume of page) {
    const previous = result[result.length - 1];
    const next = volume.faceOut || result.length === index
      ? { book: volume.book, faceOut: true }
      : placeSpine(volume.book, previous?.faceOut ? null : previous);
    used += next.faceOut ? coverSpace : next.width + next.gap;
    result.push(next);
  }
  return used <= width ? result : page;
}

export function fitShelves(books, width) {
  const pages = [];
  let index = 0;
  while (index < books.length) {
    let feature = books[index++];
    const position = width < 32 ? Infinity : feature.subject === 'tech' ? 2 : 5;
    let page = [];
    let remaining = width - coverSpace;
    while (index < books.length) {
      const book = books[index];
      const faceOut = books.length <= 5;
      const promote = !faceOut && !coverUrl(feature) && coverUrl(book);
      const previous = page.length === position ? null : page[page.length - 1];
      const volume = faceOut ? { book, faceOut } : placeSpine(promote ? feature : book, previous);
      const space = faceOut ? coverSpace : volume.width + volume.gap;
      if (space > remaining) break;
      if (promote) feature = book;
      page.push(volume);
      remaining -= space;
      index++;
    }
    page.splice(books.length <= 5 ? 0 : position, 0, { book: feature, faceOut: true });
    if (books.length > 5 && books.length <= 12 && page.length >= 6) {
      page = showCover(page, 0, width);
      page = showCover(page, page.length - 1, width);
    }
    pages.push(page);
  }
  return pages;
}

function printTitle(title) {
  // Keep subtitles and edition notes in the full, accessible title.
  return title.replace(/^🚀\s*/, '').split(/:| \/ |; or,| \(with bonus| \(Little Books/)[0];
}

export function Cover({ book }) {
  const { vars } = binding(book);
  const url = coverUrl(book);
  const [ratio, setRatio] = useState(null);
  const title = printTitle(book.title);
  const longestWord = Math.max(...title.split(/\s/).map(word => word.length));
  const size = Math.max(7, Math.min(17, 65 / Math.sqrt(title.length), 200 / longestWord));
  return (
    <span className={ratio ? 'book-cover printed' : 'book-cover'} style={{ ...vars, '--ratio': ratio }} aria-hidden="true">
      {!ratio && <>
        <span className="jacket-title" style={{ fontSize: size + 'cqi' }}>{title}</span>
        <span className="jacket-author">{book.author}</span>
        <Illustration book={book} />
      </>}
      {url && ratio !== 0 && (
        <img alt="" src={url} loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onLoad={({ currentTarget: image }) => setRatio(image.naturalWidth > 1 ? image.naturalWidth / image.naturalHeight : 0)}
          onError={() => setRatio(0)} />
      )}
    </span>
  );
}

export default function Book({ book, faceOut, lean, gap, onOpen, tabbable }) {
  const { style, mark, vars, width, height, author } = binding(book);
  const title = printTitle(book.title);
  const size = title.length > 38 ? 0.75 : title.length > 24 ? 0.87 : title.length > 16 ? .96 : 1.16;
  const authorSpace = (height - 1.74) * (style === 'panel' ? .21 : .26);
  return (
    <button
      type="button"
      tabIndex={tabbable ? 0 : -1}
      className={`shelf-book${faceOut ? ' face-out' : ' leaning'}`}
      aria-label={book.title + ' by ' + book.author}
      style={{
        ...vars,
        '--letter-size': Math.min(size, (width - .24) / 2) + 'em',
        flexBasis: faceOut ? 'auto' : vars['--width'],
        ...(faceOut ? { '--cover-width': coverWidth + 'em' } : {
          '--author-size': Math.max(.52, authorSpace / (.62 * Math.max(1, author.length))) + 'em',
          '--lean': -lean + 'deg',
          marginLeft: gap + 'em',
        }),
      }}
      onClick={event => onOpen(book, event.currentTarget)}
    >
      {faceOut ? <Cover book={book} /> : (
        <span className={`book-spine binding-${style}`} aria-hidden="true">
          <span className="spine-author">{author}</span>
          <span className="spine-title">{title}</span>
          <Imprint mark={mark} />
        </span>
      )}
    </button>
  );
}
