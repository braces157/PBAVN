/**
 * Pure name-normalization and cross-tour identity bridge between
 * PBA (`First LAST` + Hangul), SOOP (`nameEn`, `nameKo`, ISO-3),
 * and UMB (`LAST First`, ISO-2).
 */

import playerCodesJson from "../pba/data/player-codes.json" with { type: "json" };
import playerNamesJson from "../pba/data/player-names.json" with { type: "json" };

const HANGUL_RE = /[\uac00-\ud7a3]/;

const SPECIAL_LATIN_MAP: Record<string, string> = {
  "\u0131": "i", // Turkish dotless ı
  "\u0130": "i", // Turkish dotted İ
  "\u0111": "d", // Vietnamese đ
  "\u0110": "d", // Vietnamese Đ
  "\u0142": "l", // Polish ł
  "\u0141": "l", // Polish Ł
  "\u00f8": "o", // Danish/Norwegian ø
  "\u00d8": "o", // Danish/Norwegian Ø
  "\u00df": "ss", // German ß
  "\u00e6": "ae", // æ
  "\u00c6": "ae", // Æ
  "\u0153": "oe", // œ
  "\u0152": "oe", // Œ
};

const SPECIAL_LATIN_RE = /[\u0131\u0130\u0111\u0110\u0142\u0141\u00f8\u00d8\u00df\u00e6\u00c6\u0153\u0152]/g;

const ISO2_BY_COUNTRY: Record<string, string> = {
  KOR: "KR",
  KR: "KR",
  KOREA: "KR",
  "SOUTH KOREA": "KR",
  "REPUBLIC OF KOREA": "KR",
  VIE: "VN",
  VNM: "VN",
  VN: "VN",
  VIETNAM: "VN",
  BEL: "BE",
  BE: "BE",
  BELGIUM: "BE",
  ESP: "ES",
  ES: "ES",
  SPAIN: "ES",
  TUR: "TR",
  TR: "TR",
  TURKEY: "TR",
  TURKIYE: "TR",
  NED: "NL",
  NLD: "NL",
  NL: "NL",
  NETHERLANDS: "NL",
  EGY: "EG",
  EG: "EG",
  EGYPT: "EG",
  ITA: "IT",
  IT: "IT",
  ITALY: "IT",
  FRA: "FR",
  FR: "FR",
  FRANCE: "FR",
  GER: "DE",
  DEU: "DE",
  DE: "DE",
  GERMANY: "DE",
  JPN: "JP",
  JP: "JP",
  JAPAN: "JP",
  USA: "US",
  US: "US",
  "UNITED STATES": "US",
  COL: "CO",
  CO: "CO",
  COLOMBIA: "CO",
  GRE: "GR",
  GRC: "GR",
  GR: "GR",
  GREECE: "GR",
  DEN: "DK",
  DNK: "DK",
  DK: "DK",
  DENMARK: "DK",
  SWE: "SE",
  SE: "SE",
  SWEDEN: "SE",
  AUT: "AT",
  AT: "AT",
  AUSTRIA: "AT",
  SUI: "CH",
  CHE: "CH",
  CH: "CH",
  SWITZERLAND: "CH",
  POR: "PT",
  PRT: "PT",
  PT: "PT",
  PORTUGAL: "PT",
  MEX: "MX",
  MX: "MX",
  MEXICO: "MX",
  PER: "PE",
  PE: "PE",
  PERU: "PE",
  ECU: "EC",
  EC: "EC",
  ECUADOR: "EC",
  CZE: "CZ",
  CZ: "CZ",
  LUX: "LU",
  LU: "LU",
  CHN: "CN",
  CN: "CN",
  CHINA: "CN",
  TPE: "TW",
  TWN: "TW",
  TW: "TW",
  CAM: "KH",
  KHM: "KH",
  KH: "KH",
  GBR: "GB",
  UK: "GB",
  GB: "GB",
  BRA: "BR",
  BR: "BR",
  ARG: "AR",
  AR: "AR",
  POL: "PL",
  PL: "PL",
  ROU: "RO",
  RO: "RO",
  HUN: "HU",
  HU: "HU",
  THA: "TH",
  TH: "TH",
  MAS: "MY",
  MYS: "MY",
  MY: "MY",
  PHI: "PH",
  PHL: "PH",
  PH: "PH",
  AUS: "AU",
  AU: "AU",
  CAN: "CA",
  CA: "CA",
  VEN: "VE",
  VE: "VE",
  JOR: "JO",
  JO: "JO",
  LBN: "LB",
  LIB: "LB",
  LB: "LB",
  CYP: "CY",
  CY: "CY",
};

