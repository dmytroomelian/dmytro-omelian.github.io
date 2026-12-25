import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { convertArticle, getOriginalImageUrl } from './import-learned-anyway.mjs';
import { getPostPage, renderPage, renderSitemap } from './prerender.mjs';
import { renderArticleHtml } from '../src/utils/articleMarkdown.mjs';

const require = createRequire(import.meta.url);
const { getBlogPosts } = require('../server/site-content');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function convert(html) {
  return convertArticle({
    html,
    sourceUrl: 'https://www.learnedanyway.com/p/example',
    title: 'Example',
    siteSlug: 'example',
    knownSlugs: new Set(['first-one', 'dopamine']),
  });
}

test('keeps the text and drops Substack subscribe and share widgets', () => {
  const { markdown } = convert(
    '<p>Hello <em>there</em>.</p>'
    + '<p class="button-wrapper"><a class="button primary" href="https://x.test/subscribe"><span>Subscribe now</span></a></p>'
    + '<div class="subscription-widget-wrap-editor"><p>Thanks for reading!</p></div>'
    + '<div class="paywall-jump"></div><div><hr></div><p>Bye.</p>',
  );
  assert.equal(markdown, 'Hello *there*.\n\n---\n\nBye.\n');
});

test('points links between articles at this site, including renamed ones', () => {
  const { markdown } = convert(
    '<p><a href="https://domelian.substack.com/p/dopamine">a</a> '
    + '<a href="https://open.substack.com/pub/domelian/p/first-one?r=1&amp;utm_medium=web">b</a> '
    + '<a href="https://www.learnedanyway.com/p/unknown">c</a></p>',
  );
  assert.equal(
    markdown,
    '[a](/blog/dopamine) [b](/blog/trying-to-experiment-with-different-concepts-of-writing) [c](https://www.learnedanyway.com/p/unknown)\n',
  );
});

test('converts images, captions, mentions and footnotes', () => {
  const original = 'https://substack-post-media.s3.amazonaws.com/public/images/abc123-1_10x10.png';
  const { markdown, images } = convert(
    `<div class="captioned-image-container"><figure><a class="image-link" href="#"><img src="https://substackcdn.com/image/fetch/w_1456/${encodeURIComponent(original)}" alt="A &quot;leaf&quot;"></a><figcaption class="image-caption">By <a href="https://x.test/a_(b)">Ann</a></figcaption></figure></div>`
    + '<p>Hi <span class="mention-wrap" data-attrs="{&quot;name&quot;:&quot;Luca&quot;}"></span> there [<a class="footnote-anchor" href="#footnote-1">1</a> ]</p>'
    + '<div class="footnote"><a class="footnote-number" href="#">1</a><div class="footnote-content"><p>A note.</p><h2>Sources</h2></div></div>',
  );
  assert.equal(
    markdown,
    '![A "leaf"](/images/posts/example/abc123.webp)\nBy [Ann](https://x.test/a_%28b%29)\n\nHi Luca there [^1]\n\n[^1]: A note.\n\n## Sources\n',
  );
  assert.deepEqual([...images], [['/images/posts/example/abc123.webp', original]]);
  assert.equal(getOriginalImageUrl(original), original);
});

test('renders figures and linked footnotes', () => {
  const html = renderArticleHtml('Text[^1]\n\n![A \\[leaf\\]](/a.webp)\n*By Ann*\n\n[^1]: A *note*.\n');
  assert.match(html, /<a id="footnote-ref-1" href="#footnote-1">1<\/a>/);
  assert.match(html, /alt="A \[leaf\]" loading="lazy" \/><figcaption class="post-figcaption"><em>By Ann<\/em><\/figcaption>/);
  assert.match(html, /id="footnote-1"><a [^>]*>1<\/a> A <em>note<\/em>\./);
});

test('every imported article has its text, images and SEO metadata', async () => {
  const articles = (await getBlogPosts()).filter((post) => post.markdown);
  assert.ok(articles.length >= 16);

  for (const article of articles) {
    assert.ok(article.markdown.trim(), `${article.slug} has text`);
    assert.ok(article.seoTitle && article.seoDescription, `${article.slug} has SEO metadata`);
    const images = [...article.markdown.matchAll(/\]\((\/images\/[^)]+)\)/g)].map((match) => match[1]);
    for (const image of [article.cover, ...images]) {
      assert.ok(fs.existsSync(path.join(ROOT, 'public', image)), `${image} exists`);
    }
  }
});

test('writes page-specific head tags and escapes them', () => {
  const template = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const post = {
    slug: 'a-post',
    title: 'Fish & "chips" $&',
    author: 'Dima Omelian',
    date: 'May 2, 2026',
    preview: '</script><b>',
    cover: '/images/posts/a-post/cover.jpg',
  };
  const html = renderPage(template, getPostPage(post, 'Hello.'));

  assert.match(html, /<title>Fish &amp; &quot;chips&quot; \$&amp;<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/domelian\.com\/blog\/a-post"\/>/);
  assert.equal(html.match(/rel="canonical"/g).length, 1);
  assert.match(html, /"datePublished":"2026-05-02T00:00:00\.000Z"/);
  assert.ok(!html.includes('</script><b>'));
  assert.match(html, /<div data-prerendered-article="a-post"><p>Hello\.<\/p>/);
  assert.match(renderSitemap([post]), /<loc>https:\/\/domelian\.com\/blog\/a-post<\/loc><lastmod>2026-05-02T/);
});
