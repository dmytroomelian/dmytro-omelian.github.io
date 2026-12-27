import React from 'react';
import { Link } from 'react-router-dom';
import './BooksList.css';
import { RelatedPostLink } from './RelatedPostLink';
import {
    formatBookFinishedDate,
    formatBookScore,
    getBookAnchorId,
    getBookFinishedOn,
    getBookReviewPath,
    getBookScore,
    hasBookSummary,
} from './readingList';

function getHoverMetaLabel(book) {
    const finishedOn = formatBookFinishedDate(getBookFinishedOn(book));
    const score = formatBookScore(getBookScore(book));
    const parts = [finishedOn, score].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : null;
}

function BooksYearSection({ year, books }) {
    const bookCount = books.length;

    return (
        <section className="books-by-year" aria-label={`Books read in ${year}`}>
            <h3>
                {year}
                <span className="books-year-count">
                    {' · '}
                    {bookCount} {bookCount === 1 ? 'book' : 'books'}
                </span>
            </h3>
            <ul>
                {books.map((book, index) => {
                    const hoverMetaLabel = getHoverMetaLabel(book);
                    const anchorId = book.anchorId || getBookAnchorId(book);
                    const hasSummary = hasBookSummary(book);
                    const reviewPath = getBookReviewPath(book);

                    return (
                        <li
                            key={book.slug || `${book.title}-${index}`}
                            id={anchorId}
                            className="book-row"
                            data-book-meta={hoverMetaLabel || undefined}
                        >
                            {hasSummary ? (
                                <Link
                                    to={reviewPath}
                                    className="book-title book-title-link has-summary book-review-link"
                                >
                                    {book.title}
                                </Link>
                            ) : book.relatedPostSlug ? (
                                <RelatedPostLink
                                    book={book}
                                    className="book-title book-title-link"
                                >
                                    {book.title}
                                </RelatedPostLink>
                            ) : (
                                <span className="book-title">{book.title}</span>
                            )}{' '}
                            by {book.author}
                            {book.relatedPostSlug && hasSummary ? (
                                <>
                                    {' '}
                                    <RelatedPostLink
                                        book={book}
                                        className="book-related-link"
                                    >
                                        {book.relatedPostLabel || 'blog post'}
                                    </RelatedPostLink>
                                </>
                            ) : null}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

export default BooksYearSection;
