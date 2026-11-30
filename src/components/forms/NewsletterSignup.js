import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, IconButton } from '../ui/Button';
import './NewsletterSignup.css';

const PUBLICATION_URL = 'https://www.learnedanyway.com/welcome';
const PROMPT_SEEN_KEY = 'newsletter-prompt-seen';
const PROMPT_DISMISSED_KEY = 'newsletter-prompt-dismissed-at';
const DISMISS_DURATION = 30 * 24 * 60 * 60 * 1000;

function canShowPrompt() {
  try {
    const dismissedAt = Number(window.localStorage.getItem(PROMPT_DISMISSED_KEY));
    return window.sessionStorage.getItem(PROMPT_SEEN_KEY) !== '1'
      && (!dismissedAt || Date.now() - dismissedAt >= DISMISS_DURATION);
  } catch {
    return true;
  }
}

function rememberPrompt() {
  try {
    window.sessionStorage.setItem(PROMPT_SEEN_KEY, '1');
  } catch {
    // The prompt still works when browser storage is unavailable.
  }
}

function PublicationLink({ onClick }) {
  return (
    <Button
      as="a"
      className="newsletter-link"
      size="md"
      variant="secondary"
      href={PUBLICATION_URL}
      onClick={onClick}
      target="_blank"
      rel="noopener noreferrer"
    >
      Subscribe
    </Button>
  );
}

function NewsletterSignup({ contentRef }) {
  const inlineRef = useRef(null);
  const suppressedRef = useRef(false);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    if (!canShowPrompt()) {
      return undefined;
    }

    let hasWaited = false;
    let hasShown = false;
    let animationFrame;

    const checkProgress = () => {
      if (!hasWaited || hasShown || suppressedRef.current || !contentRef?.current || !inlineRef.current) {
        return;
      }

      const content = contentRef.current.getBoundingClientRect();
      const readingDistance = content.height - window.innerHeight;
      const isEditing = document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');

      if (readingDistance <= 0 || window.scrollY < 300 || isEditing
        || inlineRef.current.getBoundingClientRect().bottom > 0
        || -content.top / readingDistance < 0.4 || !canShowPrompt()) {
        return;
      }

      hasShown = true;
      rememberPrompt();
      setShowPrompt(true);
    };

    const scheduleCheck = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(checkProgress);
    };

    const timer = window.setTimeout(() => {
      hasWaited = true;
      checkProgress();
    }, 10000);

    window.addEventListener('scroll', scheduleCheck, { passive: true });
    window.addEventListener('resize', scheduleCheck);

    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener('scroll', scheduleCheck);
      window.removeEventListener('resize', scheduleCheck);
    };
  }, [contentRef]);

  const dismissPrompt = useCallback(() => {
    suppressedRef.current = true;
    setShowPrompt(false);
    rememberPrompt();
    try {
      window.localStorage.setItem(PROMPT_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Dismissal still takes effect for this page without browser storage.
    }
  }, []);

  useEffect(() => {
    if (!showPrompt) {
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        dismissPrompt();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissPrompt, showPrompt]);

  const onOpenPublication = () => {
    suppressedRef.current = true;
    rememberPrompt();
    setShowPrompt(false);
  };

  return (
    <>
      <div className="newsletter-signup" ref={inlineRef}>
        <PublicationLink onClick={onOpenPublication} />
      </div>
      {showPrompt && createPortal(
        <aside className="newsletter-prompt" aria-label="Subscribe to new writing">
          <IconButton
            className="newsletter-dismiss"
            label="Dismiss subscription prompt"
            onClick={dismissPrompt}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.3" />
            </svg>
          </IconButton>
          <p className="newsletter-prompt-title">New writing, by email.</p>
          <PublicationLink onClick={onOpenPublication} />
        </aside>,
        document.body,
      )}
    </>
  );
}

export default NewsletterSignup;
