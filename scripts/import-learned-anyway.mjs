/**
 * Imports every public Learned Anyway article into this site.
 *
 * For each post it writes:
 *   public/blog/<slug>.md             the article as plain markdown
 *   public/images/posts/<slug>/*      its images, resized by the Substack CDN
 *   src/data/articles.json            titles, dates and SEO metadata
 *
 * Run `npm run import:articles` after publishing on Learned Anyway. The generated
 * files are overwritten on every run, so edit articles on Learned Anyway instead.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import TurndownService from 'turndown';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICATION_ORIGIN = 'https://www.learnedanyway.com';
const ARCHIVE_PAGE_SIZE = 25;

// Articles that already had a different address on this site keep it.
const SITE_SLUGS = {
  '2025-year-in-review': '2025-year-in-review-building-momentum-through-systems',
  'first-one': 'trying-to-experiment-with-different-concepts-of-writing',
};

// Reachable by direct link, but left out of the writing index and the sitemap.
const UNLISTED = new Set(['first-one']);

const ARTICLE_LINK = /^https?:\/\/(?:(?:www\.)?learnedanyway\.com|domelian\.substack\.com|open\.substack\.com\/pub\/domelian)\/p\/([a-z0-9-]+)\/?(?:\?[^#]*)?$/i;

const SKIPPED_BLOCKS = [
  'button-wrapper',
  'subscription-widget-wrap-editor',
  'subscription-widget-wrap',
  'paywall-jump',
];

export function toSiteSlug(sourceSlug) {
  return SITE_SLUGS[sourceSlug] || sourceSlug;
}

function rewriteLink(href, knownSlugs) {
  const slug = ARTICLE_LINK.exec(href)?.[1];
  return slug && knownSlugs.has(slug) ? `/blog/${toSiteSlug(slug)}` : href;
}

/** Mentions arrive as empty elements, so the name has to be written into the text. */
function fillMentions(html) {
  return html.replace(/<span class="mention-wrap" data-attrs="([^"]*)"[^>]*><\/span>/g, (match, attrs) => (
    /&quot;name&quot;:&quot;(.*?)&quot;/.exec(attrs)?.[1] || ''
  ));
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function escapeAlt(value) {
  return cleanText(value).replace(/[[\]\\]/g, '\\$&');
}

function getAttrs(node) {
  try {
    return JSON.parse(node.getAttribute('data-attrs') || '{}');
  } catch {
    return {};
  }
}

/** Substack wraps the uploaded file in a CDN URL. Return the uploaded file's URL. */
export function getOriginalImageUrl(src) {
  const encoded = /\/(https?%3A%2F%2F[^/]+)$/i.exec(src)?.[1];
  return encoded ? decodeURIComponent(encoded) : src;
}

function getImageName(originalUrl) {
  const fileName = path.posix.basename(new URL(originalUrl).pathname);
  return fileName.split(/[-_.]/)[0].replace(/[^a-z0-9]/gi, '').toLowerCase();
}

