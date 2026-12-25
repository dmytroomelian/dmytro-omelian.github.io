import { Marked } from 'marked';

// Shared by the article page and by scripts/prerender.mjs, so that the static HTML
// search engines read is the same as what React shows.

const FOOTNOTE_REFERENCE = /^\[\^(\d+)\](?!:)/;
const FOOTNOTE = /^\[\^(\d+)\]:[ \t]+([^\n]+)(?:\n+|$)/;

function escapeAttribute(value) {
  return String(value || '')
    .replace(/&(?!#?\w+;)/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const articleMarked = new Marked({
  gfm: true,
  extensions: [
    {
      name: 'footnoteReference',
      level: 'inline',
      start(source) {
        return source.indexOf('[^');
      },
      tokenizer(source) {
        const match = FOOTNOTE_REFERENCE.exec(source);
        return match ? { type: 'footnoteReference', raw: match[0], number: match[1] } : undefined;
      },
      renderer({ number }) {
        return `<sup class="post-footnote-ref"><a id="footnote-ref-${number}" href="#footnote-${number}">${number}</a></sup>`;
      },
    },
    {
      name: 'footnote',
      level: 'block',
      start(source) {
        return source.match(/^\[\^\d+\]:/m)?.index;
      },
      tokenizer(source) {
        const match = FOOTNOTE.exec(source);
        return match
          ? {
            type: 'footnote',
            raw: match[0],
            number: match[1],
            tokens: this.lexer.inlineTokens(match[2]),
          }
          : undefined;
      },
      renderer({ number, tokens }) {
        return `<p class="post-footnote" id="footnote-${number}"><a href="#footnote-ref-${number}" aria-label="Back to reference ${number}">${number}</a> ${this.parser.parseInline(tokens)}</p>\n`;
      },
    },
    {
      // An image on its own line. Text on the line below it is the caption.
      name: 'figure',
      level: 'block',
      start(source) {
        return source.match(/^!\[/m)?.index;
      },
      tokenizer(source) {
        const match = /^!\[((?:\\.|[^\]\\])*)\]\((\S+)\)(?:\n([^\n]+))?(?:\n+|$)/.exec(source);
        return match
          ? {
            type: 'figure',
            raw: match[0],
            alt: match[1].replace(/\\(.)/g, '$1'),
            src: match[2],
            tokens: match[3] ? this.lexer.inlineTokens(match[3]) : [],
          }
          : undefined;
      },
      renderer({ alt, src, tokens }) {
        const caption = tokens.length > 0
          ? `<figcaption class="post-figcaption">${this.parser.parseInline(tokens)}</figcaption>`
          : '';
        return `<figure class="post-figure"><img class="post-image" src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}" loading="lazy" />${caption}</figure>\n`;
      },
    },
  ],
  renderer: {
    link(href, title, text) {
      const isExternal = /^https?:\/\//i.test(href);
      const attributes = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeAttribute(href)}"${attributes}>${text}</a>`;
    },
  },
});

export function renderArticleHtml(markdown) {
  return articleMarked.parse(String(markdown || ''));
}
