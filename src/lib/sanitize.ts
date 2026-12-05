import sanitizeHtml from "sanitize-html";

/**
 * The press room stores article bodies as CMS HTML. We parse and rebuild them
 * with a strict allowlist (htmlparser2 via `sanitize-html`), rewrite relative
 * asset paths to the association's media origin, and force outbound links to
 * open safely.
 */

const ASSET_HOST = "https://pbatour.org";
const PBATOUR_HTTP_ORIGIN = /^http:\/\/(?:www\.)?pbatour\.org(?=\/|$)/i;
const PROXYABLE_UPLOAD =
  /^https:\/\/(?:www\.)?pbatour\.org\/resources\/upload\/((?:tournament|board|sponsor|team|banner|media)\/[\w./-]+\.(?:png|jpe?g|webp|gif))$/i;
const PROXYABLE_PLAYER =
  /^https:\/\/(?:www\.)?pbatour\.org\/resources\/upload\/(players\/[\w-]+\/(?:small|big)\/[\w.-]+\.(?:png|jpe?g|webp|gif))$/i;

function upgradePbaOrigin(value: string): string {
  return value.replace(PBATOUR_HTTP_ORIGIN, ASSET_HOST);
}

function toAbsoluteAsset(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith("/api/photo?")) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return `${ASSET_HOST}${trimmed}`;
  }
  return upgradePbaOrigin(trimmed);
}

function hasUnsafeSegments(path: string): boolean {
  if (path.includes("\\") || path.includes("//")) return true;
  return path.split("/").some((segment) => segment === "." || segment === "..");
}

function toProxiedImage(url: string): string {
  const upgraded = upgradePbaOrigin(url);
  if (upgraded.startsWith("/api/photo?")) return upgraded;
  // Strip harmless query/hash tokens when checking proxyable upload paths,
  // while keeping original upgraded URL if anything fails validation.
  const withoutQuery = upgraded.split(/[?#]/)[0];
  if (/%2e|%2f|%5c/i.test(withoutQuery)) return upgraded;

  let candidate = withoutQuery;
  if (candidate.includes("%")) {
    try {
      candidate = decodeURIComponent(candidate);
    } catch {
      return upgraded;
    }
  }

  const match = candidate.match(PROXYABLE_UPLOAD) ?? candidate.match(PROXYABLE_PLAYER);
  if (!match) return upgraded;
  const rel = `/${match[1]}`;
  if (hasUnsafeSegments(rel)) return upgraded;
  return `/api/photo?src=${encodeURIComponent(rel)}&w=1200`;
}

export function sanitizeCmsHtml(input: string | null | undefined): string {
  if (!input) return "";

  const cleaned = sanitizeHtml(input, {
    allowedTags: [
      "p",
      "br",
      "hr",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "ul",
      "ol",
      "li",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "sub",
      "sup",
      "span",
      "div",
      "figure",
      "figcaption",
      "img",
      "a",
      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "th",
      "td",
      "caption",
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https"],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    nonTextTags: ["style", "script", "textarea", "option", "noscript", "iframe", "object", "embed", "svg", "math", "template"],
    transformTags: {
      a: (_tagName, attribs) => {
        const href = attribs.href ? toAbsoluteAsset(attribs.href) : "";
        return {
          tagName: "a",
          attribs: {
            ...(href ? { href } : {}),
            ...(attribs.title ? { title: attribs.title } : {}),
            target: "_blank",
            rel: "noreferrer noopener",
          },
        };
      },
      img: (_tagName, attribs) => {
        const absolute = attribs.src ? toAbsoluteAsset(attribs.src) : "";
        const src = absolute ? toProxiedImage(absolute) : "";
        return {
          tagName: "img",
          attribs: {
            ...(src ? { src } : {}),
            alt: attribs.alt ?? "",
            ...(attribs.title ? { title: attribs.title } : {}),
            loading: "lazy",
          },
        };
      },
    },
    exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
  });

  // Drop empty spacer paragraphs (`<p>&nbsp;</p>`) after allowlist filtering.
  return cleaned.replace(/<p\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/p>/gi, "").trim();
}

/** Plain-text length, used to decide whether a body is worth rendering. */
export function htmlTextLength(html: string | null | undefined): number {
  if (!html) return 0;
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().length;
}

function normalizedImageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/photo?")) {
    try {
      const parsed = new URL(trimmed, "https://pba.local");
      const src = parsed.searchParams.get("src");
      if (src) return src.replace(/^\/resources\/upload/, "").toLowerCase();
    } catch {
      return null;
    }
  }
  try {
    const parsed = new URL(trimmed, "https://pbatour.org");
    return parsed.pathname.replace(/^\/resources\/upload/, "").toLowerCase();
  } catch {
    return trimmed.split(/[?#]/)[0].toLowerCase();
  }
}

/**
 * Strip the leading inline CMS image when it repeats the article hero image
 * verbatim at the top of the body, preventing double-hero rendering.
 */
export function dedupeLeadingBodyImage(bodyHtml: string, heroImage: string | null): string {
  const heroKey = normalizedImageKey(heroImage);
  if (!heroKey || !bodyHtml) return bodyHtml;

  const imgMatch = /<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*\/?>/i.exec(bodyHtml);
  if (!imgMatch || imgMatch.index === undefined) return bodyHtml;

  const leadingText = bodyHtml
    .slice(0, imgMatch.index)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (leadingText.length > 120) return bodyHtml;

  const inlineKey = normalizedImageKey(imgMatch[1]);
  if (!inlineKey) return bodyHtml;
  const heroFile = heroKey.split("/").pop();
  const inlineFile = inlineKey.split("/").pop();
  const isSame =
    inlineKey === heroKey ||
    (Boolean(heroFile) && Boolean(inlineFile) && heroFile === inlineFile);
  if (!isSame) return bodyHtml;

  const stripped =
    bodyHtml.slice(0, imgMatch.index) + bodyHtml.slice(imgMatch.index + imgMatch[0].length);
  return stripped
    .replace(/<figure\b[^>]*>\s*<\/figure>/gi, "")
    .replace(/<p\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/p>/gi, "")
    .trim();
}
