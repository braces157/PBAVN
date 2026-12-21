/**
 * Pure name-normalization and cross-tour identity bridge between
 * PBA (`First LAST` + Hangul), SOOP (`nameEn`, `nameKo`, ISO-3),
 * and UMB (`LAST First`, ISO-2).
 */

import playerCodesJson from "../pba/data/player-codes.json" with { type: "json" };
import playerNamesJson from "../pba/data/player-names.json" with { type: "json" };

import { caromLatinKeys, HANGUL_RE, normalizeCaromName } from "./player-identity.ts";

export { caromLatinKeys, normalizeCaromName, normalizeCountryToIso2 } from "./player-identity.ts";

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
