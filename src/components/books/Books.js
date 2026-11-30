import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPublicReadingList } from '../../api/siteData';
import BooksYearSection from './BooksYearSection';
import { groupBooksByYear } from './readingList';
import { Button } from '../ui/Button';

import './BooksList.css';

function Books() {
  const [books, setBooks] = useState([]);
  const [isLoadingBooks, setIsLoadingBooks] = useState(true);
  const [booksError, setBooksError] = useState('');
  const booksByYear = useMemo(() => groupBooksByYear(books), [books]);

  useEffect(() => {
    let isActive = true;

    setIsLoadingBooks(true);
    setBooksError('');

    getPublicReadingList()
      .then((nextBooks) => {
        if (!isActive) {
          return;
        }

        setBooks(nextBooks);
      })
      .catch((error) => {
        if (!isActive) {
          return;
        }

        setBooksError(error.message || 'Failed to load reading list.');
      })
      .finally(() => {
        if (isActive) {
          setIsLoadingBooks(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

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
