import sanitizeHtml from "sanitize-html";
import { safeHttpUrl, sanitizeRssDescription } from "./rss-content.mjs";

const BLOCKS = new Set(["p", "div", "br", "li", "blockquote", "pre", "h2", "h3", "h4", "hr"]);

// Work only on sanitized RSS content. Separate the illustration from the text
// so neither images nor interactive content have to be cropped by CSS.
export function rssPreview(description, articleUrl, limit = 400) {
  const text = [];
  let image = null;
  sanitizeHtml(sanitizeRssDescription(description, articleUrl), {
    allowedTags: [],
    allowedAttributes: {},
    onOpenTag(tag, attributes) {
      if (BLOCKS.has(tag)) text.push(" ");
      if (tag === "img" && !image) {
        const src = safeHttpUrl(attributes.src);
        if (src) image = { src, alt: attributes.alt || "" };
      }
    },
    textFilter(escapedText) {
      text.push(escapedText);
      return escapedText;
    },
  });
  // Tokenize already-escaped text, preserving entities and Unicode characters.
  // This regex only truncates text; sanitize-html performs all HTML filtering.
  const tokens = text.join("").replace(/\s+/g, " ").trim().match(/&(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);|[\s\S]/giu) || [];
  const truncated = tokens.length > limit;
  let excerpt = tokens.slice(0, limit).join("");
  if (truncated) {
    const lastSpace = excerpt.lastIndexOf(" ");
    if (lastSpace > excerpt.length * 0.75) excerpt = excerpt.slice(0, lastSpace);
    excerpt = excerpt.trimEnd() + "…";
  }
  return { image, excerpt };
}
