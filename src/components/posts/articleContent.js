import { renderArticleHtml } from '../../utils/articleMarkdown.mjs';

// scripts/prerender.mjs writes the article into the page. Read it before React replaces
// the markup, so the text never disappears while the markdown file loads.
const prerenderedElement = typeof document === 'undefined'
  ? null
  : document.querySelector('[data-prerendered-article]');
const prerendered = prerenderedElement
  ? { slug: prerenderedElement.dataset.prerenderedArticle, html: prerenderedElement.innerHTML }
  : null;

export function getPrerenderedArticle(slug) {
  return prerendered?.slug === slug ? prerendered.html : null;
}

export async function loadArticleHtml(slug) {
  const response = await fetch(`/blog/${encodeURIComponent(slug)}.md`);

  if (!response.ok) {
    throw new Error(`Could not load the article "${slug}".`);
  }

  return renderArticleHtml(await response.text());
}
