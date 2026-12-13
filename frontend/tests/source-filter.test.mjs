import assert from "node:assert/strict";
import { test } from "node:test";
import { articlesPageUrl, loadCategoryArticles, matchesSource, sourceIdentity } from "../src/lib/source-filter.mjs";

test("identifies exact sources independently of duplicate display names", () => {
  assert.equal(sourceIdentity({ "@id": "https://api.test/api/feed_sources/12" }), "/api/feed_sources/12");
  assert.equal(sourceIdentity({ id: 12 }), "/api/feed_sources/12");
  assert.equal(matchesSource({ feedSource: { "@id": "/api/feed_sources/12", name: "RSS" } }, { id: 12 }), true);
  assert.equal(matchesSource({ feedSource: { id: 13, name: "RSS" } }, { id: 12, name: "RSS" }), false);
  assert.equal(matchesSource({ feedSource: { name: "RSS" } }, { name: "RSS" }), false);
});

test("the article feed uses the browser origin unless a local API origin is configured", () => {
  const options = { page: 2, type: "veille techno", search: "orbite & lune", origin: "https://rss.test" };
  for (const [baseUrl, expectedOrigin] of [["", options.origin], ["http://localhost:18800", "http://localhost:18800"]]) {
    const url = articlesPageUrl(baseUrl, options);
    assert.equal(url.origin, expectedOrigin);
    assert.equal(url.pathname, "/api/articles");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      page: "2", "feedSource.type": "veille techno", q: "orbite & lune",
    });
  }
});

test("same-origin source filtering follows relative pagination and preserves category/search", async () => {
  const requests = [];
  const all = await loadCategoryArticles("", {
    type: "science et spatial", search: "orbite", origin: "https://rss.test",
    fetcher: async url => {
      requests.push(url);
      const page = url.searchParams.get("page");
      return { ok: true, json: async () => page === "1"
        ? { member: [{ id: 1, feedSource: { id: 4 } }], view: { next: "?page=2" } }
        : { member: [{ id: 2, feedSource: { id: 5 } }, { id: 3, feedSource: { id: 5 } }] } };
    },
  });
  assert.deepEqual(all.filter(article => matchesSource(article, { id: 5 })).map(article => article.id), [2, 3]);
  assert.equal(requests.length, 2);
  for (const url of requests) {
    assert.equal(url.origin, "https://rss.test");
    assert.equal(url.pathname, "/api/articles");
    assert.equal(url.searchParams.get("feedSource.type"), "science et spatial");
    assert.equal(url.searchParams.get("q"), "orbite");
    assert.equal(url.searchParams.has("feedSource"), false);
  }
});

test("malformed pagination and HTTP failures produce explicit errors", async () => {
  await assert.rejects(loadCategoryArticles("https://api.test", {
    fetcher: async () => ({ ok: true, json: async () => ({ member: [], view: { next: "?page=1" } }) }),
  }), /Pagination/);
  await assert.rejects(loadCategoryArticles("https://api.test", { fetcher: async () => ({ ok: false }) }), /Impossible/);
});

test("forwards cancellation to every source-filter request", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(loadCategoryArticles("https://api.test", {
    signal: controller.signal,
    fetcher: async (url, options) => { assert.equal(options.signal, controller.signal); options.signal.throwIfAborted(); },
  }), { name: "AbortError" });
});
