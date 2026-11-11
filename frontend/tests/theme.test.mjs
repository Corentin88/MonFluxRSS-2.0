import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { createThemeStore, THEME_STORAGE_KEY, themeBootstrapScript } from "../src/lib/theme.mjs";

function browserFixture({ stored = null, dark = false, blocked = false } = {}) {
  const events = new Map();
  const changes = new Set();
  const media = {
    matches: dark,
    addEventListener: (_, listener) => changes.add(listener),
    removeEventListener: (_, listener) => changes.delete(listener),
  };
  const browser = {
    document: { documentElement: { dataset: {} } },
    localStorage: {
      getItem(key) {
        assert.equal(key, THEME_STORAGE_KEY);
        if (blocked) throw new Error("Storage blocked");
        return stored;
      },
      setItem(key, value) {
        assert.equal(key, THEME_STORAGE_KEY);
        if (blocked) throw new Error("Storage blocked");
        stored = value;
      },
    },
    matchMedia(query) {
      assert.equal(query, "(prefers-color-scheme: dark)");
      return media;
    },
    addEventListener: (name, listener) => events.set(name, listener),
    removeEventListener: (name) => events.delete(name),
  };
  return {
    browser, changes, events,
    stored: () => stored,
    system(value) {
      media.matches = value;
      changes.forEach((listener) => listener());
    },
  };
}

test("pre-paint script resolves system, explicit and invalid stored preferences", () => {
  for (const [stored, dark, expected] of [
    [null, true, "dark"], [null, false, "light"], ["system", true, "dark"],
    ["light", true, "light"], ["dark", false, "dark"], ["invalid", true, "dark"],
  ]) {
    const { browser } = browserFixture({ stored, dark });
    runInNewContext(themeBootstrapScript, { window: browser });
    assert.equal(browser.document.documentElement.dataset.theme, expected);
    assert.equal(browser.localStorage.getItem(THEME_STORAGE_KEY), stored);
  }
});

test("system changes stay automatic until an explicit choice; system restores tracking", () => {
  const fixture = browserFixture();
  const store = createThemeStore(fixture.browser);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => notifications++);
  fixture.system(true);
  assert.deepEqual(store.getSnapshot(), { preference: "system", resolvedTheme: "dark" });
  store.setPreference("light");
  fixture.system(false);
  fixture.system(true);
  assert.equal(store.getSnapshot().resolvedTheme, "light");
  assert.equal(fixture.stored(), "light");
  assert.equal(notifications, 2);
  assert.equal(createThemeStore(browserFixture({ stored: fixture.stored(), dark: true }).browser).getSnapshot().resolvedTheme, "light");
  store.setPreference("system");
  assert.equal(fixture.stored(), "system");
  assert.equal(store.getSnapshot().resolvedTheme, "dark");
  fixture.system(false);
  assert.equal(store.getSnapshot().resolvedTheme, "light");
  unsubscribe();
  store.destroy();
  assert.equal(fixture.changes.size, 0);
  assert.equal(fixture.events.size, 0);
});

test("blocked storage allows bootstrap, in-memory choices and system tracking", () => {
  const { browser, system } = browserFixture({ blocked: true, dark: true });
  runInNewContext(themeBootstrapScript, { window: browser });
  assert.equal(browser.document.documentElement.dataset.theme, "dark");
  const store = createThemeStore(browser);
  store.setPreference("light");
  assert.equal(browser.document.documentElement.dataset.theme, "light");
  store.setPreference("system");
  system(false);
  assert.equal(store.getSnapshot().resolvedTheme, "light");
  assert.throws(() => store.setPreference("invalid"), TypeError);
  store.destroy();
});

test("alternating from either system theme persists explicit choices across visits", () => {
  for (const dark of [false, true]) {
    const fixture = browserFixture({ dark });
    const store = createThemeStore(fixture.browser);
    assert.equal(store.getSnapshot().preference, "system");
    assert.equal(fixture.stored(), null);

    for (const expected of [dark ? "light" : "dark", dark ? "dark" : "light"]) {
      const nextTheme = store.getSnapshot().resolvedTheme === "dark" ? "light" : "dark";
      store.setPreference(nextTheme);
      assert.deepEqual(store.getSnapshot(), { preference: expected, resolvedTheme: expected });
      assert.equal(fixture.stored(), expected);
      fixture.system(expected !== "dark");
      assert.equal(store.getSnapshot().resolvedTheme, expected);

      const nextVisit = createThemeStore(browserFixture({ stored: fixture.stored(), dark: expected !== "dark" }).browser);
      assert.deepEqual(nextVisit.getSnapshot(), { preference: expected, resolvedTheme: expected });
      nextVisit.destroy();
    }
    store.destroy();
  }
});

test("storage events synchronize tabs and clearing storage restores system", () => {
  const { browser, events } = browserFixture({ dark: true });
  const store = createThemeStore(browser);
  const storage = events.get("storage");
  storage({ key: "unrelated", newValue: "light" });
  assert.equal(store.getSnapshot().resolvedTheme, "dark");
  storage({ key: THEME_STORAGE_KEY, newValue: "light", storageArea: {} });
  assert.equal(store.getSnapshot().resolvedTheme, "dark");
  storage({ key: THEME_STORAGE_KEY, newValue: "light", storageArea: browser.localStorage });
  assert.equal(store.getSnapshot().resolvedTheme, "light");
  storage({ key: null, newValue: null });
  assert.deepEqual(store.getSnapshot(), { preference: "system", resolvedTheme: "dark" });
  store.destroy();
});
