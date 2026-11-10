"use client";

import { useState, useEffect, useId } from "react";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";

export default function Search({ onSearch }) {
  const [query, setQuery] = useState("");
  const id = useId();
  useEffect(() => {
    const timer = setTimeout(() => onSearch(query), 500);
    return () => clearTimeout(timer);
  }, [query, onSearch]);

  return (
    <div className="article-search">
      <label htmlFor={id}>Rechercher dans les articles</label>
      <div className="article-search-field">
        <MagnifyingGlassIcon aria-hidden="true" />
        <input id={id} type="search" placeholder="Un sujet, un mot-clé…" value={query} onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" className="icon-button" aria-label="Effacer la recherche" onClick={() => setQuery("")}><XMarkIcon aria-hidden="true" /></button>}
      </div>
    </div>
  );
}
