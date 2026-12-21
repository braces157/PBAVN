import type { UmbTournament } from "./types";
import { isRecord, toInt, toStr } from "./json-parse.ts";

const VENUE_TZ_BY_CITY: Record<string, string> = {
  "LAS VEGAS": "America/Los_Angeles",
  "LOS ANGELES": "America/Los_Angeles",
  "NEW YORK": "America/New_York",
  MIAMI: "America/New_York",
  CHICAGO: "America/Chicago",
  HURGHADA: "Africa/Cairo",
  "SHARM EL SHEIKH": "Africa/Cairo",
  CAIRO: "Africa/Cairo",
  "HO CHI MINH": "Asia/Ho_Chi_Minh",
  "HO CHI MINH CITY": "Asia/Ho_Chi_Minh",
  HANOI: "Asia/Ho_Chi_Minh",
  BOGOTA: "America/Bogota",
};

const VENUE_TZ_BY_COUNTRY: Record<string, string> = {
  EGY: "Africa/Cairo",
  EG: "Africa/Cairo",
  KOR: "Asia/Seoul",
  KR: "Asia/Seoul",
  VIE: "Asia/Ho_Chi_Minh",
  VNM: "Asia/Ho_Chi_Minh",
  VN: "Asia/Ho_Chi_Minh",
  FRA: "Europe/Paris",
  FR: "Europe/Paris",
  BEL: "Europe/Brussels",
  BE: "Europe/Brussels",
  NED: "Europe/Amsterdam",
  NLD: "Europe/Amsterdam",
  NL: "Europe/Amsterdam",
  TUR: "Europe/Istanbul",
  TR: "Europe/Istanbul",
  ESP: "Europe/Madrid",
  ES: "Europe/Madrid",
  POR: "Europe/Lisbon",
  PRT: "Europe/Lisbon",
  PT: "Europe/Lisbon",
  COL: "America/Bogota",
  CO: "America/Bogota",
  USA: "America/New_York",
  US: "America/New_York",
  GER: "Europe/Berlin",
  DEU: "Europe/Berlin",
  DE: "Europe/Berlin",
  AUT: "Europe/Vienna",
  AT: "Europe/Vienna",
  ITA: "Europe/Rome",
  IT: "Europe/Rome",
  JPN: "Asia/Tokyo",
  JP: "Asia/Tokyo",
  GRE: "Europe/Athens",
  GRC: "Europe/Athens",
  GR: "Europe/Athens",
  DEN: "Europe/Copenhagen",
  DNK: "Europe/Copenhagen",
  DK: "Europe/Copenhagen",
  SWE: "Europe/Stockholm",
  SE: "Europe/Stockholm",
  SUI: "Europe/Zurich",
  CHE: "Europe/Zurich",
  CH: "Europe/Zurich",
  CZE: "Europe/Prague",
  CZ: "Europe/Prague",
  LUX: "Europe/Luxembourg",
  LU: "Europe/Luxembourg",
  PER: "America/Lima",
  PE: "America/Lima",
  MEX: "America/Mexico_City",
  MX: "America/Mexico_City",
  ARG: "America/Argentina/Buenos_Aires",
  AR: "America/Argentina/Buenos_Aires",
  BRA: "America/Sao_Paulo",
  BR: "America/Sao_Paulo",
  CHN: "Asia/Shanghai",
  CN: "Asia/Shanghai",
  TPE: "Asia/Taipei",
  TW: "Asia/Taipei",
  JOR: "Asia/Amman",
  JO: "Asia/Amman",
  LBN: "Asia/Beirut",
  LIB: "Asia/Beirut",
  LB: "Asia/Beirut",
  MAR: "Africa/Casablanca",
  MA: "Africa/Casablanca",
  GBR: "Europe/London",
  UK: "Europe/London",
  GB: "Europe/London",
};

function toNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number.parseInt(String(value).trim(), 10);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/**
 * Resolves the tournament host's IANA timezone from country code and optional English city name.
 */
export function resolveVenueTimeZone(
  countryCode: string | null | undefined,
  cityEn?: string | null,
): string | null {
  const cityKey = (cityEn ?? "").trim().toUpperCase();
  if (cityKey && VENUE_TZ_BY_CITY[cityKey]) {
    return VENUE_TZ_BY_CITY[cityKey];
  }
  const code = (countryCode ?? "").trim().toUpperCase();
  if (code && VENUE_TZ_BY_COUNTRY[code]) {
    return VENUE_TZ_BY_COUNTRY[code];
  }
  return null;
}

/**
 * Only returns validated `https://` image/asset URLs.
 * Strips `http://`, `javascript:`, `data:`, and malformed URLs to comply with
 * CSP `img-src 'self' data: https:`.
 */
export function sanitizeHttpsUrl(raw: unknown): string | null {
  const s = toStr(raw);
  if (!s) return null;
  if (!/^https:\/\//i.test(s)) return null;
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "https:" || !parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractIsoDate(datetime: unknown): string {
  const s = toStr(datetime);
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : s;
}

export function parseSoopGames(payload: unknown): UmbTournament[] {
  const rawList = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.list)
      ? payload.list
      : [];

  const out: UmbTournament[] = [];
  for (const item of rawList) {
    if (!isRecord(item)) continue;
    const cscNo = toNullableInt(item.csc_no);
    const gameNo = toInt(item.game_no);
    if (cscNo === null || cscNo <= 0 || gameNo <= 0) continue;

    const titleEn = toStr(item.title_en);
    const titleKo = toStr(item.title_ko);
    const cityEn = toStr(item.location_city_en);
    const countryCode = toStr(item.country_code).toUpperCase();

    out.push({
      gameNo,
      cscNo,
      status: toStr(item.game_status) || "FINISHED",
      eventCode: toStr(item.event_code),
      titleEn: titleEn || titleKo,
      titleKo: titleKo || titleEn,
      cityEn,
      cityKo: toStr(item.location_city_ko),
      countryCode,
      venueTimeZone: resolveVenueTimeZone(countryCode, cityEn),
      startDate: extractIsoDate(item.match_min_datetime),
      endDate: extractIsoDate(item.match_max_datetime),
      logoUrl: sanitizeHttpsUrl(item.logo_url),
    });
  }

  return out;
}
