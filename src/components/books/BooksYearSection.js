import React from 'react';
import { Link } from 'react-router-dom';
import './BooksList.css';
import { renderMarkdownToHtml } from '../../utils/markdown';
import { IconButton } from '../ui/Button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '../ui/Dialog';
import {
    getBookFinishedOn,
    getBookScore,
    getBookSummary,
    hasBookSummary,
} from './readingList';

function getBookHash(slug) {
    return slug ? `#book-${encodeURIComponent(slug)}` : '';
}

function getBookFromHash(books) {
    if (typeof window === 'undefined') return null;

    const { hash } = window.location;
    if (!hash || !hash.startsWith('#book-')) return null;

    let slug = hash.replace('#book-', '');
    try {
        slug = decodeURIComponent(slug);
    } catch (error) {
        return null;
    }
    if (!slug) return null;

    return books.find((book) => book.slug === slug && hasBookSummary(book)) || null;
}

function isExternalLinkTarget(value) {
    return /^https?:\/\//i.test(String(value || '').trim());
}

function getInternalBlogPath(value) {
    const trimmedValue = String(value || '').trim();
    const blogPathMatch = trimmedValue.match(/^\/?blog\/([^/?#]+)/i);
    let slug = blogPathMatch ? blogPathMatch[1] : trimmedValue;

    try {
        slug = decodeURIComponent(slug);
    } catch (error) {
        // Keep the raw slug if it is not URI-encoded.
    }

    return `/blog/${encodeURIComponent(slug)}`;
}

function getRelatedPostLinkTarget(book) {
    const target = String(book?.relatedPostSlug || '').trim();

    if (!target) {
        return null;
    }

    return isExternalLinkTarget(target)
        ? { href: target, isExternal: true }
        : { href: getInternalBlogPath(target), isExternal: false };
}

function RelatedPostLink({ book, className, children }) {
    const target = getRelatedPostLinkTarget(book);

    if (!target) {
        return null;
    }

    if (target.isExternal) {
        return (
            <a
                href={target.href}
                className={className}
                target="_blank"
                rel="noreferrer"
            >
                {children}
            </a>
        );
    }

    return (
        <Link to={target.href} className={className}>
            {children}
        </Link>
    );
}

function formatBookFinishedDate(value) {
    const dateMatch = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!dateMatch) {
        return null;
    }

    return `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]}`;
}

function formatBookScore(value) {
    if (value === undefined || value === null || value === '') {
        return null;
    }

    const numericScore = Number(value);

    if (!Number.isFinite(numericScore)) {
        return null;
    }

    const normalizedScore = numericScore % 1 === 0 ? `${numericScore.toFixed(0)}` : `${numericScore.toFixed(1)}`;
    return `${normalizedScore}/5`;
}

function getHoverMetaLabel(book) {
    const finishedOn = formatBookFinishedDate(getBookFinishedOn(book));
    const score = formatBookScore(getBookScore(book));
    const parts = [finishedOn, score].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : null;
}

function BookNoteModal({ book, onClose, onCloseAutoFocus }) {
    const summaryMarkdown = getBookSummary(book);
    const finishedOn = formatBookFinishedDate(getBookFinishedOn(book));
    const score = formatBookScore(getBookScore(book));

    return (
        <Dialog
            open
            onOpenChange={(nextOpen) => {
                if (!nextOpen) {
                    onClose();
                }
            }}
        >
            <DialogContent
                className="book-note-modal"
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <header className="book-note-header">
                    <div className="book-note-heading">
                        <DialogTitle className="book-note-title">
                            {book.title}
                        </DialogTitle>
                        <DialogDescription asChild>
                            <div className="book-note-description">
                                <p className="book-note-author">by {book.author}</p>
                                {(finishedOn || score) && (
                                    <p className="book-note-meta">
                                        {finishedOn ? `Finished: ${finishedOn}` : null}
                                        {finishedOn && score ? ' · ' : null}
                                        {score ? `Score: ${score}` : null}
                                    </p>
                                )}
                            </div>
                        </DialogDescription>
                    </div>
                    <DialogClose asChild>
                        <IconButton
                            label="Close book note"
                            size="md"
                            className="book-note-close"
                        >
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                            </svg>
                        </IconButton>
                    </DialogClose>
                </header>

                <div className="book-note-content">
                    {summaryMarkdown ? (
                        <div
                            className="book-note-body"
                            dangerouslySetInnerHTML={{
                                __html: renderMarkdownToHtml(summaryMarkdown),
                            }}
                        />
                    ) : (
                        <p className="book-note-empty">No written note yet.</p>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

function BooksYearSection({ year, books }) {
    const [selectedBook, setSelectedBook] = React.useState(null);
    const summaryTriggerRef = React.useRef(null);
    const bookCount = books.length;

    const handleOpenSummary = (book, triggerElement) => {
        if (!hasBookSummary(book)) return;

        summaryTriggerRef.current = triggerElement || null;
        setSelectedBook(book);

        if (typeof window !== 'undefined' && book.slug) {
            const newHash = getBookHash(book.slug);
            if (window.location.hash !== newHash) {
                window.history.replaceState(null, '', newHash);
            }
        }
    };

    const handleCloseSummary = () => {
        setSelectedBook(null);

        if (typeof window !== 'undefined') {
            const { pathname, search, hash } = window.location;
            if (hash && hash.startsWith('#book-')) {
                window.history.replaceState(null, '', pathname + search);
            }
        }
    };

    const handleCloseAutoFocus = (event) => {
        const triggerElement = summaryTriggerRef.current;

        if (triggerElement && typeof document !== 'undefined' && document.contains(triggerElement)) {
            event.preventDefault();
            triggerElement.focus();
        }

        summaryTriggerRef.current = null;
    };

    React.useEffect(() => {
        if (typeof window === 'undefined') return undefined;

        const syncSelectedBook = () => {
            setSelectedBook(getBookFromHash(books));
        };

        syncSelectedBook();
        window.addEventListener('hashchange', syncSelectedBook);

        return () => {
            window.removeEventListener('hashchange', syncSelectedBook);
        };
    }, [books]);

    return (
        <div>
            <div className="books-by-year">
                <h3>
                    {year}
                    <span className="books-year-count">
                        {' · '}
                        {bookCount} {bookCount === 1 ? 'book' : 'books'}
                    </span>
                </h3>
                <ul>
                    {books
                        .map((book, index) => {
                            const hoverMetaLabel = getHoverMetaLabel(book);

                            return (
                                <li
                                    key={book.slug || `${book.title}-${index}`}
                                    id={book.slug ? `book-${book.slug}` : undefined}
                                    data-book-meta={hoverMetaLabel || undefined}
                                >
                                    {hasBookSummary(book) ? (
                                        <button
                                            type="button"
                                            className="book-title book-title-button has-summary"
                                            onClick={(event) => handleOpenSummary(book, event.currentTarget)}
                                        >
                                            {book.title}
                                        </button>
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
                                    {book.relatedPostSlug && hasBookSummary(book) ? (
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
            </div>

            {selectedBook && (
                <BookNoteModal
                    book={selectedBook}
                    onClose={handleCloseSummary}
                    onCloseAutoFocus={handleCloseAutoFocus}
                />
            )}
        </div>
    );
}

export default BooksYearSection;
