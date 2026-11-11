import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCESSIBILITY_STORAGE_KEY, DEFAULT_ACCESSIBILITY_PREFERENCES as defaults, createAccessibilityStore, parseAccessibilityPreferences } from "../src/lib/accessibility.mjs";

function fixture({ stored, blocked = false, full = false } = {}) {
  const values = new Map([["monfluxrss-theme", "dark"], ["jwt", "test-account"]]);
  if (stored !== undefined) values.set(ACCESSIBILITY_STORAGE_KEY, stored);
  return {
    values,
    browser: { get localStorage() {
      if (blocked) throw new Error("Storage blocked");
      return {
        getItem: key => values.get(key) ?? null,
        setItem(key, value) { if (full) throw new Error("Quota exceeded"); values.set(key, value); },
        removeItem: key => values.delete(key),
      };
    } },
  };
}

test("first visit uses defaults without writing theme, account or accessibility storage", () => {
  const { browser, values } = fixture();
  assert.deepEqual(createAccessibilityStore(browser).getSnapshot(), { preferences: defaults, storageAvailable: true });
  assert.equal(values.has(ACCESSIBILITY_STORAGE_KEY), false);
  assert.equal(values.size, 2);
});

test("malformed, unversioned or unsupported stored values safely fall back to defaults", () => {
  for (const value of [null, "broken", "null", "[]", "42", '{"version":2,"preferences":{"textSize":120}}', '{"textSize":120}']) {
    assert.deepEqual(parseAccessibilityPreferences(value), defaults);
  }
  assert.deepEqual(parseAccessibilityPreferences(JSON.stringify({ version: 1, preferences: {
    textSize: 999, textSpacing: "true", highContrast: true, underlineLinks: 1,
    reducedMotion: "none", readingComfort: false, colorVision: "unverified", arbitrary: true,
  } })), { ...defaults, highContrast: true });
});

test("validated choices persist across visits and remain independent of the account", () => {
  const { browser, values } = fixture();
  const store = createAccessibilityStore(browser);
  for (const [key, value] of Object.entries({ textSize: 120, textSpacing: true, highContrast: true, underlineLinks: true, reducedMotion: "reduce", readingComfort: true })) {
    store.setPreference(key, value);
  }
  const expected = { ...defaults, textSize: 120, textSpacing: true, highContrast: true, underlineLinks: true, reducedMotion: "reduce", readingComfort: true };
  assert.deepEqual(createAccessibilityStore(browser).getSnapshot().preferences, expected);
  values.delete("jwt");
  assert.deepEqual(createAccessibilityStore(browser).getSnapshot().preferences, expected);
  assert.equal(values.get("monfluxrss-theme"), "dark");
});

test("reset restores every default and removes only the accessibility key", () => {
  const { browser, values } = fixture();
  const store = createAccessibilityStore(browser);
  store.setPreference("textSize", 110);
  store.setPreference("readingComfort", true);
  store.resetPreferences();
  assert.deepEqual(store.getSnapshot().preferences, defaults);
  assert.equal(values.has(ACCESSIBILITY_STORAGE_KEY), false);
  assert.equal(values.get("monfluxrss-theme"), "dark");
  assert.equal(values.get("jwt"), "test-account");
});

test("blocked or full storage keeps choices usable in memory and reports persistence failure", () => {
  for (const options of [{ blocked: true }, { full: true }]) {
    const { browser } = fixture(options);
    const store = createAccessibilityStore(browser);
    store.setPreference("underlineLinks", true);
    assert.equal(store.getSnapshot().preferences.underlineLinks, true);
    assert.equal(store.getSnapshot().storageAvailable, false);
    store.resetPreferences();
    assert.deepEqual(store.getSnapshot().preferences, defaults);
  }
});

test("invalid updates cannot inject unknown settings or alter valid preferences", () => {
  const { browser } = fixture();
  const store = createAccessibilityStore(browser);
  for (const [key, value] of [["textSize", "120"], ["textSpacing", 1], ["__proto__", true], ["unknown", true], ["colorVision", "protanopia"]]) {
    assert.throws(() => store.setPreference(key, value), TypeError);
  }
  assert.deepEqual(store.getSnapshot().preferences, defaults);
});

test("subscribers observe updates and resets, then can unsubscribe", () => {
  const store = createAccessibilityStore(fixture().browser);
  let calls = 0;
  const unsubscribe = store.subscribe(() => calls++);
  store.setPreference("textSpacing", true);
  store.resetPreferences();
  unsubscribe();
  store.setPreference("highContrast", true);
  assert.equal(calls, 2);
});
