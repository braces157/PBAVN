/**
 * Pure parser for the official UMB WorldPlayers ranking HTML
 * (`https://www.umb-carom.org/ranking`).
 * Zero runtime/Node/Next/transport imports.
 */

import type { UmbRankingRow, UmbRankingsData } from "./types";

const UMB_ORIGIN = "https://www.umb-carom.org";

function decodeHtml(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? (cp === 0xa0 ? " " : String.fromCodePoint(cp)) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? (cp === 0xa0 ? " " : String.fromCodePoint(cp)) : "";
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

function stripTags(html: string): string {
  return decodeHtml(html.replace(/<[^>]+>/g, " "));
}

function resolveHttpsPdfUrl(rawHref: string): string | null {
  const href = decodeHtml(rawHref).trim();
  if (!href) return null;
  let candidate: string;
  if (href.startsWith("/") && !href.startsWith("//")) {
    candidate = `${UMB_ORIGIN}${href}`;
  } else if (/^https:\/\//i.test(href)) {
    candidate = href;
  } else {
    return null;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" || !parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractEditionLabel(html: string): string {
  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let h2Match: RegExpExecArray | null;
  while ((h2Match = h2Re.exec(html)) !== null) {
    const text = stripTags(h2Match[1]);
    if (/Edition/i.test(text)) return text;
  }
  const selector = html.match(
    /<select\b[^>]*id=["']ranking-date-selector["'][^>]*>([\s\S]*?)<\/select>/i,
  );
  if (selector) {
    const selectedInSelector = selector[1].match(
      /<option\b[^>]*\bselected\b[^>]*>([\s\S]*?)<\/option>/i,
    );
    if (selectedInSelector) {
      const text = stripTags(selectedInSelector[1]);
      if (text) return text;
    }
  }
  const optionRe = /<option\b[^>]*\bselected\b[^>]*>([\s\S]*?)<\/option>/gi;
  let optMatch: RegExpExecArray | null;
  while ((optMatch = optionRe.exec(html)) !== null) {
    const text = stripTags(optMatch[1]);
    if (/Edition/i.test(text)) return text;
  }
  const fallback = html.match(/WorldPlayers\s*-\s*Edition\s+\d+\/\d+\s*\([^)]+\)/i);
  return fallback ? decodeHtml(fallback[0]) : "";
}

function extractPdfUrl(html: string): string | null {
  const pdfLink = html.match(/<a\b[^>]*href=["']([^"']*\.pdf(?:\?[^"']*)?)["'][^>]*>/i);
  return pdfLink ? resolveHttpsPdfUrl(pdfLink[1]) : null;
}

function extractPlayerName(cellHtml: string): string {
  // The first <span> holds the player name; a trailing <span title="Suspended"> may hold a warning icon.
  const firstSpan = cellHtml.match(/<span\b[^>]*>([\s\S]*?)<\/span>/i);
  const raw = firstSpan ? stripTags(firstSpan[1]) : stripTags(cellHtml);
  return raw.replace(/\u26A0\uFE0F?/g, "").replace(/\s+/g, " ").trim();
}

export function parseUmbRankings(html: string): Omit<UmbRankingsData, "reachable"> {
  if (!html) {
    return { editionLabel: "", pdfUrl: null, rows: [] };
  }

  const editionLabel = extractEditionLabel(html);
  const pdfUrl = extractPdfUrl(html);

  const tbodyMatch = html.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
  const body = tbodyMatch ? tbodyMatch[1] : html;

  const rows: UmbRankingRow[] = [];
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;

  while ((trMatch = trRe.exec(body)) !== null) {
    const rowHtml = trMatch[1];
    const cells: string[] = [];
    const tdRe = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRe.exec(rowHtml)) !== null) {
      cells.push(tdMatch[1]);
    }
    if (cells.length < 4) continue;

    const pos = Number.parseInt(stripTags(cells[0]).replace(/[^0-9]/g, ""), 10);
    const name = extractPlayerName(cells[1]);
    const federation = stripTags(cells[2]).toUpperCase();
    const pointsText = stripTags(cells[3]).replace(/,/g, "");
    const points = Number.parseInt(pointsText, 10);

    if (!Number.isFinite(pos) || pos <= 0 || !name || !Number.isFinite(points)) continue;

    rows.push({ pos, name, federation, points });
  }

  return { editionLabel, pdfUrl, rows };
}
