export function decodeHtml(input: string): string {
  return input
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, value: string) => {
      const cp = Number(/^x/i.test(value) ? "0" + value : value);
      if (!Number.isInteger(cp) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return "";
      return cp === 0xa0 ? " " : String.fromCodePoint(cp);
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripTags(html: string): string {
  return decodeHtml(html.replace(/<[^>]+>/g, " "));
}
