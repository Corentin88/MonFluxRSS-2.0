"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { applyContrastPreference, applyMotionPreference, applyReadingPreferences, applyVisualCuesPreference, createAccessibilityStore, DEFAULT_ACCESSIBILITY_PREFERENCES } from "@/lib/accessibility.mjs";

const AccessibilityContext = createContext(null);

export function AccessibilityProvider({ children }) {
  const storeRef = useRef(null);
  const [state, setState] = useState({ preferences: DEFAULT_ACCESSIBILITY_PREFERENCES, storageAvailable: true, ready: false });

  useEffect(() => {
    const store = createAccessibilityStore(window);
    storeRef.current = store;
    const update = () => {
      const snapshot = store.getSnapshot();
      applyReadingPreferences(document.documentElement, snapshot.preferences);
      applyContrastPreference(document.documentElement, snapshot.preferences);
      applyMotionPreference(document.documentElement, snapshot.preferences);
      applyVisualCuesPreference(document.documentElement, snapshot.preferences);
      setState({ ...snapshot, ready: true });
    };
    const unsubscribe = store.subscribe(update);
    update();
    return () => { unsubscribe(); storeRef.current = null; };
  }, []);

  const setPreference = useCallback((key, value) => storeRef.current?.setPreference(key, value), []);
  const resetPreferences = useCallback(() => storeRef.current?.resetPreferences(), []);

  return <AccessibilityContext.Provider value={{ ...state, setPreference, resetPreferences }}>{children}</AccessibilityContext.Provider>;
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) throw new Error("useAccessibility must be used within AccessibilityProvider");
  return context;
}
