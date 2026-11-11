"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle, Description } from "@headlessui/react";
import api from "@/services/api";
import { formatRssSync } from "@/lib/rss-sync.mjs";

export default function RssSyncDiagnostics({ open, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setError(false); setData(null);
    api.get("/api/admin/rss-sync", { signal: controller.signal, cache: "no-store" })
      .then(result => { if (!controller.signal.aborted) { if (!result) throw new Error(); setData(result); } })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open]);

  return <Dialog open={open} onClose={onClose} className="confirmation-dialog rss-sync-dialog">
    <DialogBackdrop className="confirmation-backdrop" />
    <div className="confirmation-position"><DialogPanel className="confirmation-panel">
      <DialogTitle>Synchronisations RSS</DialogTitle>
      <Description>Diagnostic de la dernière synchronisation terminée.</Description>
      {loading ? <p className="secondary-state" role="status">Chargement du diagnostic…</p>
        : error ? <p className="form-feedback error" role="alert">Le diagnostic est indisponible. Fermez ce panneau puis réessayez.</p>
        : !data?.lastCompletedAt ? <p className="secondary-state">Aucune synchronisation enregistrée</p>
        : <>
          <p className="articles-summary">{formatRssSync(data.lastCompletedAt)}</p>
          <dl className="selected-source">
            <div><dt>Statut</dt><dd>{data.status === "partial" ? "Partielle" : "Réussie"}</dd></div>
            <div><dt>Sources traitées</dt><dd>{data.totalSources}</dd></div>
            <div><dt>Sources réussies</dt><dd>{data.successfulSources}</dd></div>
            <div><dt>Sources en erreur</dt><dd>{data.failedSources}</dd></div>
          </dl>
          {data.sourceErrors?.length > 0 && <section aria-label="Sources en erreur"><h3>Sources en erreur</h3><ul>{data.sourceErrors.map((source, index) => <li key={`${source.id}-${index}`} className="selected-source"><strong>{source.name} (#{source.id})</strong><span>{source.reason}</span></li>)}</ul></section>}
        </>}
      <div className="form-actions"><button type="button" data-autofocus className="secondary-button" onClick={onClose}>Fermer le diagnostic</button></div>
    </DialogPanel></div>
  </Dialog>;
}
