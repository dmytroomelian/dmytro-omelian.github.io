import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { posts } from './Posts';
import { Button, IconButton } from '../ui/Button';
import './LatestPostPopup.css';

export const POPUP_DELAY_MS = 5000;
export const DISMISSED_STORAGE_PREFIX = 'latest-post-popup-dismissed:';

export function getLatestListedPost(postList = posts) {
  return postList.reduce((latest, post) => {
    if (post.unlisted || !post.date) {
      return latest;
    }

    const publishedAt = Date.parse(post.date);
    if (Number.isNaN(publishedAt)) {
      return latest;
    }

    if (!latest || publishedAt > latest.publishedAt) {
      return { post, publishedAt };
    }

    return latest;
  }, null)?.post || null;
}

function isDismissed(slug) {
  try {
    return window.sessionStorage.getItem(`${DISMISSED_STORAGE_PREFIX}${slug}`) === '1';
  } catch {
    return false;
  }
}

function rememberDismissed(slug) {
  try {
    window.sessionStorage.setItem(`${DISMISSED_STORAGE_PREFIX}${slug}`, '1');
  } catch {
    // The popup still closes for this page when browser storage is unavailable.
  }
}

function LatestPostPopup({ post = getLatestListedPost() }) {
  const [isVisible, setIsVisible] = useState(false);
  const slug = post?.slug;

  const dismiss = useCallback(() => {
    setIsVisible(false);
    if (slug) {
      rememberDismissed(slug);
    }
  }, [slug]);

  useEffect(() => {
    if (!post || !slug || isDismissed(slug)) {
      return undefined;
    }

    const timer = window.setTimeout(() => setIsVisible(true), POPUP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [post, slug]);

  useEffect(() => {
    if (!isVisible) {
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        dismiss();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismiss, isVisible]);

  if (!post || !isVisible) {
    return null;
  }

  const externalUrl = post.externalUrl || post.substackUrl;
  const postLinkProps = externalUrl
    ? {
        as: 'a',
        href: externalUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
      }
    : {
        as: Link,
        to: `/blog/${post.slug}`,
      };

  return createPortal(
    <aside className="latest-post-popup" aria-label="Latest post">
      <IconButton
        className="latest-post-popup-close"
        label="Dismiss latest post prompt"
        onClick={dismiss}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      </IconButton>
      <h2 className="latest-post-popup-heading">
        <span className="latest-post-popup-dot" aria-hidden="true" />
        Check out my latest post!
      </h2>
      <Button
        {...postLinkProps}
        className="latest-post-popup-link"
        variant="secondary"
      >
        <span className="latest-post-popup-title">{post.title}</span>
        <span className="latest-post-popup-arrow" aria-hidden="true">&rarr;</span>
      </Button>
    </aside>,
    document.body,
  );
}

export default LatestPostPopup;
