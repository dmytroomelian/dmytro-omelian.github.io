import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../ui/Button';
import { renderMarkdownToHtml } from '../../utils/markdown';
import { RelatedPostLink } from './RelatedPostLink';
import {
  formatBookFinishedDate,
  formatBookScore,
  getBookFinishedOn,
  getBookScore,
  getBookSummary,
} from './readingList';
import { usePublicReadingList } from './usePublicReadingList';
import './BooksList.css';

function decodeSlugParam(value) {
  const rawValue = String(value || '');

  try {
    return decodeURIComponent(rawValue);
  } catch (error) {
    return rawValue;
  }
}

function BackToBooks() {
  return (
    <Button as={Link} to="/books" className="go-back book-review-back" variant="text">
      Go back to books
    </Button>
  );
}

function BookReview() {
  const { slug } = useParams();
  const { books, isLoading, error } = usePublicReadingList();

  const decodedSlug = decodeSlugParam(slug);
  const book = !isLoading && !error
    ? books.find((entry) => entry.slug === slug || entry.slug === decodedSlug)
    : null;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = book
      ? `${book.title} — Book review | Dima Omelian`
      : 'Book review | Dima Omelian';

    return () => {
      document.title = previousTitle;
    };
  }, [book]);

  if (isLoading) {
    return (
      <div className="books-list-container book-review-page">
        <div className="book-review">
          <BackToBooks />
          <p className="books-feedback" role="status">Loading book review...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="books-list-container book-review-page">
        <div className="book-review">
          <BackToBooks />
          <p className="books-feedback books-feedback-error" role="alert">{error}</p>
        </div>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="books-list-container book-review-page">
        <div className="book-review">
          <BackToBooks />
          <h1 className="books-container-title">Book not found</h1>
          <p className="books-feedback">This book is not in the reading list.</p>
        </div>
      </div>
    );
  }

  const summaryMarkdown = getBookSummary(book);
  const finishedOn = formatBookFinishedDate(getBookFinishedOn(book));
  const score = formatBookScore(getBookScore(book));
  const hasMeta = Boolean(book.year || finishedOn || score);

  return (
    <div className="books-list-container book-review-page">
      <article className="book-review">
        <BackToBooks />
        <h1 className="books-container-title book-review-title">{book.title}</h1>
        <p className="book-review-author">by {book.author}</p>

        {hasMeta && (
          <div className="book-review-meta">
            {book.year ? <span>Year: {book.year}</span> : null}
            {finishedOn ? <span>Finished: {finishedOn}</span> : null}
            {score ? <span>Score: {score}</span> : null}
          </div>
        )}

        {book.relatedPostSlug ? (
          <p className="book-review-related">
            Related:{' '}
            <RelatedPostLink book={book} className="book-related-link">
              {book.relatedPostLabel || 'blog post'}
            </RelatedPostLink>
          </p>
        ) : null}

        {summaryMarkdown ? (
          <div
            className="book-review-body"
            dangerouslySetInnerHTML={{
              __html: renderMarkdownToHtml(summaryMarkdown),
            }}
          />
        ) : (
          <p className="book-review-empty">No written note yet.</p>
        )}
      </article>
    </div>
  );
}

export default BookReview;
