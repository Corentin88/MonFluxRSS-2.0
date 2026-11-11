export const THEME_STORAGE_KEY = "monfluxrss-theme";

// Self-contained so the same initialization runs before paint and after hydration.
export function initializeTheme(browser, storageKey) {
  let preference = "system";
  try {
    const stored = browser.localStorage.getItem(storageKey);
    if (stored === "light" || stored === "dark" || stored === "system") {
      preference = stored;
    }
  } catch {
    // Storage may be unavailable; system preference still works for this visit.
  }
  const resolvedTheme = preference === "system"
    ? (browser.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : preference;
  browser.document.documentElement.dataset.theme = resolvedTheme;
  return { preference, resolvedTheme };
}

export const themeBootstrapScript = `(${initializeTheme.toString()})(window,${JSON.stringify(THEME_STORAGE_KEY)});`;

export function createThemeStore(browser) {
  let snapshot = initializeTheme(browser, THEME_STORAGE_KEY);
  const listeners = new Set();
  const media = browser.matchMedia("(prefers-color-scheme: dark)");

  function apply(preference) {
    const resolvedTheme = preference === "system"
      ? (media.matches ? "dark" : "light")
      : preference;
    browser.document.documentElement.dataset.theme = resolvedTheme;
    if (snapshot.preference !== preference || snapshot.resolvedTheme !== resolvedTheme) {
      snapshot = { preference, resolvedTheme };
      listeners.forEach((listener) => listener());
    }
  }

  function onSystemChange() {
    if (snapshot.preference === "system") apply("system");
  }

  function onStorage(event) {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    if (event.storageArea && event.storageArea !== browser.localStorage) return;
    apply(event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system");
  }

  media.addEventListener("change", onSystemChange);
  browser.addEventListener("storage", onStorage);

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setPreference(preference) {
      if (!["light", "dark", "system"].includes(preference)) {
        throw new TypeError("Invalid theme preference");
      }
      try {
        browser.localStorage.setItem(THEME_STORAGE_KEY, preference);
      } catch {
        // Keep the choice in memory when persistence is blocked or full.
      }
      apply(preference);
    },
    destroy() {
      media.removeEventListener("change", onSystemChange);
      browser.removeEventListener("storage", onStorage);
      listeners.clear();
    },
  };
}
