import React, { useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import BooksYearSection from './BooksYearSection';
import { getLegacyBookSlugFromHash, groupBooksByYear } from './readingList';
import { usePublicReadingList } from './usePublicReadingList';
import { Button } from '../ui/Button';

import './BooksList.css';

function Books() {
  const location = useLocation();
  const navigate = useNavigate();
  const { books, isLoading: isLoadingBooks, error: booksError } = usePublicReadingList();
  const booksByYear = useMemo(() => groupBooksByYear(books), [books]);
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

  return (
    <div className="books-list-container">
      <h1 className="books-container-title">Books I&apos;ve read</h1>
      <p className="books-container-intro">An incomplete list of what I&apos;ve been reading lately.</p>

      {isLoadingBooks && <p className="books-feedback">Loading reading list...</p>}
      {!isLoadingBooks && booksError && <p className="books-feedback books-feedback-error">{booksError}</p>}

      {!isLoadingBooks && !booksError && booksByYear.map(({ year, books: yearBooks }) => (
        <BooksYearSection key={year} year={String(year)} books={yearBooks} />
      ))}

      {!isLoadingBooks && !booksError && booksByYear.length === 0 && (
        <p className="books-feedback">Nothing here yet.</p>
      )}

      {!isLoadingBooks && !booksError && (
        <>
          <hr className="books-divider" />
          <p className="books-bookshelf-link">
            <Button as={Link} to="/bookshelf" className="books-bookshelf-anchor" variant="text">My bookshelf</Button>
          </p>
        </>
      )}
    </div>
  );
}

export default Books;
