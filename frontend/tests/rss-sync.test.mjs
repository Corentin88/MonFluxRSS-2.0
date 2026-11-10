import assert from "node:assert/strict";
import { test } from "node:test";
import { formatRssSync } from "../src/lib/rss-sync.mjs";

test("formats the last sync in Paris, including summer time and date rollover", () => {
  assert.equal(formatRssSync("2026-11-10T10:30:00Z"), "Dernière synchronisation : 10/11/2026 à 11:30");
  assert.equal(formatRssSync("2026-07-10T23:05:00Z"), "Dernière synchronisation : 11/07/2026 à 01:05");
});

test("distinguishes missing sync from an invalid timestamp", () => {
  assert.equal(formatRssSync(null), "Aucune synchronisation enregistrée");
  assert.equal(formatRssSync("invalid"), "Dernière synchronisation indisponible");
});
