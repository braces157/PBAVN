const NEWS_NAME_REPLACEMENTS: [RegExp, string][] = [
  [/\bKim\s+Jin-?ah\b/gi, "Kim Jin-a"],
  [/\bKim\s+Jina\b/gi, "Kim Jin-a"],
  [/\bJin-?ah\s+Kim\b/gi, "Jin-a Kim"],
  [/\bPark\s+Jung-?hyun\b/gi, "Park Jeong-hyun"],
  [/\bPark\s+Jeong-?hyeon\b/gi, "Park Jeong-hyun"],
  [/\bPark\s+Jung-?hyeon\b/gi, "Park Jeong-hyun"],
  [/\bKim\s+Ga-?yeong\b/gi, "Kim Ga-young"],
  [/\bKim\s+Gayoung\b/gi, "Kim Ga-young"],
  [/\bKang\s+Dong-?gung\b/gi, "Kang Dong-koong"],
  [/\b(?:Srong|Thong|Slong)\s+Piavib?\b/gi, "Sruong Pheavy"],
  [/\b(?:Srong|Slong)\s+Pheavy\b/gi, "Sruong Pheavy"],
  [/\bChoi\s+Seong-?won\b/gi, "Choi Sung-won"],
  [/\bLim\s+Jung-?sook\b/gi, "Im Jung-suk"],
  [/\bIm\s+Jeong-?suk\b/gi, "Im Jung-suk"],
  [/\bHaram\s+(LPBA|PBA)\b/g, "Harim $1"],
  [/\bSigner\s+Martinez\b/g, "Sayginer and Martinez"],
];

const LPBA_CONTEXT_RE =
  /\blpba\b|여자부|여자\s*프로당구|여제|여왕|women['’]s\s+(?:tour|division|final|semifinal|quarterfinal|title|championship)/i;
const JOINT_PBA_LPBA_RE = /\bpba\s*[-–·/]\s*lpba\b/i;
const LPBA_SPECIFIC_EVENT_RE =
  /\blpba\s+(?:final|semifinal|quarterfinal|round|stage|tour|championship|title|queen|winner|runner-up|champion|match|bracket)\b/i;
const FEMININE_TOURNAMENT_RE = /\b(?:her|she)\b/i;
const TOURNAMENT_STAGE_RE =
  /\b(?:final|semifinal|quarterfinal|title|victory|win|champ|champion|defeat|beat|advance|advances|trophy)\b/i;

function applyNewsNameRulesToText(text: string): string {
  let out = text;
  for (const [pattern, replacement] of NEWS_NAME_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Unify common machine-translation player name variants across headlines,
 * summaries, and CMS HTML (never mutating HTML tag attributes).
 */
export function normalizeNewsPlayerNames(input: string): string {
  if (!input) return input;
  if (!input.includes("<")) return applyNewsNameRulesToText(input);
  return input
    .split(/(<[^>]+>)/)
    .map((part) => (part.startsWith("<") ? part : applyNewsNameRulesToText(part)))
    .join("");
}

function foldNewsRomanization(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/jeong/g, "jung")
    .replace(/yeong/g, "young")
    .replace(/seong/g, "sung")
    .replace(/hyeon/g, "hyun")
    .replace(/gyeong/g, "kyung")
    .replace(/([a-z])ah\b/g, "$1a")
    .replace(/\bah\b/g, "a")
    .replace(/[^a-z0-9\uac00-\ud7a3]+/g, "");
}

function foldedTokens(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\uac00-\ud7a3]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((token) => foldNewsRomanization(token))
    .filter((token) => token.length > 1);
}

/**
 * Harmonize romanized Korean player names in translated body HTML to match the
 * spelling already established in the article headline (e.g. Kim Jin-a vs Kim Jin-ah).
 */
export function harmonizeBodyNamesWithHeadline(headline: string, bodyHtml: string): string {
  const cleanHead = normalizeNewsPlayerNames(headline);
  const cleanBody = normalizeNewsPlayerNames(bodyHtml);
  if (!cleanHead || !cleanBody) return cleanBody;

  const canonicalByFold = new Map<string, string>();
  const nameRe = /\b([A-Z][a-z]{1,8})\s+([A-Z][a-z]+-[A-Za-z]+)\b/g;
  let match: RegExpExecArray | null;
  while ((match = nameRe.exec(cleanHead)) !== null) {
    const full = match[0];
    const key = `${match[1].toLowerCase()} ${foldNewsRomanization(match[2])}`;
    if (!canonicalByFold.has(key)) {
      canonicalByFold.set(key, full);
    }
  }
  if (canonicalByFold.size === 0) return cleanBody;

  const replaceInText = (segment: string) =>
    segment.replace(/\b([A-Z][a-z]{1,8})\s+([A-Z][a-z]+-[A-Za-z]+)\b/g, (whole, sur: string, given: string) => {
      const key = `${sur.toLowerCase()} ${foldNewsRomanization(given)}`;
      return canonicalByFold.get(key) ?? whole;
    });

  if (!cleanBody.includes("<")) return replaceInText(cleanBody);
  return cleanBody
    .split(/(<[^>]+>)/)
    .map((part) => (part.startsWith("<") ? part : replaceInText(part)))
    .join("");
}

function isNearDuplicateOfHeadline(candidate: string, headline: string, threshold = 0.65): boolean {
  const headTokens = foldedTokens(headline);
  const candTokens = foldedTokens(candidate);
  if (headTokens.length < 4 || candTokens.length < 4) return false;
  const headSet = new Set(headTokens);
  let shared = 0;
  for (const token of candTokens) {
    if (headSet.has(token)) shared += 1;
  }
  const ratio = shared / Math.min(headTokens.length, candTokens.length);
  return ratio >= threshold;
}

function decodeSimpleEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&hellip;/gi, "...");
}