/**
 * Normalizes a carom player name across PBA, SOOP, and UMB conventions:
 * strips diacritics, special Latin characters, warning glyphs, and punctuation,
 * lowercases ASCII, and collapses whitespace.
 */
export function normalizeCaromName(name: string): string {
  if (!name) return "";
  return name
    .replace(/\u26A0\uFE0F?/g, " ")
    .replace(SPECIAL_LATIN_RE, (ch) => SPECIAL_LATIN_MAP[ch] ?? ch)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^a-z0-9\uac00-\ud7a3]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes ISO-2, ISO-3/IOC, or English country names to uppercase ISO-2
 * (e.g. `"KOR"` / `"Korea"` -> `"KR"`, `"VIE"` / `"VNM"` -> `"VN"`).
 */
export function normalizeCountryToIso2(country: string | null | undefined): string | null {
  if (!country) return null;
  const cleaned = normalizeCaromName(country).toUpperCase();
  if (!cleaned) return null;
  if (ISO2_BY_COUNTRY[cleaned]) return ISO2_BY_COUNTRY[cleaned];
  if (/^[A-Z]{2}$/.test(cleaned)) return cleaned;
  return null;
}

/**
 * Generates canonical lookup keys for a Latin carom name while preserving
 * given-name syllable order (avoiding false positives like `Min-su KIM` vs `Su-min KIM`).
 *
 * Covers:
 *  - exact normalized form (`"jun tae kim"`)
 *  - cyclic token rotations (`"kim jun tae"`, `"de bruijn jean paul"`)
 *  - compact given+surname pairs (`"juntae kim"`, `"kim juntae"`)
 */
export function caromLatinKeys(rawName: string): string[] {
  const norm = normalizeCaromName(rawName);
  if (!norm || HANGUL_RE.test(norm)) return [];

  const tokens = norm.split(" ").filter(Boolean);
  if (tokens.length < 2) return [];

  const keys = new Set<string>();
  keys.add(norm);

  // Cyclic rotations align "First LAST" <-> "LAST First" (including multi-word surnames like "DE BRUIJN").
  for (let shift = 1; shift < tokens.length; shift += 1) {
    keys.add([...tokens.slice(shift), ...tokens.slice(0, shift)].join(" "));
  }

  // Merge multi-syllable given names ("Jae-ho CHO" <-> "CHO Jaeho" <-> "CHO Jae Ho").
  if (tokens.length >= 3) {
    const first = tokens[0];
    const restJoined = tokens.slice(1).join("");
    const initJoined = tokens.slice(0, -1).join("");
    const last = tokens[tokens.length - 1];
    keys.add(`${first} ${restJoined}`);
    keys.add(`${restJoined} ${first}`);
    keys.add(`${initJoined} ${last}`);
    keys.add(`${last} ${initJoined}`);
  }

  return [...keys];
}

function isLikelyAbbreviation(rawKey: string): boolean {
  if (rawKey.includes(".")) return true;
  const tokens = normalizeCaromName(rawKey).split(" ").filter(Boolean);
  if (tokens.length < 2) return true;
  // Filter out PBA short-initial keys such as "kh kang", "jh kim", "h park", "c kwak".
  if (tokens.length === 2 && tokens[0].length <= 2 && /^[a-z]+$/.test(tokens[0])) {
    // Allow genuine 2-letter first names when not a 2-consonant initial pair,
    // or simply rely on full names from player-names.json as primary source.
    if (!/[aeiouy]/.test(tokens[0]) || tokens[0].length === 1) return true;
  }
  return false;
}

interface PbaBridgeIndex {
  byHangul: Map<string, string | null>;
  byHangulCompact: Map<string, string | null>;
  byLatinKey: Map<string, string | null>;
  codeToNameKo: Map<string, string>;
}

let cachedIndex: PbaBridgeIndex | null = null;

function setUnique(map: Map<string, string | null>, key: string, code: string): void {
  if (!key) return;
  const existing = map.get(key);
  if (existing === undefined) {
    map.set(key, code);
  } else if (existing !== code) {
    map.set(key, null);
  }
}

