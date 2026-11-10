"use client";

import { useState, useEffect } from "react";
import { BASE_URL } from "@/services/api";
import { CATEGORIES, useCategory } from "@/context/CategoryContext";
import { sourceIdentity } from "@/lib/source-filter.mjs";
import { loadFeedSources } from "@/lib/feed-sources.mjs";

export default function SelectFlux({ value, onChange }) {
  const { selectSource, selectedSource } = useCategory();
  const [feeds, setFeeds] = useState([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setFeeds([]);
    setError(false);
    setLoading(true);
    loadFeedSources(BASE_URL, { type: value, signal: controller.signal })
      .then(sources => { if (!controller.signal.aborted) setFeeds(sources); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [value]);

  return (
    <div className="category-filter">
      <p className="category-filter-label">Parcourir vos catégories</p>
      <div className="category-options" role="group" aria-label="Filtrer les articles par catégorie">
        {CATEGORIES.map(({ value: type, label }) => (
          <button key={type} type="button" className="category-option" aria-pressed={value === type} onClick={() => onChange(type)}>{label}</button>
        ))}
      </div>
      {loading && <p className="category-filter-label" role="status">Chargement des sources…</p>}
      {error && <p className="category-filter-label" role="status">Liste des sources indisponible. Les filtres restent utilisables.</p>}
      {feeds.length > 0 && <details className="category-sources" key={value}>
        <summary>Sources de cette catégorie <span>({feeds.length})</span></summary>
        <ul>{feeds.map(feed => <li key={sourceIdentity(feed)}><button type="button" className="source-chip" aria-pressed={Boolean(selectedSource && sourceIdentity(feed) === sourceIdentity(selectedSource))} onClick={() => selectSource(feed)}>{feed.name}</button></li>)}</ul>
      </details>}
    </div>
  );
}
