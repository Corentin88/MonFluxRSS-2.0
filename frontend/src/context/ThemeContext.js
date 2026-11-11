"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createThemeStore } from "@/lib/theme.mjs";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const storeRef = useRef(null);
  // Stable server/client render; the head script already applies the visual theme.
  const [theme, setTheme] = useState({ preference: "system", resolvedTheme: null });

  useEffect(() => {
    const store = createThemeStore(window);
    storeRef.current = store;
    const unsubscribe = store.subscribe(() => setTheme(store.getSnapshot()));
    setTheme(store.getSnapshot());
    return () => {
      unsubscribe();
      store.destroy();
      storeRef.current = null;
    };
  }, []);

  const setPreference = useCallback((preference) => {
    storeRef.current?.setPreference(preference);
  }, []);

  return (
    <ThemeContext.Provider value={{ ...theme, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
