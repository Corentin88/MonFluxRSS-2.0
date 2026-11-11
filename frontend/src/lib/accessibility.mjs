export const ACCESSIBILITY_STORAGE_KEY = "monfluxrss-accessibility";
export const DEFAULT_ACCESSIBILITY_PREFERENCES = Object.freeze({
  textSize: 100,
  textSpacing: false,
  highContrast: false,
  enhancedVisualCues: false,
  reducedMotion: "system",
  readingComfort: false,
  colorVision: "default",
});

function isValid(key, value) {
  if (key === "textSize") return [90, 100, 110, 120].includes(value);
  if (key === "reducedMotion") return ["system", "reduce"].includes(value);
  if (key === "colorVision") return value === "default";
  return Object.hasOwn(DEFAULT_ACCESSIBILITY_PREFERENCES, key) && typeof value === "boolean";
}

export function parseAccessibilityPreferences(serialized) {
  let data;
  try { data = JSON.parse(serialized); } catch { return { ...DEFAULT_ACCESSIBILITY_PREFERENCES }; }
  const preferences = data?.version === 1 ? data.preferences : null;
  return Object.fromEntries(Object.entries(DEFAULT_ACCESSIBILITY_PREFERENCES).map(([key, fallback]) => [
    key, isValid(key, preferences?.[key]) ? preferences[key] : fallback,
  ]));
}

export function applyReadingPreferences(root, preferences) {
  const size = isValid("textSize", preferences.textSize) ? preferences.textSize : 100;
  if (size === 100) root.style.removeProperty("--reading-text-scale");
  else root.style.setProperty("--reading-text-scale", String(size / 100));
  if (preferences.textSpacing === true) root.dataset.textSpacing = "true";
  else delete root.dataset.textSpacing;
  if (preferences.readingComfort === true) root.dataset.readingComfort = "true";
  else delete root.dataset.readingComfort;
  if (size !== 100 || preferences.textSpacing === true || preferences.readingComfort === true) root.dataset.readingLayout = "true";
  else delete root.dataset.readingLayout;
}

export function applyContrastPreference(root, preferences) {
  if (preferences.highContrast === true) root.dataset.highContrast = "true";
  else delete root.dataset.highContrast;
}

export function applyMotionPreference(root, preferences) {
  if (preferences.reducedMotion === "reduce") root.dataset.reducedMotion = "true";
  else delete root.dataset.reducedMotion;
}

export function applyVisualCuesPreference(root, preferences) {
  if (preferences.enhancedVisualCues === true) root.dataset.enhancedVisualCues = "true";
  else delete root.dataset.enhancedVisualCues;
}

export function createAccessibilityStore(browser) {
  let preferences = { ...DEFAULT_ACCESSIBILITY_PREFERENCES };
  let storageAvailable = true;
  try {
    preferences = parseAccessibilityPreferences(browser.localStorage.getItem(ACCESSIBILITY_STORAGE_KEY));
  } catch {
    storageAvailable = false;
  }
  let snapshot = { preferences, storageAvailable };
  const listeners = new Set();

  function save(next, reset = false) {
    let storageAvailable = true;
    try {
      if (reset) browser.localStorage.removeItem(ACCESSIBILITY_STORAGE_KEY);
      else browser.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify({ version: 1, preferences: next }));
    } catch {
      // Keep usable in-memory preferences when storage is blocked or full.
      storageAvailable = false;
    }
    snapshot = { preferences: next, storageAvailable };
    listeners.forEach(listener => listener());
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setPreference(key, value) {
      if (!isValid(key, value)) throw new TypeError("Invalid accessibility preference");
      save({ ...snapshot.preferences, [key]: value });
    },
    resetPreferences: () => save({ ...DEFAULT_ACCESSIBILITY_PREFERENCES }, true),
  };
}
