export function sourceIdentity(source) {
  if (!source) return null;
  if (source["@id"]) {
    try { return new URL(source["@id"], "https://local.invalid").pathname; } catch { return null; }
  }
  if (source.id != null) return `/api/feed_sources/${source.id}`;
  return source.url || null;
}

export function matchesSource(article, source) {
  const key = sourceIdentity(source);
  return Boolean(key && sourceIdentity(article.feedSource) === key);
}

// The existing API has no source filter. Read its complete category/search
// result before filtering, otherwise counts and pagination would be misleading.
export async function loadCategoryArticles(baseUrl, { type, search, signal, fetcher = fetch }) {
  const articles = [];
  const visited = new Set();
  let page = 1;
  while (page) {
    if (visited.has(page)) throw new Error("Pagination des articles incohérente.");
    visited.add(page);
    const url = new URL(`${baseUrl}/api/articles`);
    url.searchParams.set("page", page);
    if (type) url.searchParams.set("feedSource.type", type);
    if (search) url.searchParams.set("q", search);
    const response = await fetcher(url, { headers: { Accept: "application/ld+json" }, signal });
    if (!response.ok) throw new Error("Impossible de charger les articles de cette source.");
    const data = await response.json();
    articles.push(...(data.member || data["hydra:member"] || []));
    const next = data.view?.next || data["hydra:view"]?.["hydra:next"];
    if (!next) break;
    const nextUrl = new URL(next, baseUrl);
    const nextPage = Number(nextUrl.searchParams.get("page"));
    if (!Number.isSafeInteger(nextPage) || nextPage <= page) throw new Error("Pagination des articles incohérente.");
    page = nextPage;
  }
  return articles;
}
