"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { PlusCircleIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { BASE_URL } from "@/services/api";
import { CATEGORIES } from "@/context/CategoryContext";
import { useAuth } from "@/context/AuthContext";
import { safeHttpUrl } from "@/lib/rss-content.mjs";
import { formError } from "@/lib/form-errors.mjs";
import FormFeedback from "@/components/FormFeedback";

export default function AjoutFlux() {
  const { isLogged, isAdmin } = useAuth();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const pending = useRef(false);
  const urlField = useRef(null);
  const nameField = useRef(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current) return;
    setError(""); setSuccess("");
    if (!name.trim()) { setError("Indiquez un nom pour identifier la source."); nameField.current?.focus(); return; }
    if (!safeHttpUrl(url.trim())) { setError("L’adresse du flux doit utiliser HTTP ou HTTPS, sans identifiants dans l’URL."); urlField.current?.focus(); return; }
    pending.current = true; setSaving(true);
    try {
      const response = await fetch(`${BASE_URL}/api/feed_sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("jwt")}` },
        body: JSON.stringify({ name: name.trim(), url: url.trim(), type }),
      });
      if (!response.ok) throw new Error(await formError(response, "Impossible d’ajouter cette source."));
      setSuccess(`La source « ${name.trim()} » a été ajoutée.`);
      setName(""); setUrl(""); setType("");
      window.dispatchEvent(new CustomEvent("fluxAdded"));
    } catch (err) {
      setError(err instanceof TypeError ? "Le serveur est injoignable. Vérifiez votre connexion puis réessayez." : err.message);
    } finally { pending.current = false; setSaving(false); }
  }

  return (
    <section className="secondary-page form-page" aria-labelledby="add-title">
      <div className="secondary-heading"><div><p className="page-eyebrow">Administration</p><h1 id="add-title">Ajouter une source</h1><p>Donnez une place à une nouvelle source dans votre veille.</p></div></div>
      {!isAdmin ? <div className="secondary-state"><h2>Accès réservé aux administrateurs</h2><p>{isLogged ? "Votre compte ne dispose pas des droits nécessaires pour ajouter une source." : "Connectez-vous pour ajouter une source RSS."}</p>{!isLogged && <Link href="/login" className="secondary-button primary">Se connecter</Link>}</div> : <div className="form-layout">
        <div className="secondary-panel">
          <div className="panel-heading"><PlusCircleIcon aria-hidden="true" /><div><h2>Informations de la source</h2><p>Tous les champs sont obligatoires.</p></div></div>
          <FormFeedback message={error} id="add-error" />
          <FormFeedback kind="success" message={success} />
          <form onSubmit={handleSubmit} className="secondary-form" aria-busy={saving} aria-describedby={error ? "add-error" : undefined}>
            <fieldset disabled={saving}>
              <legend className="sr-only">Informations de la source</legend>
              <div className="form-field"><label htmlFor="source-name">Nom de la source</label><input ref={nameField} id="source-name" name="name" type="text" maxLength={255} required value={name} onChange={event => setName(event.target.value)} placeholder="Ex. : Le journal de votre veille" autoComplete="off" aria-describedby="source-name-help" /><p id="source-name-help">Le nom qui apparaîtra sur les articles et dans vos sources.</p></div>
              <div className="form-field"><label htmlFor="source-url">Adresse du flux RSS</label><input ref={urlField} id="source-url" name="url" type="url" maxLength={255} required value={url} onChange={event => setUrl(event.target.value)} placeholder="https://exemple.fr/feed.xml" autoComplete="url" aria-describedby="source-url-help" /><p id="source-url-help">L’adresse HTTP ou HTTPS du flux, différente parfois de la page d’accueil du site.</p></div>
              <div className="form-field"><label htmlFor="source-category">Catégorie</label><select id="source-category" name="type" required value={type} onChange={event => setType(event.target.value)}><option value="">Choisir une catégorie</option>{CATEGORIES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
            </fieldset>
            <div className="form-actions"><button type="submit" className="secondary-button primary" disabled={saving}>{saving && <ArrowPathIcon className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}{saving ? "Enregistrement…" : "Ajouter la source"}</button><Link href="/sources" className="secondary-button">Voir les sources</Link></div>
          </form>
        </div>
        <aside className="form-aside"><span className="aside-kicker">Votre fil, vos sources</span><h2>Une veille bien organisée</h2><p>La catégorie facilite le classement. Vous pourrez ensuite filtrer le fil sur cette source depuis la page Sources RSS.</p><Link href="/sources">Consulter les sources existantes →</Link></aside>
      </div>}
    </section>
  );
}