/**
 * Strip a redundant opening paragraph/heading in CMS HTML when it repeats the
 * translated article headline verbatim or near-verbatim.
 */
export function dedupeLeadingBodyHeadline(html: string, headline: string): string {
  if (!html || !headline) return html;
  const leadingBlockRe =
    /^((?:\s|<p[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>|<br\s*\/?>)*)(<(p|div|h[1-4])\b[^>]*>([\s\S]*?)<\/\3>)/i;
  const match = html.match(leadingBlockRe);
  if (!match) return html;

  const innerHtml = match[4] ?? "";
  if (/<img\b/i.test(innerHtml)) return html;

  const plain = decodeSimpleEntities(innerHtml.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  if (!plain || plain.length > 320) return html;

  if (isNearDuplicateOfHeadline(plain, headline, 0.65)) {
    return html.slice(match[0].length).replace(/^(?:\s|<br\s*\/?>)+/i, "");
  }
  return html;
}

/**
 * Suppress card summaries that merely repeat the article headline.
 */
export function dedupeSummaryHeadline(summary: string, headline: string): string {
  const cleanSummary = normalizeNewsPlayerNames(summary).replace(/\s+/g, " ").trim();
  const cleanHeadline = normalizeNewsPlayerNames(headline).replace(/\s+/g, " ").trim();
  if (!cleanSummary || !cleanHeadline) return cleanSummary;
  if (isNearDuplicateOfHeadline(cleanSummary, cleanHeadline, 0.7)) {
    return "";
  }
  return cleanSummary;
}

export function detectNewsCategory(title: string, context?: string): { label: string; cls: string } {
  const titleLower = title.toLowerCase();
  const contextLower = (context ?? "").toLowerCase();
  const combined = contextLower ? `${titleLower}\n${contextLower}` : titleLower;

  if (titleLower.includes("팀리그") || titleLower.includes("team league")) {
    return { label: "Team League", cls: "t-team" };
  }
  if (titleLower.includes("드림") || /\bdream\s*tour\b/i.test(titleLower)) {
    return { label: "Dream Tour", cls: "t-dream" };
  }
  if (titleLower.includes("lpba") && !JOINT_PBA_LPBA_RE.test(titleLower)) {
    return { label: "LPBA", cls: "t-lpba" };
  }

  // When the headline omits the circuit acronym (common on Korean press releases),
  // inspect body/summary/Korean context and women's tournament cues.
  if (!JOINT_PBA_LPBA_RE.test(titleLower)) {
    if (
      LPBA_SPECIFIC_EVENT_RE.test(combined) ||
      (LPBA_CONTEXT_RE.test(combined) && !JOINT_PBA_LPBA_RE.test(combined)) ||
      (FEMININE_TOURNAMENT_RE.test(titleLower) && TOURNAMENT_STAGE_RE.test(titleLower))
    ) {
      return { label: "LPBA", cls: "t-lpba" };
    }
    if (contextLower && (contextLower.includes("팀리그") || contextLower.includes("team league"))) {
      return { label: "Team League", cls: "t-team" };
    }
  }

  if (titleLower.includes("dream")) {
    return { label: "Dream Tour", cls: "t-dream" };
  }
  return { label: "PBA", cls: "t-pba" };
}

export function splitNewsHeadline(
  rawTitle: string,
  context?: string,
): {
  tag: { label: string; cls: string };
  kicker: string | null;
  headline: string;
} {
  const normalized = normalizeNewsPlayerNames(rawTitle).replace(/\s+/g, " ").trim();
  const tag = detectNewsCategory(normalized, context);
  const bracketMatch = normalized.match(/^\[([^\]]+)\]\s*(.+)$/);
  if (bracketMatch) {
    const bracket = bracketMatch[1].trim();
    const rest = bracketMatch[2].trim();
    return {
      tag,
      kicker: bracket || null,
      headline: rest || normalized,
    };
  }
  return { tag, kicker: null, headline: normalized };
}
