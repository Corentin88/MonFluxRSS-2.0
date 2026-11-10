import sanitizeHtml from "sanitize-html";

// Only navigation/image URLs are accepted here; RSS HTML never controls a scheme.
export function safeHttpUrl(value, baseUrl) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const base = baseUrl ? safeHttpUrl(baseUrl) : undefined;
    const url = new URL(value, base || undefined);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

export function youtubeEmbedUrl(value) {
  const safeUrl = safeHttpUrl(value);
  if (!safeUrl) return null;
  const url = new URL(safeUrl);
  let id;
  if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (url.pathname.startsWith("/shorts/")) id = url.pathname.split("/")[2];
  } else if (url.hostname === "youtu.be") {
    id = url.pathname.slice(1);
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id || "")
    ? `https://www.youtube.com/embed/${id}`
    : null;
}

export function sanitizeRssDescription(html, articleUrl) {
  if (typeof html !== "string") return "";
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "strong", "b", "em", "i", "ul", "ol", "li", "a",
      "blockquote", "code", "pre", "h2", "h3", "h4", "hr", "img", "div", "span",
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "loading", "decoding", "referrerpolicy"],
    },
    allowedSchemes: ["http", "https"],
    allowProtocolRelative: false,
    parseStyleAttributes: false,
    nonTextTags: [
      "script", "style", "textarea", "option", "iframe", "object", "embed",
      "svg", "math", "template", "noscript",
    ],
    transformTags: {
      a: (tagName, attributes) => {
        const href = safeHttpUrl(attributes.href, articleUrl);
        return {
          tagName,
          attribs: {
            ...(href ? { href, target: "_blank", rel: "noopener noreferrer nofollow" } : {}),
            ...(attributes.title ? { title: attributes.title } : {}),
          },
        };
      },
      img: (tagName, attributes) => {
        const src = safeHttpUrl(attributes.src, articleUrl);
        return {
          tagName,
          attribs: {
            ...(src ? { src } : {}),
            ...(attributes.alt ? { alt: attributes.alt } : {}),
            ...(attributes.title ? { title: attributes.title } : {}),
            loading: "lazy",
            decoding: "async",
            referrerpolicy: "no-referrer",
          },
        };
      },
    },
    exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
  });
}
