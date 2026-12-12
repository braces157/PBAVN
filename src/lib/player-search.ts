/**
 * Canonical player-name normalization and alias matching shared across
 * Global Search, Schedule, Rankings, Player Directory, Compare, and Brackets.
 *
 * Pure utility module with zero server/domain dependencies so both server
 * loaders and client UI primitives (including DataTable) can import it.
 */

const ROMANIZATION_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/yeo/g, "yu"],
  [/eo/g, "u"],
  [/ae/g, "e"],
  [/oe/g, "we"],
  [/oo/g, "u"],
  [/ee/g, "i"],
  [/([a-z])ah\b/g, "$1a"],
  [/\bah\b/g, "a"],
  [/([a-z])uh\b/g, "$1u"],
  [/\buh\b/g, "u"],
  [/\bjeong/g, "jung"],
  [/\bhyeon/g, "hyun"],
  [/\bseong/g, "sung"],
  [/\byeong/g, "young"],
  [/\bmyeong/g, "myung"],
  [/\bgyeong/g, "kyung"],
];

/** Fold accents, Turkish dotless i, Vietnamese đ, hyphens, and punctuation to clean space-separated ASCII/Hangul. */
export function foldSearchText(value: string): string {
  return value
    .replace(/[đĐ]/g, "d")
    .replace(/[ıİ]/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

/** Compact alphanumeric + Hangul form ignoring spaces, hyphens, and punctuation. */
export function squeezeSearchText(value: string): string {
  return foldSearchText(value).replace(/\s+/g, "");
}

/** Tokenize folded search text on whitespace. */
export function tokenizeSearchText(value: string): string[] {
  const folded = foldSearchText(value);
  return folded ? folded.split(" ") : [];
}

/**
 * Secondary phonetic-light fold for common Korean romanization variants
 * (e.g. `Jin-ah Kim` / `Jina Kim` / `Kim Jin-a`, `Park Jeong-hyeon` / `Park Jung-hyun`).
 */
export function foldRomanization(value: string): string {
  let out = foldSearchText(value);
  for (const [pattern, replacement] of ROMANIZATION_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Generate initials-based display aliases for a full Latin name:
 * e.g. `"Si-yoon JU"` -> `["SY Ju"]`, `"Duc-Anh-Chien NGUYEN"` -> `["DAC Nguyen"]`,
 * `"Semih SAYGINER"` -> `["S Sayginer", "Sayginer"]`.
 */
export function deriveDisplayAliases(name: string): string[] {
  const tokens = tokenizeSearchText(name);
  if (tokens.length < 2 || tokens.some((t) => /[가-힣]/.test(t))) return [];
  const surname = tokens[tokens.length - 1];
  const given = tokens.slice(0, -1);
  const out = new Set<string>();
  const initials = given.map((g) => g[0] ?? "").join("");
  if (initials.length >= 1 && initials.length <= 4) {
    out.add(`${initials} ${surname}`);
  }
  // Also support surname-first Hangul-order inputs like "Kim Jin-a" -> "JA Kim"
  const firstInitials = tokens.slice(1).map((g) => g[0] ?? "").join("");
  if (firstInitials.length >= 2 && firstInitials.length <= 4) {
    out.add(`${firstInitials} ${tokens[0]}`);
  }
  return [...out];
}

function tokenMatches(qToken: string, candidateTokens: string[]): boolean {
  return candidateTokens.some(
    (ct) => ct === qToken || ct.startsWith(qToken) || (qToken.length >= 3 && ct.includes(qToken)),
  );
}

/**
 * True when a compact initial query like `"sy ju"` or `"dac nguyen"` matches
 * full tokens `["si", "yoon", "ju"]` or vice-versa (`"si yoon ju"` vs `["sy", "ju"]`).
 */
function matchesInitialForm(qTokens: string[], cTokens: string[]): boolean {
  if (qTokens.length < 2 || cTokens.length < 2) return false;
  // Case 1: query is compact initials + surname ("sy ju" -> ["si", "yoon", "ju"])
  if (qTokens.length === 2 && cTokens.length >= 3) {
    const [qInit, qSur] = qTokens;
    const cSur = cTokens[cTokens.length - 1];
    const cGivenInit = cTokens.slice(0, -1).map((t) => t[0] ?? "").join("");
    if ((cSur === qSur || cSur.startsWith(qSur)) && cGivenInit === qInit) return true;
  }
  // Case 2: candidate is compact initials + surname ("sy ju"), query is full ("si yoon ju")
  if (cTokens.length === 2 && qTokens.length >= 3) {
    const [cInit, cSur] = cTokens;
    const qSur = qTokens[qTokens.length - 1];
    const qGivenInit = qTokens.slice(0, -1).map((t) => t[0] ?? "").join("");
    if ((qSur === cSur || qSur.startsWith(cSur)) && qGivenInit === cInit) return true;
  }
  // Case 3: candidate is single surname ("sayginer") and query ends with that surname ("semih sayginer")
  // Handled only via canonical alias enrichment to avoid false positives on common surnames like "kim".
  return false;
}

function singleCandidateMatches(
  qFolded: string,
  qSqueezed: string,
  qTokens: string[],
  qRomTokens: string[],
  qRomSqueezed: string,
  candidate: string,
): boolean {
  const cFolded = foldSearchText(candidate);
  if (!cFolded) return false;
  if (cFolded.includes(qFolded)) return true;

  const cSqueezed = cFolded.replace(/\s+/g, "");
  if (qSqueezed.length >= 2 && cSqueezed.includes(qSqueezed)) return true;

  const cTokens = cFolded.split(" ");
  if (qTokens.length >= 2 && qTokens.every((qt) => tokenMatches(qt, cTokens))) return true;
  if (matchesInitialForm(qTokens, cTokens)) return true;

  // Romanization-tolerant fallback for multi-token or >=4-char Latin queries
  if (qSqueezed.length >= 4 && !/[가-힣]/.test(qSqueezed)) {
    const cRom = foldRomanization(candidate);
    const cRomSqueezed = cRom.replace(/\s+/g, "");
    if (qRomSqueezed.length >= 4 && cRomSqueezed.includes(qRomSqueezed)) return true;
    const cRomTokens = cRom ? cRom.split(" ") : [];
    if (qRomTokens.length >= 2 && qRomTokens.every((qt) => tokenMatches(qt, cRomTokens))) return true;
  }
  return false;
}

/**
 * Canonical player search predicate.
 * Matches folded substrings, hyphen/punctuation-insensitive squeezed forms,
 * order-independent multi-token queries, initial abbreviations, and Korean romanization variants.
 */
export function matchesPlayerQuery(
  query: string,
  candidates: ReadonlyArray<string | null | undefined>,
  extraText?: string,
): boolean {
  const qFolded = foldSearchText(query);
  if (!qFolded) return true;
  const qSqueezed = qFolded.replace(/\s+/g, "");
  const qTokens = qFolded.split(" ");
  const qRom = foldRomanization(query);
  const qRomTokens = qRom ? qRom.split(" ") : [];
  const qRomSqueezed = qRom.replace(/\s+/g, "");

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (singleCandidateMatches(qFolded, qSqueezed, qTokens, qRomTokens, qRomSqueezed, candidate)) {
      return true;
    }
  }
  if (extraText) {
    const extraFolded = foldSearchText(extraText);
    if (extraFolded.includes(qFolded)) return true;
    if (qSqueezed.length >= 2 && extraFolded.replace(/\s+/g, "").includes(qSqueezed)) return true;
  }
  return false;
}

/**
 * Score a candidate player record for ranked autocomplete (Global Search, Compare).
 * Returns 0 when the record does not match the query.
 */
export function scorePlayerMatch(
  query: string,
  fields: { en: string; ko?: string; nick?: string; code?: string; aliases?: string[] },
): number {
  const needle = squeezeSearchText(query);
  const isHangul = /[가-힣]/.test(needle);
  if (needle.length < (isHangul ? 1 : 2)) return 0;

  const qTokens = tokenizeSearchText(query);
  const en = squeezeSearchText(fields.en);
  const ko = squeezeSearchText(fields.ko ?? "");
  const nick = squeezeSearchText(fields.nick ?? "");
  const code = squeezeSearchText(fields.code ?? "");
  const enTokens = tokenizeSearchText(fields.en);
  const family = enTokens[enTokens.length - 1] ?? "";
  const allTokens = tokenizeSearchText([fields.en, fields.nick ?? "", fields.ko ?? "", ...(fields.aliases ?? [])].join(" "));

  if (ko && ko === needle) return 140;
  if (en === needle) return 135;
  if (family === needle) return 122;
  if (ko && ko.startsWith(needle)) return 115;
  if (family && family.startsWith(needle)) return 110;
  if (en.startsWith(needle) || (nick && nick.startsWith(needle))) return 96;
  if (qTokens.length >= 2 && qTokens.every((qt) => tokenMatches(qt, allTokens))) return 92;
  if (matchesInitialForm(qTokens, enTokens)) return 90;
  if (en.includes(needle) || (ko && ko.includes(needle)) || (nick && nick.includes(needle))) return 65;

  // Check explicit aliases & romanization variants
  if (
    matchesPlayerQuery(query, [fields.en, fields.ko, fields.nick, ...(fields.aliases ?? [])])
  ) {
    return 78;
  }
  if (code && code.startsWith(needle)) return 45;
  return 0;
}
