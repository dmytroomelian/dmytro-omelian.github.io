import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  deleteAdminBookshelfEntry, getAdminBookshelf, getPublicBookshelf, getPublicReadingList, updateAdminBookshelfEntry,
} from '../../api/siteData';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '../ui/Dialog';
import Book, { Cover, fitShelves } from './Book';
import { groupBooks, readingStatuses, subjects, unreadBooks } from './catalog';

import './Bookshelf.css';

function Icon({ name }) {
  const paths = {
    next: 'M4 12h16m-7-7 7 7-7 7',
    previous: 'M20 12H4m7-7-7 7 7 7',
    search: 'M17.5 10.5a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 5 5',
    close: 'M5 5l14 14M5 19 19 5',
    down: 'M6 9l6 6 6-6',
    shuffle: 'M3 6h2c6 0 7 12 13 12h3l-3-3m3 3-3 3M3 18h2c2 0 3.5-1.5 5-4m4-5c1.5-2 2.5-3 4-3h3l-3-3m3 3-3 3',
  };
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

function Arrow({ name, label, ...props }) {
  return (
    <button type="button" className="shelf-icon" aria-label={label} {...props}>
      <Icon name={name} />
    </button>
  );
}

function moveFocus(event) {
  const { key, currentTarget, target } = event;
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
  const books = Array.from(currentTarget.querySelectorAll('.shelf-book'));
  const index = books.indexOf(target);
  const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: books.length - 1 }[key];
  event.preventDefault();
  books[next]?.focus();
}

const Row = memo(function Row({ subject, pages, count, expanded, onOpen }) {
  const scroll = useRef(null);
  const [position, setPosition] = useState(0);
  const [preview, setPreview] = useState('');
  const label = subjects[subject] || readingStatuses[subject];
  const volumes = useMemo(() => pages.map((page, pageIndex) => (
    <div className="shelf-page" key={pageIndex}>
      <div className="shelf-volumes">
        {page.map((volume, index) => (
          <Book key={volume.book.id} {...volume} onOpen={onOpen} tabbable={pageIndex === 0 && index === 0} />
        ))}
      </div>
      <div className="shelf-board" aria-hidden="true" />
    </div>
  )), [pages, onOpen]);

  useLayoutEffect(() => {
    const track = scroll.current;
    track.scrollTo?.({ left: 0, behavior: 'instant' });
    track.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
    const first = track.querySelector('button');
    if (first) first.tabIndex = 0;
    setPosition(0);
    setPreview('');
  }, [pages, expanded]);

  function page(direction) {
    const track = scroll.current;
    track.scrollTo({ left: (position + direction) * track.getBoundingClientRect().width });
  }

  function onScroll({ currentTarget }) {
    const next = Math.round(currentTarget.scrollLeft / currentTarget.getBoundingClientRect().width);
    if (position === next) return;
    setPosition(next);
    const page = currentTarget.children[next];
    if (page && !page.contains(document.activeElement)) {
      currentTarget.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
      page.querySelector('button').tabIndex = 0;
    }
  }

  function showTitle(event) {
    setPreview(event.target.closest('button')?.getAttribute('aria-label') || '');
  }

  function focusBook(event) {
    const track = scroll.current;
    track.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
    event.target.tabIndex = 0;
    showTitle(event);
  }

  return (
    <section className="shelf-row" aria-labelledby={subject + '-heading'}>
      <div className="shelf-heading">
        <h2 id={subject + '-heading'}>{label}</h2>
        <span className="shelf-quantity">{count}</span>
        <span className="shelf-preview" aria-hidden="true">{preview}</span>
        {!expanded && pages.length > 1 && (
          <div className="shelf-arrows">
            <Arrow name="previous" label={'Previous books in ' + label} disabled={position === 0} onClick={() => page(-1)} />
            <Arrow name="next" label={'Next books in ' + label} disabled={position >= pages.length - 1} onClick={() => page(1)} />
          </div>
        )}
      </div>
      <div className={expanded ? 'shelf-stack' : 'shelf-track'} ref={scroll}
        onScroll={onScroll}
        onKeyDown={moveFocus} onMouseOver={showTitle} onMouseLeave={() => setPreview('')}
        onFocus={focusBook} onBlur={() => setPreview('')}>
        {count === 0 ? (
          <div className="shelf-page">
            <p className="empty-shelf">Open a book and choose “{label}” to put it here.</p>
            <div className="shelf-board" aria-hidden="true" />
          </div>
        ) : volumes}
      </div>
    </section>
  );
});

