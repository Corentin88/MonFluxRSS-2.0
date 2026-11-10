import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { rssPreview } from "../src/lib/rss-preview.mjs";

test("uses the first safe RSS illustration and keeps block text readable", () => {
  const preview = rssPreview('<p>Premier <strong>paragraphe</strong>.</p><ul><li>Une idée</li><li>Une autre</li></ul><img src="javascript:alert(1)"><img src="/photo.jpg?q=1&amp;b=2" alt="Illustration"><img src="https://example.test/other.jpg">', "https://example.test/article");
  assert.deepEqual(preview.image, { src: "https://example.test/photo.jpg?q=1&b=2", alt: "Illustration" });
  assert.equal(preview.excerpt, "Premier paragraphe. Une idée Une autre");
});

test("limits the available RSS excerpt without including extra publisher content", () => {
  const preview = rssPreview('<p>' + 'Un aperçu disponible. '.repeat(500) + '</p><p>FIN_DU_CONTENU</p>');
  assert.ok(preview.excerpt.length <= 401);
  assert.ok(preview.excerpt.endsWith("…"));
  assert.ok(!preview.excerpt.includes("FIN_DU_CONTENU"));
  assert.equal(preview.image, null);
});

test("does not invent illustrations for empty, text-only or unsafe RSS", () => {
  assert.deepEqual(rssPreview(null), { image: null, excerpt: "" });
  assert.deepEqual(rssPreview('<p>Sans image.</p><iframe src="https://evil.test"></iframe><img src="data:image/svg+xml,x">'), { image: null, excerpt: "Sans image." });
});

test("preview remains inert HTML, including encoded tags and Unicode at the cutoff", () => {
  const preview = rssPreview('<script>alert(1)</script><svg onload=alert(1)></svg><p>&lt;img src=x onerror=alert(1)&gt; &amp; ' + 'é😀 &lt;script&gt; '.repeat(100) + '</p>');
  const markup = renderToStaticMarkup(createElement('p', { dangerouslySetInnerHTML: { __html: preview.excerpt } }));
  assert.doesNotMatch(markup, /<img|<svg|<script/);
  assert.ok(markup.includes("&lt;img"));
  assert.doesNotMatch(preview.excerpt, /&[^;\s]*…$/);
  assert.ok(!preview.excerpt.includes('\uFFFD'));
});
