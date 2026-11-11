import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCESSIBILITY_STORAGE_KEY, DEFAULT_ACCESSIBILITY_PREFERENCES as defaults, applyContrastPreference, applyMotionPreference, applyReadingPreferences, applyVisualCuesPreference, createAccessibilityStore, parseAccessibilityPreferences } from "../src/lib/accessibility.mjs";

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
    textSize: 999, textSpacing: "true", highContrast: true,
    reducedMotion: "none", readingComfort: false, colorVision: "unverified", arbitrary: true,
  } })), { ...defaults, highContrast: true });
});

test("validated choices persist across visits and remain independent of the account", () => {
  const { browser, values } = fixture();
  const store = createAccessibilityStore(browser);
  for (const [key, value] of Object.entries({ textSize: 120, textSpacing: true, highContrast: true, reducedMotion: "reduce", readingComfort: true })) {
    store.setPreference(key, value);
  }
  const expected = { ...defaults, textSize: 120, textSpacing: true, highContrast: true, reducedMotion: "reduce", readingComfort: true };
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
    store.setPreference("highContrast", true);
    assert.equal(store.getSnapshot().preferences.highContrast, true);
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

function rootFixture() {
  const styles = new Map([["overflow", "hidden"]]);
  return {
    styles,
    dataset: { theme: "dark" },
    style: { setProperty: (key, value) => styles.set(key, value), removeProperty: key => styles.delete(key) },
  };
}

test("reading size, spacing and comfort combine without altering theme, rem sizing or scroll locking", () => {
  const root = rootFixture();
  for (const size of [90, 100, 110, 120]) {
    for (const textSpacing of [false, true]) {
      for (const readingComfort of [false, true]) {
        applyReadingPreferences(root, { ...defaults, textSize: size, textSpacing, readingComfort });
        assert.equal(root.styles.get("--reading-text-scale"), size === 100 ? undefined : String(size / 100));
        assert.equal(root.dataset.textSpacing, textSpacing ? "true" : undefined);
        assert.equal(root.dataset.readingComfort, readingComfort ? "true" : undefined);
        assert.equal(root.dataset.readingLayout, size !== 100 || textSpacing || readingComfort ? "true" : undefined);
        assert.equal(root.dataset.theme, "dark");
        assert.equal(root.styles.get("overflow"), "hidden");
        assert.equal(root.styles.has("font-size"), false);
        assert.equal(root.styles.has("zoom"), false);
      }
    }
  }
});

test("stored reading choices are reapplied after reload and reset removes every reading override", () => {
  const { browser } = fixture();
  const store = createAccessibilityStore(browser);
  const root = rootFixture();
  const unsubscribe = store.subscribe(() => applyReadingPreferences(root, store.getSnapshot().preferences));
  store.setPreference("textSize", 120);
  store.setPreference("textSpacing", true);
  store.setPreference("readingComfort", true);
  const reloadedRoot = rootFixture();
  applyReadingPreferences(reloadedRoot, createAccessibilityStore(browser).getSnapshot().preferences);
  assert.deepEqual(reloadedRoot.dataset, root.dataset);
  assert.deepEqual(reloadedRoot.styles, root.styles);
  store.resetPreferences();
  assert.deepEqual(root.dataset, { theme: "dark" });
  assert.deepEqual([...root.styles], [["overflow", "hidden"]]);
  unsubscribe();
});

test("invalid sizes and non-reading preferences cannot apply reading overrides", () => {
  const root = rootFixture();
  applyReadingPreferences(root, { ...defaults, textSize: "120;zoom:2", textSpacing: "true", highContrast: true, reducedMotion: "reduce", readingComfort: "true" });
  assert.deepEqual(root.dataset, { theme: "dark" });
  assert.deepEqual([...root.styles], [["overflow", "hidden"]]);
});

test("reading comfort works without storage and deactivates without changing size or spacing", () => {
  const store = createAccessibilityStore(fixture({ blocked: true }).browser);
  const root = rootFixture();
  const unsubscribe = store.subscribe(() => applyReadingPreferences(root, store.getSnapshot().preferences));
  store.setPreference("textSize", 120);
  store.setPreference("textSpacing", true);
  store.setPreference("readingComfort", true);
  assert.equal(root.dataset.readingComfort, "true");
  assert.equal(store.getSnapshot().storageAvailable, false);
  store.setPreference("readingComfort", false);
  assert.equal(root.dataset.readingComfort, undefined);
  assert.equal(root.dataset.textSpacing, "true");
  assert.equal(root.dataset.readingLayout, "true");
  assert.equal(root.styles.get("--reading-text-scale"), "1.2");
  store.resetPreferences();
  assert.deepEqual(root.dataset, { theme: "dark" });
  unsubscribe();
});

test("legacy link-underlining data is discarded without losing other saved choices", () => {
  const { browser, values } = fixture({ stored: JSON.stringify({ version: 1, preferences: {
    textSize: 120, textSpacing: true, highContrast: true, underlineLinks: true,
  } }) });
  const store = createAccessibilityStore(browser);
  assert.deepEqual(store.getSnapshot().preferences, { ...defaults, textSize: 120, textSpacing: true, highContrast: true });
  assert.throws(() => store.setPreference("underlineLinks", true), TypeError);
  store.setPreference("textSize", 110);
  assert.equal(Object.hasOwn(JSON.parse(values.get(ACCESSIBILITY_STORAGE_KEY)).preferences, "underlineLinks"), false);
});

test("contrast applies immediately, persists, and resets independently from theme and reading settings", () => {
  const { browser } = fixture();
  const store = createAccessibilityStore(browser);
  const root = rootFixture();
  const unsubscribe = store.subscribe(() => applyContrastPreference(root, store.getSnapshot().preferences));
  store.setPreference("highContrast", true);
  assert.equal(root.dataset.highContrast, "true");
  const reloaded = rootFixture();
  applyContrastPreference(reloaded, createAccessibilityStore(browser).getSnapshot().preferences);
  assert.deepEqual(reloaded.dataset, root.dataset);
  assert.deepEqual([...root.styles], [["overflow", "hidden"]]);
  store.resetPreferences();
  assert.deepEqual(root.dataset, { theme: "dark" });
  for (const value of [false, "true", null, undefined]) {
    applyContrastPreference(root, { highContrast: value });
    assert.deepEqual(root.dataset, { theme: "dark" });
  }
  unsubscribe();
});

test("user motion reduction applies immediately, persists and resets without overriding system CSS", () => {
  const { browser } = fixture();
  const store = createAccessibilityStore(browser);
  const root = rootFixture();
  const unsubscribe = store.subscribe(() => applyMotionPreference(root, store.getSnapshot().preferences));
  store.setPreference("reducedMotion", "reduce");
  assert.equal(root.dataset.reducedMotion, "true");
  const reloaded = rootFixture();
  applyMotionPreference(reloaded, createAccessibilityStore(browser).getSnapshot().preferences);
  assert.deepEqual(reloaded.dataset, root.dataset);
  store.setPreference("reducedMotion", "system");
  assert.equal(root.dataset.reducedMotion, undefined);
  store.setPreference("reducedMotion", "reduce");
  store.resetPreferences();
  assert.deepEqual(root.dataset, { theme: "dark" });
  assert.deepEqual([...root.styles], [["overflow", "hidden"]]);
  unsubscribe();
});

test("motion reduction remains usable when storage is blocked, with other preferences preserved", () => {
  const store = createAccessibilityStore(fixture({ blocked: true }).browser);
  const root = rootFixture();
  root.dataset.highContrast = "true";
  root.dataset.textSpacing = "true";
  store.setPreference("reducedMotion", "reduce");
  applyMotionPreference(root, store.getSnapshot().preferences);
  assert.equal(root.dataset.reducedMotion, "true");
  for (const value of ["system", "normal", "false", false, null, undefined]) {
    applyMotionPreference(root, { reducedMotion: value });
    assert.equal(root.dataset.reducedMotion, undefined);
  }
  assert.deepEqual(root.dataset, { theme: "dark", highContrast: "true", textSpacing: "true" });
  assert.deepEqual([...root.styles], [["overflow", "hidden"]]);
  assert.equal(store.getSnapshot().storageAvailable, false);
  assert.throws(() => store.setPreference("reducedMotion", "normal"), TypeError);
});

test("enhanced visual cues default to off for existing saved preferences and reject invalid values", () => {
  const old = JSON.stringify({ version: 1, preferences: { textSize: 120, highContrast: true } });
  assert.deepEqual(parseAccessibilityPreferences(old), { ...defaults, textSize: 120, highContrast: true, enhancedVisualCues: false });
  const store = createAccessibilityStore(fixture().browser);
  for (const value of ["true", 1, null]) assert.throws(() => store.setPreference("enhancedVisualCues", value), TypeError);
});

test("enhanced cues apply immediately, survive reload and reset without altering the theme", () => {
  const { browser, values } = fixture();
  const store = createAccessibilityStore(browser);
  const root = rootFixture();
  const unsubscribe = store.subscribe(() => applyVisualCuesPreference(root, store.getSnapshot().preferences));
  store.setPreference("enhancedVisualCues", true);
  assert.equal(root.dataset.enhancedVisualCues, "true");
  const reloaded = rootFixture();
  applyVisualCuesPreference(reloaded, createAccessibilityStore(browser).getSnapshot().preferences);
  assert.deepEqual(reloaded.dataset, root.dataset);
  store.setPreference("enhancedVisualCues", false);
  assert.deepEqual(root.dataset, { theme: "dark" });
  store.setPreference("enhancedVisualCues", true);
  store.resetPreferences();
  assert.deepEqual(root.dataset, { theme: "dark" });
  assert.equal(values.get("monfluxrss-theme"), "dark");
  assert.equal(values.get("jwt"), "test-account");
  assert.deepEqual([...root.styles], [["overflow", "hidden"]]);
  unsubscribe();
});

test("enhanced cues remain available in memory when storage is blocked", () => {
  const store = createAccessibilityStore(fixture({ blocked: true }).browser);
  const root = rootFixture();
  store.setPreference("enhancedVisualCues", true);
  applyVisualCuesPreference(root, store.getSnapshot().preferences);
  assert.equal(root.dataset.enhancedVisualCues, "true");
  assert.equal(store.getSnapshot().storageAvailable, false);
  applyVisualCuesPreference(root, defaults);
  assert.deepEqual(root.dataset, { theme: "dark" });
});
