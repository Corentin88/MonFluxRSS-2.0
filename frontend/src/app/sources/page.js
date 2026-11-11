"use client";

import Link from "next/link";
import { ArrowRightIcon, RssIcon, PlusIcon } from "@heroicons/react/24/outline";
import ListeFlux from "@/components/ListesFlux/ListeFlux";
import { CATEGORIES, useCategory } from "@/context/CategoryContext";
import { useAuth } from "@/context/AuthContext";
import { sourceIdentity } from "@/lib/source-filter.mjs";
import { safeHttpUrl } from "@/lib/rss-content.mjs";

export default function Sources() {
  const { selectSource, clearSource } = useCategory();
  const { isAdmin } = useAuth();
  return (
    <section className="secondary-page sources-page" aria-labelledby="sources-title">
      <div className="secondary-heading">
        <div><p className="page-eyebrow">Vos repères de lecture</p><h1 id="sources-title">Sources RSS</h1><p>Un fil par source, regroupé dans vos quatre catégories. Choisissez une source pour retrouver ses articles.</p></div>
        <div className="page-actions"><Link href="/" onClick={clearSource} className="secondary-button">Retour au fil</Link>{isAdmin && <Link href="/ajoutFlux" className="secondary-button primary"><PlusIcon aria-hidden="true" />Ajouter une source</Link>}</div>
      </div>
      <ListeFlux>{({ sources, loading, error, reload }) => {
        const groups = new Map();
        for (const source of sources) {
          const type = source.type || "Sans catégorie";
          if (!groups.has(type)) groups.set(type, []);
          groups.get(type).push(source);
        }
        // Follow the configured reading order, independently of API pagination/order.
        const orderedTypes = [...CATEGORIES.map(item => item.value).filter(type => groups.has(type)),
          ...[...groups.keys()].filter(type => !CATEGORIES.some(item => item.value === type))];
        const columns = [orderedTypes.slice(0, 1), orderedTypes.slice(1)].filter(column => column.length);
        return <>
          {loading ? <div className="secondary-state" role="status">Chargement de vos sources…</div>
            : error ? <div className="secondary-state error" role="alert"><p>{error}</p><button type="button" className="secondary-button" onClick={reload}>Réessayer</button></div>
            : !sources.length ? <div className="secondary-state"><RssIcon aria-hidden="true" /><h2>Aucune source pour le moment</h2><p>Les sources ajoutées apparaîtront ici, classées par catégorie.</p>{isAdmin && <Link href="/ajoutFlux" className="secondary-button primary">Ajouter une source</Link>}</div>
            : <><p className="secondary-summary" role="status">{sources.length} sources · {groups.size} catégories</p><div className="sources-grid">
              {columns.map(column => <div className="sources-column" key={column[0]}>{column.map(type => <section className="source-group" key={type} aria-label={CATEGORIES.find(item => item.value === type)?.label || type}>
                <div className="source-group-heading"><h2>{CATEGORIES.find(item => item.value === type)?.label || type}</h2><span>{groups.get(type).length}</span></div>
                <ul>{groups.get(type).map(source => {
                  const address = safeHttpUrl(source.url);
                  return <li key={sourceIdentity(source)}><Link href="/" onClick={() => selectSource(source)} className="source-row" aria-label={`Voir les articles de ${source.name}`}>
                    <span className="source-row-icon"><RssIcon aria-hidden="true" /></span><span className="source-row-copy"><strong>{source.name}</strong>{address && <span>{new URL(address).hostname}</span>}</span><ArrowRightIcon aria-hidden="true" />
                  </Link></li>;
                })}</ul>
              </section>)}</div>)}
            </div></>}
        </>;
      }}</ListeFlux>
    </section>
  );
}
