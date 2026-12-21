const HANGUL_RE = /[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/;

export function hasKorean(text: string | null | undefined): boolean {
  return Boolean(text && HANGUL_RE.test(text));
}

export function validEnglish(out: string | null | undefined): string | null {
  if (!out) return null;
  const trimmed = out.trim();
  if (!trimmed || hasKorean(trimmed)) return null;
  return out;
}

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

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Split HTML into raw tags and text nodes while respecting single- and
 * double-quoted attribute values so `>` inside attributes is never treated as a
 * tag terminator.
 */
function tokenizeHtml(html: string): { isTag: boolean; value: string }[] {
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

/** Translate only text nodes and escape provider output before inserting it. */
export async function translateHtmlNodes(
  html: string,
  translateMany: (texts: string[]) => Promise<string[]>,
): Promise<string> {
  const tokens = tokenizeHtml(html);
  const segments = [];
  for (const token of tokens) {
    if (token.isTag) continue;
    const text = decodeHtmlEntities(token.value);
    if (!hasKorean(text)) continue;
    segments.push({
      token,
      core: text.trim(),
      leading: text.match(/^\s*/)?.[0] ?? "",
      trailing: text.match(/\s*$/)?.[0] ?? "",
    });
  }
  if (!segments.length) return html;

  const translated = await translateMany(segments.map(segment => segment.core));
  // Keep partially translated HTML out of the persistent cache.
  if (translated.length !== segments.length || translated.some(hasKorean)) {
    throw new Error("TRANSLATE_INCOMPLETE");
  }
  segments.forEach(({ token, leading, trailing }, index) => {
    token.value = escapeHtmlText(leading + translated[index] + trailing);
  });
  return tokens.map(token => token.value).join("");
}
