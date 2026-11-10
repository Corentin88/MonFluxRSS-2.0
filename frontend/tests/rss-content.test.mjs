import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { safeHttpUrl, sanitizeRssDescription, youtubeEmbedUrl } from "../src/lib/rss-content.mjs";

test("preserves useful RSS formatting, images and relative links", () => {
  const html = '<p>Bonjour <strong>monde</strong> <em>italique</em><br>suite</p><ul><li>Un</li></ul><ol><li>Deux</li></ol><blockquote>Citation</blockquote><pre><code>&lt;div&gt;</code></pre><a href="../suite?q=1&amp;b=2" title="Lire">Suite</a><img src="/image.jpg" alt="Photo" title="Image">';
  const clean = sanitizeRssDescription(html, "https://example.test/articles/1");
  for (const fragment of ["<strong>monde</strong>", "<em>italique</em>", "<ul><li>Un</li></ul>", "<ol><li>Deux</li></ol>", "<blockquote>Citation</blockquote>", "<pre><code>&lt;div&gt;</code></pre>", 'href="https://example.test/suite?q=1&amp;b=2"', 'src="https://example.test/image.jpg"', 'alt="Photo"', 'rel="noopener noreferrer nofollow"']) {
    assert.ok(clean.includes(fragment), fragment);
  }
});

test("removes active HTML, events, CSS and unapproved attributes", () => {
  const clean = sanitizeRssDescription('<p id="app" class="overlay" style="position:fixed" onclick="alert(1)">Texte</p><script>alert(1)</script><iframe src="https://evil.test">iframe</iframe><object data="https://evil.test">object</object><embed src="https://evil.test"><form><input autofocus onfocus="alert(1)"></form><svg onload="alert(1)"><a href="javascript:alert(1)">svg</a></svg><math><mtext>math</mtext></math><img src="https://example.test/a.png" onerror="alert(1)" srcset="https://evil.test/a 2x">');
  assert.ok(clean.includes("<p>Texte</p>"));
  assert.ok(clean.includes('src="https://example.test/a.png"'));
  assert.doesNotMatch(clean, /script|iframe|object|embed|form|input|svg|math|onerror|onclick|onload|srcset|style=|class=|id=|alert\(/i);
});

for (const value of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\nscript:alert(1)", "data:text/html,<script>alert(1)</script>", "data:image/svg+xml,<svg onload=alert(1)>", "vbscript:msgbox(1)", "file:///etc/passwd", "blob:https://example.test/id", "https://user:password@example.test/"]) {
  test(`rejects dangerous navigation and image URL: ${JSON.stringify(value)}`, () => {
    assert.equal(safeHttpUrl(value), null);
    const encoded = value.replaceAll('"', "&quot;");
    const clean = sanitizeRssDescription(`<a href="${encoded}">Lire</a><img src="${encoded}">`);
    assert.equal(clean, "<a>Lire</a>");
  });
}

test("decodes HTML entities before checking URL schemes", () => {
  for (const value of ["jav&#x61;script:alert(1)", "java&#9;script:alert(1)", "&#106;avascript:alert(1)"]) {
    assert.equal(sanitizeRssDescription(`<a href="${value}">Lire</a><img src="${value}">`), "<a>Lire</a>");
  }
});

test("handles malformed HTML and mutation XSS payloads", () => {
  for (const html of [
    '<textarea></textarea/><img src=x onerror=alert(1)>',
    '<svg><style><img src=x onerror=alert(1)></style></svg>',
    '<math><mtext><table><mglyph><style><!--</style><img title="--><img src=x onerror=alert(1)>">',
    '<a href="javascript:alert(1)"><b>Lire',
    '<img/src="data:image/svg+xml,x"onerror="alert(1)">',
  ]) {
    const clean = sanitizeRssDescription(html);
    assert.doesNotMatch(clean, /<\/?(?:script|svg|math|style|textarea)|\son\w+\s*=|(?:href|src)="(?:javascript|data):/i);
    assert.equal(sanitizeRssDescription(clean), clean);
  }
});

test("normalizes safe URLs and refuses unresolved relative destinations", () => {
  assert.equal(safeHttpUrl("https://example.test/a?q=1"), "https://example.test/a?q=1");
  assert.equal(safeHttpUrl("/article"), null);
  assert.equal(safeHttpUrl("/article", "javascript:alert(1)"), null);
  assert.equal(sanitizeRssDescription('<img src="//evil.test/a"><a href="/admin">Lien</a>'), "<a>Lien</a>");
  assert.equal(sanitizeRssDescription(null), "");
});

test("only generates trusted YouTube iframe destinations", () => {
  for (const value of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", "https://m.youtube.com/shorts/dQw4w9WgXcQ"]) {
    assert.equal(youtubeEmbedUrl(value), "https://www.youtube.com/embed/dQw4w9WgXcQ");
  }
  for (const value of ["https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ", "https://notyoutube.com/watch?v=dQw4w9WgXcQ", "https://evil.test/shorts/dQw4w9WgXcQ", "javascript:alert(1)", "https://youtube.com/watch?v=../evil", "https://youtube.com/watch?v=dQw4w9WgXcQ%22onload=alert(1)"]) {
    assert.equal(youtubeEmbedUrl(value), null);
  }
});

test("React escapes RSS titles and source names while rendering sanitized descriptions", () => {
  const markup = renderToStaticMarkup(createElement("article", null,
    createElement("h2", null, '<img src=x onerror="alert(1)">'),
    createElement("span", null, "<script>alert(1)</script>"),
    createElement("div", { dangerouslySetInnerHTML: { __html: sanitizeRssDescription('<p><b>Article</b><img src=x onerror=alert(1)></p>') } }),
  ));
  assert.ok(markup.includes("&lt;img"));
  assert.ok(markup.includes("&lt;script&gt;"));
  assert.ok(markup.includes("<p><b>Article</b></p>"));
  assert.doesNotMatch(markup, /<script|<img/);
});
