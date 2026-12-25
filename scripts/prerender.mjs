/**
 * Runs after `react-scripts build`. Gives the writing index and every post a static
 * page with its own title, description, canonical URL, social preview and structured
 * data, plus the article text, and writes sitemap.xml. React takes over once loaded.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderArticleHtml } from '../src/utils/articleMarkdown.mjs';

const require = createRequire(import.meta.url);
const { SITE_ORIGIN, getBlogPosts } = require('../server/site-content');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUTHOR = { '@type': 'Person', name: 'Dima Omelian', url: `${SITE_ORIGIN}/` };

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function replaceTag(html, pattern, replacement) {
  if (!pattern.test(html)) {
    throw new Error(`[prerender] ${pattern} was not found in build/index.html.`);
  }
  return html.replace(pattern, () => replacement);
}

/** Replaces the head tags of the built page and puts `body` inside #root. */
export function renderPage(template, page) {
  const { url, title, description, type = 'website', image, publishedAt, updatedAt, markdownUrl, structuredData, body = '' } = page;
  const meta = (attribute, name, content) => `<meta ${attribute}="${name}" content="${escapeHtml(content)}"/>`;
  const replaceMeta = (html, attribute, name, content) => replaceTag(
    html,
    new RegExp(`<meta\\s+${attribute}="${name}"[^>]*>`),
    meta(attribute, name, content),
  );

  let html = template;
  html = replaceTag(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`);
  html = replaceTag(html, /<link\s+rel="canonical"[^>]*>/, `<link rel="canonical" href="${escapeHtml(url)}"/>`);
  html = replaceMeta(html, 'name', 'description', description);
  html = replaceMeta(html, 'property', 'og:type', type);
  html = replaceMeta(html, 'property', 'og:title', title);
  html = replaceMeta(html, 'property', 'og:description', description);
  html = replaceMeta(html, 'property', 'og:url', url);
  html = replaceMeta(html, 'name', 'twitter:card', image ? 'summary_large_image' : 'summary');
  html = replaceMeta(html, 'name', 'twitter:title', title);
  html = replaceMeta(html, 'name', 'twitter:description', description);

  const extraTags = [
    image && meta('property', 'og:image', image),
    image && meta('property', 'og:image:width', '1200'),
    image && meta('property', 'og:image:height', '630'),
    image && meta('name', 'twitter:image', image),
    publishedAt && meta('property', 'article:published_time', publishedAt),
    updatedAt && meta('property', 'article:modified_time', updatedAt),
    markdownUrl && `<link rel="alternate" type="text/markdown" href="${escapeHtml(markdownUrl)}"/>`,
    structuredData && `<script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('');

  html = replaceTag(html, /<\/head>/, `${extraTags}</head>`);
  return replaceTag(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`);
}

function wrapBody(content) {
  return `<div class="app-container"><main class="content"><div class="posts-container">${content}</div></main></div>`;
}

function getPublishedAt(post) {
  return post.publishedAt || new Date(`${post.date} UTC`).toISOString();
}

export function getPostPage(post, markdown) {
  const url = `${SITE_ORIGIN}/blog/${post.slug}`;
  const image = post.cover ? `${SITE_ORIGIN}${post.cover}` : null;
  const publishedAt = getPublishedAt(post);
  const updatedAt = post.updatedAt || publishedAt;
  const title = post.seoTitle || post.title;
  const description = post.seoDescription || post.preview;

  return {
    url,
    title,
    description,
    type: 'article',
    image,
    publishedAt,
    updatedAt,
    markdownUrl: markdown ? `${url}.md` : null,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description,
      ...(image ? { image } : {}),
      datePublished: publishedAt,
      dateModified: updatedAt,
      author: AUTHOR,
      mainEntityOfPage: url,
      url,
    },
    body: markdown
      ? wrapBody([
        '<div class="selected-item">',
        `<h1>${escapeHtml(post.title)}</h1>`,
        `<p class="post-author">${escapeHtml(post.author)}</p>`,
        `<div class="post-meta post-meta-selected"><span class="post-meta-date">${escapeHtml(post.date)}</span></div>`,
        `<div class="post-body"><div data-prerendered-article="${escapeHtml(post.slug)}">${renderArticleHtml(markdown)}</div></div>`,
        '</div>',
      ].join(''))
      : '',
  };
}

export function getIndexPage(posts) {
  const items = posts.map((post) => (
    `<a class="post-item" href="/blog/${escapeHtml(post.slug)}"><div class="post-item-content"><h3>${escapeHtml(post.title)}</h3><p class="post-preview">${escapeHtml(post.preview)}</p></div></a>`
  ));

  return {
    url: `${SITE_ORIGIN}/blog`,
    title: 'Writing | Dima Omelian',
    description: 'Essays by Dima Omelian on building products, writing online, reading, and figuring things out. Also published in the Learned Anyway newsletter.',
    body: wrapBody(`<div class="writing-header"><h1>Writing</h1></div><div class="items-list">${items.join('')}</div>`),
  };
}

export function renderSitemap(posts) {
  const entries = [
    `<url><loc>${SITE_ORIGIN}/</loc></url>`,
    `<url><loc>${SITE_ORIGIN}/blog</loc></url>`,
    ...posts.map((post) => (
      `<url><loc>${SITE_ORIGIN}/blog/${post.slug}</loc><lastmod>${post.updatedAt || getPublishedAt(post)}</lastmod></url>`
    )),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

export async function prerender({ buildDir = path.join(ROOT, 'build') } = {}) {
  const template = await fs.readFile(path.join(buildDir, 'index.html'), 'utf8');
  const posts = await getBlogPosts();
  // Posts with an external URL redirect away, so they need no page of their own.
  const sitePosts = posts.filter((post) => !post.externalUrl);
  const listedPosts = sitePosts.filter((post) => !post.unlisted);

  const writePage = async (route, page) => {
    const directory = path.join(buildDir, route);
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, 'index.html'), renderPage(template, page));
  };

  await writePage('blog', getIndexPage(listedPosts));
  await Promise.all(sitePosts.map((post) => (
    writePage(path.join('blog', post.slug), getPostPage(post, post.markdown))
  )));
  await fs.writeFile(path.join(buildDir, 'sitemap.xml'), renderSitemap(listedPosts));

  return sitePosts.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`[prerender] Wrote ${await prerender()} posts, the writing index and sitemap.xml.`);
}
