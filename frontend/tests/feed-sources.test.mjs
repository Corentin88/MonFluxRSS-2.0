import assert from "node:assert/strict";
import { test } from "node:test";
import { loadFeedSources } from "../src/lib/feed-sources.mjs";

test("loads all 31 category sources once per page and preserves the category", async () => {
  const calls = [];
  const sources = Array.from({ length: 31 }, (_, id) => ({ id: id + 1 }));
  const result = await loadFeedSources("https://api.test", {
    type: "veille techno",
    fetcher: async url => {
      calls.push(url);
      return { ok: true, json: async () => url.searchParams.get("page") === "1"
        ? { member: sources.slice(0, 30), view: { next: "/api/feed_sources?page=2" } }
        : { member: sources.slice(30) } };
    },
  });
  assert.deepEqual(result, sources);
  assert.deepEqual(calls.map(url => url.searchParams.get("page")), ["1", "2"]);
  assert.ok(calls.every(url => url.origin === "https://api.test" && url.pathname === "/api/feed_sources"));
  assert.ok(calls.every(url => url.searchParams.get("type") === "veille techno"));
});

test("loads every source from the browser origin when the API base is empty", async () => {
  const origin = "https://rss.test";
  const sources = Array.from({ length: 38 }, (_, id) => ({ id: id + 1 }));
  const requests = [];
  const pages = {
    1: { member: sources.slice(0, 15), view: { next: "/api/feed_sources?page=2" } },
    2: { "hydra:member": sources.slice(15, 30), "hydra:view": { "hydra:next": "?page=3" } },
    3: { member: sources.slice(30) },
  };

  const result = await loadFeedSources("", {
    origin,
    type: "veille techno",
    fetcher: async url => {
      requests.push(url);
      return { ok: true, json: async () => pages[url.searchParams.get("page")] };
    },
  });

  assert.deepEqual(result, sources);
  assert.deepEqual(requests.map(url => url.href), [1, 2, 3].map(page =>
    `${origin}/api/feed_sources?page=${page}&type=veille+techno`));
});

test("shares unfiltered loading with Hydra pagination and optional authentication", async () => {
  const result = await loadFeedSources("https://api.test", { token: "test-token", fetcher: async (url, options) => {
    assert.equal(url.searchParams.has("type"), false);
    assert.equal(options.headers.Authorization, "Bearer test-token");
    return { ok: true, json: async () => url.searchParams.get("page") === "1"
      ? { "hydra:member": [{ id: 1 }], "hydra:view": { "hydra:next": "?page=3" } }
      : [{ id: 3 }] };
  } });
  assert.deepEqual(result, [{ id: 1 }, { id: 3 }]);
});

test("rejects malformed pagination and later-page failures without partial results", async () => {
  for (const next of ["?page=1", "?page=0", "?page=NaN", "?page=1.5"]) {
    await assert.rejects(loadFeedSources("https://api.test", { fetcher: async () => ({ ok: true, json: async () => ({ member: [], view: { next } }) }) }), /Pagination/);
  }
  await assert.rejects(loadFeedSources("https://api.test", { fetcher: async url => url.searchParams.get("page") === "1"
    ? { ok: true, json: async () => ({ member: [{ id: 1 }], view: { next: "?page=2" } }) }
    : { ok: false, status: 500 } }), /Impossible de charger/);
});

test("forwards cancellation and does not attach authentication to public reads", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(loadFeedSources("https://api.test", { signal: controller.signal, fetcher: async (url, options) => {
    calls++;
    assert.equal(options.signal, controller.signal);
    assert.equal(options.headers.Authorization, undefined);
    options.signal.throwIfAborted();
    controller.abort();
    return { ok: true, json: async () => ({ member: [], view: { next: "?page=2" } }) };
  } }), { name: "AbortError" });
  assert.equal(calls, 2);
});
