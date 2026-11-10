"use client";

import { useEffect, useState } from "react";
import { BASE_URL } from "@/services/api";
import { formatRssSync } from "@/lib/rss-sync.mjs";

export default function LastRssSync() {
  const [message, setMessage] = useState("Chargement de la dernière synchronisation…");
  const [partial, setPartial] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${BASE_URL}/api/rss-sync`, { signal: controller.signal, cache: "no-store" })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(data => {
        if (!controller.signal.aborted) {
          setMessage(formatRssSync(data.lastCompletedAt));
          setPartial(data.status === "partial");
        }
      })
      .catch(() => { if (!controller.signal.aborted) setMessage("Dernière synchronisation indisponible"); });
    return () => controller.abort();
  }, []);
  return <p className="articles-summary" role="status">{message}{partial && <><br />Certaines sources n&apos;ont pas pu être actualisées.</>}</p>;
}
