import { formError } from "./form-errors.mjs";

// Shared by the sources page, deletion form and category selector.
export async function loadFeedSources(baseUrl, { type, token, signal, origin = globalThis.location?.origin, fetcher = fetch } = {}) {
  const sources = [];
  let page = 1;
  while (true) {
    const url = new URL(`${baseUrl}/api/feed_sources`, origin);
    url.searchParams.set("page", page);
    if (type) url.searchParams.set("type", type);
    const response = await fetcher(url, {
      headers: { Accept: "application/ld+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal,
    });
    if (!response.ok) throw new Error(await formError(response, "Impossible de charger les sources."));
    const data = await response.json();
    sources.push(...(data.member || data["hydra:member"] || (Array.isArray(data) ? data : [])));
    const next = data.view?.next || data["hydra:view"]?.["hydra:next"];
    if (!next) return sources;
    const nextPage = Number(new URL(next, url).searchParams.get("page"));
    if (!Number.isSafeInteger(nextPage) || nextPage <= page) throw new Error("Pagination des sources incohérente.");
    page = nextPage;
  }
}
