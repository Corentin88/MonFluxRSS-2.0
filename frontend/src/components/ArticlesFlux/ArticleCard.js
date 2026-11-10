"use client";

import { useMemo, useState } from "react";
import { ArrowUpRightIcon, PlayCircleIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { useCategory } from "@/context/CategoryContext";
import { sourceIdentity } from "@/lib/source-filter.mjs";
import { safeHttpUrl, youtubeEmbedUrl } from "@/lib/rss-content.mjs";
import { rssPreview } from "@/lib/rss-preview.mjs";

export default function ArticleCard({ article }) {
  const { selectSource } = useCategory();
  const router = useRouter();
  const { title, publishedAt, description, feedSource, link } = article;
  const articleUrl = safeHttpUrl(link);
  const embedUrl = youtubeEmbedUrl(articleUrl);
  const preview = useMemo(() => rssPreview(description, articleUrl, 260), [description, articleUrl]);
  const [failedImage, setFailedImage] = useState(null);
  const date = new Date(publishedAt);
  const validDate = publishedAt && !Number.isNaN(date.getTime());
  const label = title || "Article sans titre";
  const hasImage = preview.image && failedImage !== preview.image.src;

  return (
    <article className={`article-card ${articleUrl ? "is-clickable" : ""} ${embedUrl || hasImage ? "has-media" : "text-only"}`}>
      <div className="article-meta">
        {sourceIdentity(feedSource) ? <button type="button" className="article-source" title={feedSource.name} aria-label={`Filtrer les articles de ${feedSource.name}`} onClick={() => { selectSource(feedSource); router.push("/"); }}>{feedSource.name}</button> : <span className="article-source">{feedSource?.name || "Source inconnue"}</span>}
        {validDate ? <time dateTime={date.toISOString()}>{date.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</time> : <span>Date indisponible</span>}
      </div>
      <h2>{articleUrl ? <a className="article-title-link" href={articleUrl} target="_blank" rel="noopener noreferrer" title={label}><span className="article-title-text">{label}</span></a> : <span className="article-title-text">{label}</span>}</h2>
      {embedUrl ? (
        <div className="article-video">
          <iframe
            src={embedUrl}
            title={label}
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
            onClick={event => event.stopPropagation()}
          />
        </div>
      ) : hasImage ? (
        <div className="article-illustration">
          {/* RSS images have arbitrary hosts and dimensions; preserve their full proportions. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview.image.src} alt={preview.image.alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedImage(preview.image.src)} />
        </div>
      ) : null}
      <div className="article-card-body">
        {!embedUrl && (preview.excerpt
          ? <p className="article-excerpt" dangerouslySetInnerHTML={{ __html: preview.excerpt }} />
          : <p className="article-excerpt">Consulter l’article sur le site de la source.</p>)}
        <div className="article-card-footer">
          {embedUrl && <span className="article-video-label"><PlayCircleIcon aria-hidden="true" /> Vidéo</span>}
          {articleUrl ? <a href={articleUrl} target="_blank" rel="noopener noreferrer" aria-label={`${embedUrl ? "Voir sur YouTube" : "Lire sur le site d’origine"} : ${label} (nouvel onglet)`}>
            {embedUrl ? "Voir sur YouTube" : "Lire sur le site"}<ArrowUpRightIcon aria-hidden="true" />
          </a> : <span>Lien indisponible</span>}
        </div>
      </div>
    </article>
  );
}