function BookDetails({ book, books, onChange, onClose, onTag, trigger, onMove, onRemove }) {
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState(false);
  const removeButton = useRef(null);

  function confirmRemoval(show) {
    setNotice('');
    setConfirming(show);
    if (!show) requestAnimationFrame(() => removeButton.current?.focus());
  }

  async function remove() {
    setSaving(true);
    setNotice('');
    try {
      await onRemove(book);
    } catch {
      setNotice('Couldn’t remove this book. Try again or sign in again.');
      setSaving(false);
    }
  }

  async function move(status) {
    setSaving(true);
    setNotice('');
    try {
      await onMove(book, status);
      setNotice(`Moved to ${readingStatuses[status]}.`);
    } catch {
      setNotice('Couldn’t move this book. Try again or sign in again.');
    } finally {
      setSaving(false);
    }
  }

  const index = books.indexOf(book);
  function turn(direction) {
    if (saving || confirming) return;
    setNotice('');
    onChange(books[(index + books.length + direction) % books.length]);
  }
  function navigate(event) {
    if (event.key === 'ArrowRight') turn(1);
    if (event.key === 'ArrowLeft') turn(-1);
  }
  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="book-details" onKeyDown={navigate}
        onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
        <DialogClose className="shelf-icon book-close" aria-label="Close book" disabled={saving}><Icon name="close" /></DialogClose>
        <div className="book-display"><Cover book={book} key={book.id} /></div>
        <div className="book-description" aria-live="polite">
          <p className="book-subject">{subjects[book.subject]}</p>
          <DialogTitle>{book.title}</DialogTitle>
          <DialogDescription>{book.author}</DialogDescription>
          {onMove && (
            <div className="book-move">
              <div role="group" aria-label="Reading status">
                {Object.entries(readingStatuses).map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={value === book.status}
                    disabled={saving || confirming || value === book.status} onClick={() => move(value)}>
                    {label}
                  </button>
                ))}
              </div>
              {!confirming && <p role="status">{saving ? 'Saving…' : notice}</p>}
            </div>
          )}
          {book.isOnline && <p className="book-status">Online</p>}
          {book.url && <a href={book.url} target="_blank" rel="noopener noreferrer">Visit book page ↗</a>}
          {book.tags.length > 0 && (
            <div className="book-tags">
              {book.tags.map(tag => <button key={tag} type="button" disabled={saving} onClick={() => onTag(tag)}>{tag}</button>)}
            </div>
          )}
          {onRemove && confirming ? (
            <div className="book-removal" role="group" aria-label="Confirm removal">
              <p>{book.copies
                ? `Remove “${book.copies[0].title}” by ${book.copies[0].author}? Other copies will stay on the shelf.`
                : 'Remove this book from the shelf?'}</p>
              <p>This permanently deletes the entry and its notes.</p>
              {notice && <p role="alert">{notice}</p>}
              <button type="button" autoFocus disabled={saving} onClick={() => confirmRemoval(false)}>Cancel</button>
              <button type="button" className="confirm-remove" disabled={saving} onClick={remove}>
                {saving ? 'Removing…' : 'Remove'}
              </button>
            </div>
          ) : (books.length > 1 || onRemove) && (
            <div className="shelf-arrows">
              {onRemove && (
                <button type="button" className="book-remove" ref={removeButton} disabled={saving}
                  onClick={() => confirmRemoval(true)}>Remove from shelf</button>
              )}
              {books.length > 1 && <>
                <Arrow name="previous" label="Previous book" disabled={saving} onClick={() => turn(-1)} />
                <Arrow name="next" label="Next book" disabled={saving} onClick={() => turn(1)} />
              </>}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Bookshelf({ adminKeyword, onEdit, onLogout }) {
  const admin = Boolean(adminKeyword);
  const [params, setParams] = useSearchParams();
  const category = params.get('category');
  const subject = Object.hasOwn(subjects, category) ? category : '';
  const [books, setBooks] = useState(null);
  const [width, setWidth] = useState(72);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const trigger = useRef(null);
  const search = useRef(null);
  const wall = useRef(null);

  useEffect(() => {
    let active = true;
    setFailed(false);
    const shelf = admin ? getAdminBookshelf(adminKeyword) : getPublicBookshelf();
    Promise.all([shelf, getPublicReadingList()])
      .then(([entries, finished]) => {
        if (active) setBooks(unreadBooks(entries, finished, { admin }));
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt, admin, adminKeyword]);

  useLayoutEffect(() => {
    const node = wall.current;
    if (typeof ResizeObserver === 'undefined') return;
    function measure() {
      // Allow for the inset on both ends and subpixel rounding.
      setWidth(node.clientWidth / parseFloat(getComputedStyle(node).fontSize) - 2.3);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const categories = useMemo(() => groupBooks(books || [], '', ''), [books]);
  const rows = useMemo(() => groupBooks(books || [], query, subject, { admin }).map(([key, group]) => ({
    subject: key, count: group.length, pages: fitShelves(group, width),
  })), [books, query, subject, width, admin]);
  const matches = useMemo(() => rows.flatMap(row => row.pages.flatMap(page => page.map(item => item.book))), [rows]);
  const openBook = useCallback((book, button) => {
    trigger.current = button;
    setSelected(book);
  }, []);

  async function moveBook(book, status) {
    const result = await updateAdminBookshelfEntry(adminKeyword, book.id, { status });
    if (result.entry?.status !== status || result.entry.id !== book.id) throw new Error('Move not confirmed');
    const moved = { ...book, status };
    setBooks(previous => previous.map(item => item === book ? moved : item));
    setSelected(moved);
    trigger.current = search.current;
  }

  async function removeBook(book) {
    const result = await deleteAdminBookshelfEntry(adminKeyword, book.id);
    if (result?.deleted !== true) throw new Error('Removal not confirmed');
    const copies = book.copies?.filter(entry => entry.id !== book.id) || [];
    const remaining = unreadBooks(copies, [], { admin: true });
    const next = books.flatMap(item => item.id === book.id ? remaining : [item]);
    trigger.current = search.current;
    setSelected(null);
    setBooks(next);
    if (subject && !next.some(item => item.subject === subject)) filter(query, '');
  }

  function filter(text, category) {
    setQuery(text);
    if (category !== subject) {
      const next = new URLSearchParams(params);
      if (category) next.set('category', category);
      else next.delete('category');
      setParams(next, { replace: true });
    }
    if (wall.current.getBoundingClientRect().top < 0) {
      wall.current.scrollIntoView({ behavior: 'instant' });
    }
  }

  function browseTag(tag) {
    trigger.current = search.current;
    setSelected(null);
    filter('#' + tag, '');
  }

  return (
    <div className="bookshelf-container" ref={wall}>
      {admin && (
        <div className="shelf-admin-nav">
          <button type="button" onClick={onEdit}>← Bookshelf editor</button>
          <span>Private view</span>
          <button type="button" onClick={onLogout}>Log out</button>
        </div>
      )}
      <div className="shelf-tools">
        <div className="shelf-title">
          <h1>My bookshelf</h1>
          {books && <span role="status">{matches.length.toLocaleString('en-US')} {matches.length === 1 ? 'book' : 'books'}{!query && !subject && ' to read'}</span>}
        </div>
        {books?.length > 0 && (
          <div className="shelf-filters">
            <div className="shelf-search">
              <Icon name="search" />
              <input type="search" placeholder="Search titles, authors, tags" aria-label="Search titles, authors, or tags"
                value={query} ref={search} onChange={event => filter(event.target.value, subject)} />
              {query && <Arrow name="close" label="Clear search" onClick={() => { filter('', subject); search.current.focus(); }} />}
            </div>
            <div className="shelf-select">
              <select aria-label="Category" value={subject} onChange={event => filter(query, event.target.value)}>
                <option value="">All categories</option>
                {categories.map(([key]) => <option key={key} value={key}>{subjects[key]}</option>)}
              </select>
              <Icon name="down" />
            </div>
            <button className="shelf-icon shuffle" type="button" title="Pick a random book" aria-label="Pick a random book"
              disabled={!matches.length} onClick={event => openBook(matches[Math.floor(Math.random() * matches.length)], event.currentTarget)}>
              <Icon name="shuffle" />
            </button>
          </div>
        )}
      </div>
      {failed ? (
        <p className="shelf-feedback" role="alert">Couldn’t load the bookshelf and reading log. <button onClick={() => setAttempt(n => n + 1)}>Try again</button></p>
      ) : !books ? <p className="shelf-feedback" role="status">Loading bookshelf…</p> : (
        <>
          {rows.map(row => <Row key={row.subject} {...row} expanded={Boolean(subject)} onOpen={openBook} />)}
          {!books.length ? <p className="shelf-feedback">No unread books on the shelf.</p> : !matches.length && (
            <p className="shelf-feedback">No books match. <button onClick={() => filter('', '')}>Show all books</button></p>
          )}
        </>
      )}
      {selected && <BookDetails book={selected} books={matches} onChange={setSelected}
        onClose={() => setSelected(null)} onTag={browseTag} trigger={trigger}
        onMove={admin ? moveBook : undefined} onRemove={admin ? removeBook : undefined} />}
    </div>
  );
}

export default Bookshelf;
