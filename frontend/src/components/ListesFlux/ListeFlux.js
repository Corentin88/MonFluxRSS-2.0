"use client";

import { useEffect, useState, useCallback } from "react";
import { BASE_URL } from "@/services/api";
import { loadFeedSources } from "@/lib/feed-sources.mjs";

// Shared paginated source loading for consultation and deletion. No mutations.
export default function ListeFlux({ children }) {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    window.addEventListener("fluxAdded", reload);
    return () => window.removeEventListener("fluxAdded", reload);
  }, [reload]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const all = await loadFeedSources(BASE_URL, { token: localStorage.getItem("jwt"), signal: controller.signal });
        if (!controller.signal.aborted) setSources(all);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof TypeError ? "Le serveur est injoignable. Vérifiez votre connexion puis réessayez." : err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [revision]);

  return children({ sources, loading, error, reload });
}
