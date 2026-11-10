"use client";

import { createContext, useContext, useState, useCallback } from "react";

export const CATEGORIES = [
  { value: "veille techno", label: "Veille techno" },
  { value: "jeux video", label: "Jeux vidéo" },
  { value: "cuisine", label: "Cuisine" },
  { value: "science et spatial", label: "Science et spatial" },
];

const CategoryContext = createContext(null);

export function CategoryProvider({ children }) {
  // Keep the existing default filter; there is no unfiltered "all articles" view.
  const [filters, setFilters] = useState({ type: CATEGORIES[0].value, source: null });
  const setSelectedType = useCallback(type => setFilters({ type, source: null }), []);
  const selectSource = useCallback(source => setFilters(current => ({ type: source.type || current.type, source })), []);
  const clearSource = useCallback(() => setFilters(current => ({ ...current, source: null })), []);
  return (
    <CategoryContext.Provider value={{ selectedType: filters.type, setSelectedType, selectedSource: filters.source, selectSource, clearSource }}>
      {children}
    </CategoryContext.Provider>
  );
}

export function useCategory() {
  return useContext(CategoryContext);
}