/** Converts Substack HTML to markdown and lists the images it refers to. */
export function convertArticle({ html, sourceUrl, title, siteSlug, knownSlugs }) {
  const images = new Map();
  const turndown = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    hr: '---',
    // Elements without text are dropped before the rules run, so keep the embeds.
    blankReplacement(content, node) {
      if (node.nodeName === 'DIV' && node.classList.contains('native-video-embed')) {
        return `\n\n[Watch the video on Learned Anyway](${sourceUrl})\n\n`;
      }
      if (node.classList.contains('digest-post-embed')) {
        return digestLink(node);
      }
      if (node.classList.contains('image-gallery-embed')) {
        return galleryImage(node);
      }
      if (node.classList.contains('youtube-wrap')) {
        return youtubeLink(node);
      }
      return node.isBlock ? '\n\n' : '';
    },
  });

  function registerImage(src, alt) {
    const originalUrl = getOriginalImageUrl(src);
    const publicPath = `/images/posts/${siteSlug}/${getImageName(originalUrl)}.webp`;
    images.set(publicPath, originalUrl);
    return `![${escapeAlt(alt)}](${publicPath})`;
  }

  function digestLink(node) {
    const { title: linkTitle, canonical_url: url } = getAttrs(node);
    return url ? `\n\n[${escapeAlt(linkTitle)}](${rewriteLink(url, knownSlugs)})\n\n` : '';
  }

  function galleryImage(node) {
    const gallery = getAttrs(node).gallery || {};
    const src = gallery.staticGalleryImage?.src || gallery.images?.[0]?.src;
    if (!src) {
      return '';
    }
    const caption = cleanText(gallery.caption);
    const image = registerImage(src, gallery.alt || caption || `Photos from “${title}”`);
    return `\n\n${image}${caption ? `\n${turndown.escape(caption)}` : ''}\n\n`;
  }

  function youtubeLink(node) {
    const { videoId } = getAttrs(node);
    return videoId ? `\n\n[Watch the video on YouTube](https://www.youtube.com/watch?v=${videoId})\n\n` : '';
  }

  const hasClass = (name) => (node) => node.classList?.contains(name);

  turndown.addRule('skipped', {
    filter: (node) => SKIPPED_BLOCKS.some((name) => node.classList?.contains(name)),
    replacement: () => '',
  });
  turndown.addRule('digest', { filter: hasClass('digest-post-embed'), replacement: (_, node) => digestLink(node) });
  turndown.addRule('gallery', { filter: hasClass('image-gallery-embed'), replacement: (_, node) => galleryImage(node) });
  turndown.addRule('youtube', { filter: hasClass('youtube-wrap'), replacement: (_, node) => youtubeLink(node) });
  turndown.addRule('figure', {
    filter: 'figure',
    replacement: (_, node) => {
      const img = node.querySelector('img');
      if (!img) {
        return '';
      }
      const captionNode = node.querySelector('figcaption');
      const caption = captionNode ? cleanText(turndown.turndown(captionNode.innerHTML)) : '';
      const alt = img.getAttribute('alt') || captionNode?.textContent;
      // A caption is the line of text directly below its image.
      return `\n\n${registerImage(img.getAttribute('src'), alt)}${caption ? `\n${caption}` : ''}\n\n`;
    },
  });
  turndown.addRule('footnoteReference', {
    filter: hasClass('footnote-anchor'),
    replacement: (_, node) => `[^${cleanText(node.textContent)}]`,
  });
  turndown.addRule('footnote', {
    filter: hasClass('footnote'),
    replacement: (_, node) => {
      const number = cleanText(node.querySelector('.footnote-number').textContent);
      // The editor puts whatever follows the last footnote inside it, such as a list of
      // sources, so only the first block belongs to the footnote.
      const text = turndown.turndown(node.querySelector('.footnote-content').innerHTML);
      return `\n\n[^${number}]: ${text}\n\n`;
    },
  });
  turndown.addRule('link', {
    filter: (node) => node.nodeName === 'A'
      && node.getAttribute('href')
      && !node.classList.contains('footnote-anchor')
      && !node.classList.contains('image-link'),
    replacement: (content, node) => {
      const text = content.trim();
      if (!text) {
        return content;
      }
      const [lead, trail] = [/^\s*/.exec(content)[0], /\s*$/.exec(content)[0]];
      const href = rewriteLink(node.getAttribute('href'), knownSlugs)
        .replace(/\s/g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
      return `${lead}[${text}](${href})${trail}`;
    },
  });

  const markdown = turndown.turndown(fillMentions(html))
    .replace(/\u00a0/g, ' ')
    // Some references are typed inside brackets, as in "[1 ]". The marker is enough.
    .replace(/\\\[(\[\^\d+\])\s*\\\]/g, '$1')
    .replace(/[ \t]+$/gm, (spaces) => (spaces === '  ' ? spaces : ''))
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { markdown: `${markdown}\n`, images };
}