function getPbaBridgeIndex(): PbaBridgeIndex {
  if (cachedIndex) return cachedIndex;

  const codes = playerCodesJson as Record<string, string>;
  const names = playerNamesJson as Record<string, string>;

  const byHangul = new Map<string, string | null>();
  const byHangulCompact = new Map<string, string | null>();
  const byLatinKey = new Map<string, string | null>();
  const codeToNameKo = new Map<string, string>();
  const indexedCodesFromNames = new Set<string>();

  // 1. Canonical entries from player-names.json (Hangul -> Full English Name) joined to player-codes.json.
  for (const [koRaw, enRaw] of Object.entries(names)) {
    const ko = koRaw.trim();
    const code = codes[ko];
    if (!code) continue;

    indexedCodesFromNames.add(code);
    if (!codeToNameKo.has(code)) {
      codeToNameKo.set(code, ko);
    }

    const koNorm = normalizeCaromName(ko);
    if (koNorm) {
      setUnique(byHangul, koNorm, code);
      setUnique(byHangulCompact, koNorm.replace(/\s+/g, ""), code);
    }

    if (enRaw && !HANGUL_RE.test(enRaw)) {
      for (const key of caromLatinKeys(enRaw)) {
        setUnique(byLatinKey, key, code);
      }
    }
  }

  // 2. Supplement with any Hangul or full-name entries present only in player-codes.json.
  for (const [rawKey, code] of Object.entries(codes)) {
    if (!code) continue;
    if (HANGUL_RE.test(rawKey)) {
      const koNorm = normalizeCaromName(rawKey);
      if (koNorm) {
        setUnique(byHangul, koNorm, code);
        setUnique(byHangulCompact, koNorm.replace(/\s+/g, ""), code);
      }
      if (!codeToNameKo.has(code)) {
        codeToNameKo.set(code, rawKey.trim());
      }
      continue;
    }

    if (indexedCodesFromNames.has(code)) continue;
    if (isLikelyAbbreviation(rawKey)) continue;

    for (const key of caromLatinKeys(rawKey)) {
      setUnique(byLatinKey, key, code);
    }
  }

  cachedIndex = { byHangul, byHangulCompact, byLatinKey, codeToNameKo };
  return cachedIndex;
}

/**
 * Resolves a UMB / SOOP player's Korean and/or English name to their PBA `MemCode`,
 * or `null` when no unambiguous PBA profile exists.
 */
export function matchPbaPlayerCode(opts: {
  nameKo?: string | null;
  nameEn?: string | null;
}): string | null {
  const index = getPbaBridgeIndex();

  if (opts.nameKo) {
    const koNorm = normalizeCaromName(opts.nameKo);
    if (koNorm) {
      const direct = index.byHangul.get(koNorm);
      if (direct) return direct;
      const compact = index.byHangulCompact.get(koNorm.replace(/\s+/g, ""));
      if (compact) return compact;
    }
  }

  if (opts.nameEn) {
    const candidateKeys = caromLatinKeys(opts.nameEn);
    for (const key of candidateKeys) {
      const hit = index.byLatinKey.get(key);
      if (hit) return hit;
    }
  }

  return null;
}

/**
 * Returns the canonical PBA Hangul name for a given `MemCode`, if known.
 */
export function findPbaKoreanNameByCode(memCode: string | null | undefined): string | null {
  if (!memCode) return null;
  return getPbaBridgeIndex().codeToNameKo.get(memCode) ?? null;
}

/**
 * Returns the canonical PBA English name for a Korean Hangul name, if known.
 */
export function findPbaEnglishNameByKorean(nameKo: string | null | undefined): string | null {
  if (!nameKo) return null;
  const trimmed = nameKo.trim();
  if (!trimmed) return null;
  const names = playerNamesJson as Record<string, string>;
  const direct = names[trimmed];
  if (direct && !HANGUL_RE.test(direct)) return direct;
  const compactTarget = normalizeCaromName(trimmed).replace(/\s+/g, "");
  if (!compactTarget) return null;
  for (const [ko, en] of Object.entries(names)) {
    if (!en || HANGUL_RE.test(en)) continue;
    if (normalizeCaromName(ko).replace(/\s+/g, "") === compactTarget) {
      return en;
    }
  }
  return null;
}

/**
 * Compares two player name records (across Hangul and Latin conventions)
 * to check if they refer to the same carom player.
 */
export function namesMatchCarom(
  a: { nameKo?: string | null; nameEn?: string | null },
  b: { nameKo?: string | null; nameEn?: string | null },
): boolean {
  if (a.nameKo && b.nameKo) {
    const ak = normalizeCaromName(a.nameKo).replace(/\s+/g, "");
    const bk = normalizeCaromName(b.nameKo).replace(/\s+/g, "");
    if (ak && bk && ak === bk) return true;
  }

  if (a.nameEn && b.nameEn) {
    const aKeys = new Set(caromLatinKeys(a.nameEn));
    if (aKeys.size === 0) return false;
    for (const bk of caromLatinKeys(b.nameEn)) {
      if (aKeys.has(bk)) return true;
    }
  }

  return false;
}
