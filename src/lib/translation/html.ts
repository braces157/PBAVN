function safeFromCodePoint(raw: string, radix: number, fallback: string): string {
  const code = Number.parseInt(raw, radix);
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return fallback;
  return String.fromCodePoint(code);
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (m, digits: string) => safeFromCodePoint(digits, 10, m))
    .replace(/&#x([0-9a-f]+);/gi, (m, hex: string) => safeFromCodePoint(hex, 16, m));
}

export function escapeHtmlText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Split HTML into raw tags and text nodes while respecting single- and
 * double-quoted attribute values so `>` inside attributes is never treated as a
 * tag terminator.
 */
export function tokenizeHtml(html: string): { isTag: boolean; value: string }[] {
  const tokens: { isTag: boolean; value: string }[] = [];
  let i = 0;
  let textStart = 0;

  while (i < html.length) {
    if (html[i] === "<") {
      if (i > textStart) {
        tokens.push({ isTag: false, value: html.slice(textStart, i) });
      }
      if (html.startsWith("<!--", i)) {
        const end = html.indexOf("-->", i + 4);
        const next = end < 0 ? html.length : end + 3;
        tokens.push({ isTag: true, value: html.slice(i, next) });
        i = textStart = next;
        continue;
      }
      let j = i + 1;
      let quote: string | null = null;
      while (j < html.length) {
        const ch = html[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ isTag: true, value: html.slice(i, j) });
      i = j;
      textStart = j;
    } else {
      i += 1;
    }
  }

  if (textStart < html.length) {
    tokens.push({ isTag: false, value: html.slice(textStart) });
  }
  return tokens;
}

export function mapTextNodes(html: string, transform: (value: string) => string): string {
  if (!html.includes("<")) return transform(html);
  return tokenizeHtml(html).map(token => token.isTag ? token.value : transform(token.value)).join("");
}
