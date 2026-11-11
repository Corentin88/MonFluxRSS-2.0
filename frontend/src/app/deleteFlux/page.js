"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle, Description } from "@headlessui/react";
import { TrashIcon, ArrowPathIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { BASE_URL } from "@/services/api";
import { useAuth } from "@/context/AuthContext";
import { CATEGORIES } from "@/context/CategoryContext";
import { sourceIdentity } from "@/lib/source-filter.mjs";
import { formError } from "@/lib/form-errors.mjs";
import { safeHttpUrl } from "@/lib/rss-content.mjs";
import FormFeedback from "@/components/FormFeedback";
import ListeFlux from "@/components/ListesFlux/ListeFlux";

function DeleteSourceForm({ sources, loading, error: loadError, reload }) {
  const [selection, setSelection] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const pending = useRef(false);
  const selectRef = useRef(null);
  const source = sources.find(item => sourceIdentity(item) === selection);
  const groups = new Map();
  for (const item of sources) {
    const type = item.type || "Sans catégorie";
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push(item);
  }

  async function confirmDelete() {
    if (!confirmation || pending.current) return;
    const identity = sourceIdentity(confirmation);
    if (!/^\/api\/feed_sources\/\d+$/.test(identity || "")) { setConfirmation(null); setError("Source non identifiable. Rechargez la liste avant de réessayer."); return; }
    pending.current = true; setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`${BASE_URL}${identity}`, { method: "DELETE", headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("jwt")}` } });
      if (!response.ok) throw new Error(await formError(response, "Impossible de supprimer cette source."));
      setSuccess(`La source « ${confirmation.name} » a été supprimée.`);
      setSelection("");
      window.dispatchEvent(new CustomEvent("fluxAdded"));
    } catch (err) { setError(err instanceof TypeError ? "Le serveur est injoignable. Réessayez avant de quitter cette page." : err.message); }
    finally { pending.current = false; setSaving(false); setConfirmation(null); }
  }

  return <>
    <FormFeedback message={error} />
    <FormFeedback kind="success" message={success} />
    {loading ? <div className="secondary-state" role="status">Chargement des sources…</div>
      : loadError ? <div className="secondary-state error" role="alert"><p>{loadError}</p><button className="secondary-button" type="button" onClick={reload}>Réessayer</button></div>
      : sources.length === 0 ? <div className="secondary-state"><h2>Aucune source à supprimer</h2><p>Ajoutez une source pour commencer votre veille.</p><Link href="/ajoutFlux" className="secondary-button primary">Ajouter une source</Link></div>
      : <form className="secondary-form" aria-busy={saving} onSubmit={event => { event.preventDefault(); if (!source || pending.current) return; setError(""); setSuccess(""); setConfirmation(source); }}>
        <div className="form-field"><label htmlFor="delete-source">Source à supprimer</label><select ref={selectRef} id="delete-source" required disabled={saving} value={selection} onChange={event => setSelection(event.target.value)} aria-describedby="delete-help"><option value="">Choisir une source</option>{[...groups].map(([type, items]) => <optgroup key={type} label={CATEGORIES.find(item => item.value === type)?.label || type}>{items.map(item => <option key={sourceIdentity(item)} value={sourceIdentity(item)}>{item.name}</option>)}</optgroup>)}</select><p id="delete-help">Les sources sont regroupées par catégorie. Une confirmation vous sera demandée.</p></div>
        {source && <div className="selected-source"><strong>{source.name}</strong><span>{CATEGORIES.find(item => item.value === source.type)?.label || source.type}</span><span>{safeHttpUrl(source.url) || "Adresse indisponible"}</span></div>}
        <div className="form-actions"><button type="submit" className="secondary-button danger" disabled={!source || saving}><TrashIcon aria-hidden="true" />Supprimer cette source</button><Link href="/sources" className="secondary-button">Retour aux sources</Link></div>
      </form>}
    <Dialog open={Boolean(confirmation)} onClose={() => { if (!pending.current) setConfirmation(null); }} className="confirmation-dialog source-delete-dialog">
      <DialogBackdrop className="confirmation-backdrop" />
      <div className="confirmation-position"><DialogPanel className="confirmation-panel">
        <span className="confirmation-icon"><ExclamationTriangleIcon aria-hidden="true" /></span>
        <DialogTitle>Supprimer cette source ?</DialogTitle>
        <Description>Vous êtes sur le point de supprimer la source « {confirmation?.name} ». Confirmez uniquement si c’est bien la source choisie.</Description>
        <div className="selected-source"><strong>{confirmation?.name}</strong><span>{safeHttpUrl(confirmation?.url) || "Adresse indisponible"}</span></div>
        <div className="form-actions"><button type="button" data-autofocus className="secondary-button" disabled={saving} onClick={() => setConfirmation(null)}>Annuler</button><button type="button" className="secondary-button danger" disabled={saving} onClick={confirmDelete}>{saving && <ArrowPathIcon className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}{saving ? "Suppression…" : "Confirmer la suppression"}</button></div>
      </DialogPanel></div>
    </Dialog>
  </>;
}

export default function DeleteFlux() {
  const { isLogged, isAdmin } = useAuth();
  return <section className="secondary-page form-page" aria-labelledby="delete-title">
    <div className="secondary-heading"><div><p className="page-eyebrow">Administration</p><h1 id="delete-title">Supprimer une source</h1><p>Gardez une liste de sources adaptée à votre veille.</p></div></div>
    {!isAdmin ? <div className="secondary-state"><h2>Accès réservé aux administrateurs</h2><p>{isLogged ? "Votre compte ne dispose pas des droits nécessaires pour supprimer une source." : "Connectez-vous pour gérer la suppression des sources."}</p>{!isLogged && <Link href="/login" className="secondary-button primary">Se connecter</Link>}</div> : <div className="form-layout">
      <div className="secondary-panel"><div className="panel-heading"><TrashIcon aria-hidden="true" /><div><h2>Choisir la source</h2><p>Chaque suppression doit être confirmée.</p></div></div><ListeFlux>{state => <DeleteSourceForm {...state} />}</ListeFlux></div>
      <aside className="form-aside danger-note"><span className="aside-kicker">Action sensible</span><h2>Prenez le temps de vérifier</h2><p>Le nom et l’adresse de la source sont rappelés avant la confirmation. Vous pouvez annuler tant que la suppression n’a pas été lancée.</p></aside>
    </div>}
  </section>;
}