function cdnUrl(originalUrl, transform) {
  return `https://substackcdn.com/image/fetch/${transform}/${encodeURIComponent(originalUrl)}`;
}

async function fetchOk(url) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(url);
    if (response.ok) {
      return response;
    }
    if (attempt === 4 || (response.status !== 429 && response.status < 500)) {
      throw new Error(`${response.status} for ${url}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
  }
}

async function download(url, filePath) {
  const exists = await fs.stat(filePath).then(() => true, () => false);
  if (exists) {
    return;
  }
  const response = await fetchOk(url);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, Buffer.from(await response.arrayBuffer()));
}

async function fetchArchive() {
  const posts = [];
  let cursor = null;

  do {
    const url = new URL('/api/v1/archive', PUBLICATION_ORIGIN);
    url.searchParams.set('sort', 'new');
    url.searchParams.set('limit', String(ARCHIVE_PAGE_SIZE));
    if (cursor) {
      url.searchParams.set('cursor', cursor);
    }
    const page = await (await fetchOk(url)).json();
    posts.push(...page.posts);
    cursor = page.nextCursor;
  } while (cursor);

  return posts.filter((post) => post.type === 'newsletter' && post.audience === 'everyone');
}

function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  });
}

function toMetadata(post, siteSlug) {
  const title = cleanText(post.title);
  const subtitle = cleanText(post.subtitle);
  const seoDescription = cleanText(post.search_engine_description) || subtitle;

  return {
    slug: siteSlug,
    title,
    date: formatDate(post.post_date),
    preview: subtitle || seoDescription,
    seoTitle: cleanText(post.search_engine_title) || title,
    seoDescription,
    publishedAt: post.post_date,
    updatedAt: post.updated_at || post.post_date,
    substackUrl: `${PUBLICATION_ORIGIN}/p/${post.slug}`,
    cover: post.cover_image ? `/images/posts/${siteSlug}/cover.jpg` : null,
    ...(UNLISTED.has(post.slug) ? { unlisted: true } : {}),
  };
}

async function main() {
  const archive = await fetchArchive();
  const knownSlugs = new Set(archive.map((post) => post.slug));
  const articles = [];

  await fs.mkdir(path.join(ROOT, 'public', 'blog'), { recursive: true });

  for (const { slug } of archive) {
    const post = await (await fetchOk(`${PUBLICATION_ORIGIN}/api/v1/posts/${slug}`)).json();
    const siteSlug = toSiteSlug(slug);
    const metadata = toMetadata(post, siteSlug);
    const { markdown, images } = convertArticle({
      html: post.body_html,
      sourceUrl: metadata.substackUrl,
      title: metadata.title,
      siteSlug,
      knownSlugs,
    });

    await Promise.all([...images].map(([publicPath, originalUrl]) => download(
      // fl_lossy keeps animated images from growing when they become WebP.
      cdnUrl(originalUrl, 'w_1456,c_limit,f_webp,fl_lossy,q_auto:good'),
      path.join(ROOT, 'public', publicPath),
    )));
    if (metadata.cover) {
      await download(
        cdnUrl(getOriginalImageUrl(post.cover_image), 'w_1200,h_630,c_fill,f_jpg,q_auto:good,g_auto'),
        path.join(ROOT, 'public', metadata.cover),
      );
    }

    await fs.writeFile(path.join(ROOT, 'public', 'blog', `${siteSlug}.md`), markdown);
    articles.push(metadata);
    console.log(`${siteSlug}: ${markdown.split(/\s+/).length} words, ${images.size} images`);
  }

  await fs.writeFile(
    path.join(ROOT, 'src', 'data', 'articles.json'),
    `${JSON.stringify(articles, null, 2)}\n`,
  );
  console.log(`Imported ${articles.length} articles.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
