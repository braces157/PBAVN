export const HANGUL_RE = /[\uac00-\ud7a3]/;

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
  MAR: "MA",
  IRQ: "IQ",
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
