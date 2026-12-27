import React from 'react';
import { Link } from 'react-router-dom';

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

export function getRelatedPostLinkTarget(book) {
  const target = String(book?.relatedPostSlug || '').trim();

  if (!target) {
    return null;
  }

  return isExternalLinkTarget(target)
    ? { href: target, isExternal: true }
    : { href: getInternalBlogPath(target), isExternal: false };
}

export function RelatedPostLink({ book, className, children }) {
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
