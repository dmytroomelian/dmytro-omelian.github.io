import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import BooksYearSection from './BooksYearSection';
import { getLegacyBookSlugFromHash, groupBooksByYear } from './readingList';
import { useNarrowViewport } from './useNarrowViewport';
import { usePublicReadingList } from './usePublicReadingList';
import { Button } from '../ui/Button';

import './BooksList.css';

function Books() {
  const location = useLocation();
  const navigate = useNavigate();
  const { books, isLoading: isLoadingBooks, error: booksError } = usePublicReadingList();
  const booksByYear = useMemo(() => groupBooksByYear(books), [books]);
  const latestYear = booksByYear[0]?.year;
  const [openYears, setOpenYears] = useState(() => new Set());
  const isNarrowIndex = useNarrowViewport('(max-width: 900px)');
  const [isNarrowIndexOpen, setIsNarrowIndexOpen] = useState(false);

  useEffect(() => {
    if (latestYear === undefined) {
      return;
    }

    setOpenYears((current) => {
      if (current.size > 0) {
        return current;
      }

      return new Set([latestYear]);
    });
  }, [latestYear]);

  const legacyReviewSlug = getLegacyBookSlugFromHash(location.hash);

  useEffect(() => {
    if (!legacyReviewSlug || isLoadingBooks || booksError) {
      return;
    }

    const matchingBook = books.find((book) => book.slug === legacyReviewSlug);

    if (matchingBook) {
      navigate(`/books/${encodeURIComponent(matchingBook.slug)}`, { replace: true });
    }
  }, [legacyReviewSlug, books, isLoadingBooks, booksError, navigate]);

  const handleIndexLinkClick = (event, anchorId) => {
    const target = document.getElementById(anchorId);
    if (!target) {
      return;
    }

    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleYearToggle = (year, isOpen) => {
    setOpenYears((current) => {
      if (current.has(year) === isOpen) {
        return current;
      }

      const next = new Set(current);
      if (isOpen) {
        next.add(year);
      } else {
        next.delete(year);
      }
      return next;
    });
  };

  return (
    <div className="books-list-container books-index-page">
      <div className="books-header">
        <h1 className="books-container-title">Books I&apos;ve read</h1>
        <p className="books-container-intro">An incomplete list of what I&apos;ve been reading lately.</p>
      </div>

      {isLoadingBooks && <p className="books-feedback">Loading reading list...</p>}
      {!isLoadingBooks && booksError && <p className="books-feedback books-feedback-error">{booksError}</p>}

      {!isLoadingBooks && !booksError && (
        <div className="books-layout">
          {booksByYear.length > 0 && (
            <details
              className="books-index-disclosure"
              open={!isNarrowIndex || isNarrowIndexOpen}
              onToggle={(event) => {
                if (isNarrowIndex) {
                  setIsNarrowIndexOpen(event.currentTarget.open);
                }
              }}
            >
              <summary className="books-index-summary">Index</summary>
              <nav className="books-index" aria-label="Books index">
                {booksByYear.map(({ year, books: yearBooks }) => (
                  <details
                    key={year}
                    className="books-index-year"
                    open={openYears.has(year)}
                    onToggle={(event) => handleYearToggle(year, event.currentTarget.open)}
                  >
                    <summary className="books-index-year-summary">
                      <span>{year}</span>
                    </summary>
                    <ul className="books-index-list">
                      {yearBooks.map((book) => (
                        <li key={book.slug}>
                          <a
                            className="books-index-link"
                            href={`#${book.anchorId}`}
                            onClick={(event) => handleIndexLinkClick(event, book.anchorId)}
                          >
                            {book.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </nav>
            </details>
          )}

          <div className="books-list-main">
            {booksByYear.map(({ year, books: yearBooks }) => (
              <BooksYearSection key={year} year={String(year)} books={yearBooks} />
            ))}

            {booksByYear.length === 0 && (
              <p className="books-feedback">Nothing here yet.</p>
            )}

            <hr className="books-divider" />
            <p className="books-bookshelf-link">
              <Button as={Link} to="/bookshelf" className="books-bookshelf-anchor" variant="text">My bookshelf</Button>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default Books;
