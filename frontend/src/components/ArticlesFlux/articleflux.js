"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from "@heroicons/react/24/outline";
import SelectFlux from "../SelecteurFlux/SelectFlux";
import Search from "../SearchBar/search";
import CompactArticleGrid from "./CompactArticleGrid";
import LastRssSync from "./LastRssSync";
import { BASE_URL } from "@/services/api";
import { CATEGORIES, useCategory } from "@/context/CategoryContext";
import { sourceIdentity, matchesSource, loadCategoryArticles } from "@/lib/source-filter.mjs";

export default function ArticleFlux() {
  const { selectedType, setSelectedType, selectedSource, clearSource } = useCategory();
  const sourceKey = sourceIdentity(selectedSource);
  const sourceCache = useRef({ key: null, articles: [] });
  const [search, setSearch] = useState("");
  const [pagination, setPagination] = useState({ type: selectedType, search: "", page: 1 });
  // A new category/search always starts on page 1, including sidebar navigation.
  const currentPage = pagination.type === selectedType && pagination.search === search && pagination.source === sourceKey ? pagination.page : 1;
  const [articles, setArticles] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showScrollButton, setShowScrollButton] = useState(false);
  const heading = useRef(null);
  const totalPages = Math.ceil(totalItems / 30);
  const category = CATEGORIES.find(item => item.value === selectedType)?.label;

  useEffect(() => {
    const controller = new AbortController();
    async function loadArticles() {
      setLoading(true);
      setError("");
      try {
        if (selectedSource) {
          const key = JSON.stringify([selectedType, search]);
          let allArticles = sourceCache.current.key === key ? sourceCache.current.articles : null;
          if (!allArticles) {
            allArticles = await loadCategoryArticles(BASE_URL, { type: selectedType, search, signal: controller.signal });
            if (controller.signal.aborted) return;
            sourceCache.current = { key, articles: allArticles };
          }
          const filtered = allArticles.filter(article => matchesSource(article, selectedSource));
          if (controller.signal.aborted) return;
          setArticles(filtered.slice((currentPage - 1) * 30, currentPage * 30));
          setTotalItems(filtered.length);
          return;
        }
        const url = new URL(`${BASE_URL}/api/articles`);
        url.searchParams.set("page", currentPage);
        if (selectedType) url.searchParams.set("feedSource.type", selectedType);
        if (search) url.searchParams.set("q", search);
        const response = await fetch(url, { headers: { Accept: "application/ld+json" }, signal: controller.signal });
        if (!response.ok) throw new Error("Impossible de charger les articles. Réessayez dans un instant.");
        const data = await response.json();
        if (controller.signal.aborted) return;
        const members = data.member || data["hydra:member"] || [];
        setArticles(members);
        setTotalItems(data.totalItems ?? data["hydra:totalItems"] ?? members.length);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadArticles();
    return () => controller.abort();
  }, [selectedType, search, currentPage, selectedSource]);

  useEffect(() => {
    const onScroll = () => setShowScrollButton(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleSearch = useCallback(query => setSearch(query), []);

  function goToPage(page) {
    setPagination({ type: selectedType, search, source: sourceKey, page });
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }

  const pages = [];
  const visiblePages = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, totalPages])]
    .filter(page => page >= 1 && page <= totalPages).sort((a, b) => a - b);
  for (const page of visiblePages) {
    if (pages.length && page - pages.at(-1) > 1) pages.push("…");
    pages.push(page);
  }

  return (
    <section className="articles-section" aria-labelledby="articles-title">
      <SelectFlux value={selectedType} onChange={setSelectedType} />
      {selectedSource && <div className="active-source-filter" role="status"><span>Source : <strong>{selectedSource.name}</strong></span><button type="button" onClick={clearSource} aria-label="Afficher toutes les sources de cette catégorie"><XMarkIcon aria-hidden="true" />Toutes les sources</button></div>}
      <div className="articles-toolbar">
        <div>
          <p className="articles-eyebrow">{category}</p>
          <h1 id="articles-title" ref={heading} tabIndex={-1}>Articles</h1>
          <LastRssSync />
          <p className="articles-summary" role="status">{loading ? "Chargement des articles…" : error ? "Chargement interrompu" : `${totalItems} article${totalItems === 1 ? "" : "s"}${search ? (totalItems === 1 ? " trouvé" : " trouvés") : " à découvrir"}${totalPages > 1 ? ` · Page ${currentPage} sur ${totalPages}` : ""}`}</p>
        </div>
        <Search onSearch={handleSearch} />
      </div>
      {error && <p className="articles-state is-error" role="alert">{error}</p>}
      {!loading && !error && articles.length === 0 && <div className="articles-state"><h2>{selectedSource && !search ? "Aucun article récent pour cette source" : search ? "Aucun résultat pour cette recherche" : "Aucun article pour le moment"}</h2><p>{selectedSource && !search ? "Aucun article publié au cours des 7 derniers jours pour cette source." : search ? "Essayez une autre recherche ou une autre catégorie." : "Choisissez une autre catégorie ou revenez après la prochaine actualisation."}</p>{selectedSource && <button type="button" className="secondary-button" onClick={clearSource}>Afficher toutes les sources de cette catégorie</button>}</div>}
      <CompactArticleGrid articles={error ? [] : articles} loading={loading} />
      {totalPages > 1 && !error && <nav className="articles-pagination" aria-label="Pagination des articles">
        <button type="button" className="pagination-direction" aria-label="Page précédente" disabled={loading || currentPage === 1} onClick={() => goToPage(currentPage - 1)}><ChevronLeftIcon aria-hidden="true" /><span>Précédente</span></button>
        <div className="pagination-pages">
          {pages.map((page, index) => page === "…"
            ? <span key={`gap-${index}`} className="pagination-gap" aria-hidden="true">…</span>
            : <button type="button" key={page} disabled={loading} aria-label={`Page ${page}`} aria-current={currentPage === page ? "page" : undefined} onClick={() => goToPage(page)}>{page}</button>)}
        </div>
        <button type="button" className="pagination-direction" aria-label="Page suivante" disabled={loading || currentPage === totalPages} onClick={() => goToPage(currentPage + 1)}><span>Suivante</span><ChevronRightIcon aria-hidden="true" /></button>
      </nav>}
      {showScrollButton && <button type="button" className="back-to-top icon-button" aria-label="Retour en haut de la page" onClick={() => { heading.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }}><ArrowUpIcon aria-hidden="true" /><span>Haut de page</span></button>}
    </section>
  );
}
