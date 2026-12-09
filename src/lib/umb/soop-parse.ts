/**
 * Pure parsers for SOOP Billiards (`https://billiards.sooplive.com`) JSON responses.
 * Zero runtime/Node/Next/transport imports.
 */

import type {
  UmbInningTurn,
  UmbLiveFeed,
  UmbLiveStream,
  UmbMatch,
  UmbMatchPlayer,
  UmbMatchRecord,
  UmbTournament,
} from "./types";

type JsonRecord = Record<string, unknown>;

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

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toStr(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function toInt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const n = Number.parseInt(trimmed, 10);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function toNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number.parseInt(String(value).trim(), 10);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function toFloat(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const n = Number.parseFloat(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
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
 * Converts a SOOP `match_datetime` string (always published in KST, UTC+09:00)
 * into a canonical UTC ISO-8601 instant (`YYYY-MM-DDTHH:MM:SS.000Z`).
 */
export function soopKstToUtcIso(datetime: string | null | undefined): string | null {
  const raw = (datetime ?? "").trim();
  if (!raw) return null;

  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:Z|[+-]\d{2}:?\d{2})?$/,
  );
  if (!match) return null;

  // If the string already carries an explicit offset/Z, preserve it directly.
  if (/[Zz]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const parsed = new Date(raw.replace(" ", "T"));
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  // Validate calendar date didn't roll over (e.g. Feb 31 -> Mar 3).
  const checkUtc = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  if (
    checkUtc.getUTCFullYear() !== year ||
    checkUtc.getUTCMonth() !== month - 1 ||
    checkUtc.getUTCDate() !== day
  ) {
    return null;
  }

  // SOOP timestamps are KST (UTC+9), so UTC = KST - 9 hours.
  return new Date(Date.UTC(year, month - 1, day, hour - 9, minute, second)).toISOString();
}

/**
 * Sorts UMB matches chronologically by canonical UTC `kickoffIso` (ascending, nulls last),
 * then by `tableNo` and `matchNo`.
 */
export function sortUmbMatchesChronologically(matches: UmbMatch[]): UmbMatch[] {
  return [...matches].sort((a, b) => {
    if (a.kickoffIso && b.kickoffIso) {
      const byIso = a.kickoffIso.localeCompare(b.kickoffIso);
      if (byIso !== 0) return byIso;
    } else if (a.kickoffIso) {
      return -1;
    } else if (b.kickoffIso) {
      return 1;
    } else {
      const byRaw = a.datetime.localeCompare(b.datetime);
      if (byRaw !== 0) return byRaw;
    }
    if (a.tableNo !== b.tableNo) return a.tableNo - b.tableNo;
    return a.matchNo - b.matchNo;
  });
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

/**
 * Normalizes UMB / SOOP / Cuesco player portrait URLs:
 *  - Strips generic placeholder silhouettes (`/players/fs.png`, `/static/img/sub/fs.png`) -> `null`
 *  - Upgrades `http://eukzintl.cuesco.net/players/...` -> `https://d10vbuomtgnp40.cloudfront.net/players/...`
 *  - Upgrades `http://live.kozoom.com/...` -> `https://live.kozoom.com/...`
 *  - Rejects all other non-HTTPS or malformed URLs -> `null` (CSP compliant).
 */
export function normalizeUmbPhotoUrl(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;

  let candidate = s;
  if (/^http:\/\/eukzintl\.cuesco\.net\/players\//i.test(candidate)) {
    candidate = candidate.replace(
      /^http:\/\/eukzintl\.cuesco\.net/i,
      "https://d10vbuomtgnp40.cloudfront.net",
    );
  } else if (/^http:\/\/live\.kozoom\.com\//i.test(candidate)) {
    candidate = candidate.replace(/^http:\/\//i, "https://");
  }

  const safe = sanitizeHttpsUrl(candidate);
  if (!safe) return null;

  try {
    const parsed = new URL(safe);
    if (/\/fs\.png$/i.test(parsed.pathname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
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

function extractIsoDate(datetime: unknown): string {
  const s = toStr(datetime);
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : s;
}

function normalizeMatchResult(value: unknown): UmbMatchPlayer["result"] {
  const upper = toStr(value).toUpperCase();
  if (upper === "WIN" || upper === "LOSE" || upper === "DRAW") return upper;
  return "NONE";
}

function parseAverage(rawAvg: unknown, score: number, innings: number): number | null {
  const parsed = toFloat(rawAvg);
  if (innings <= 0) {
    // SOOP reports `total_inning: 0, total_average: "0.000"` during live matches even when score > 0.
    // Never surface a bogus `0.000` average until real innings are recorded.
    return parsed !== null && parsed > 0 ? parsed : null;
  }
  if (parsed !== null) return parsed;
  return Number((score / innings).toFixed(3));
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

export function parseSoopMatchPlayer(raw: unknown): UmbMatchPlayer {
  const p = isRecord(raw) ? raw : {};
  const playerNo = toInt(p.player_no);
  const score = toInt(p.total_score);
  const innings = toInt(p.total_inning);
  const firstAttackNo = toInt(p.first_attack_no);
  const nameEn = toStr(p.name_en);
  const nameKo = toStr(p.name_ko);
  const nick = toStr(p.nick);
  const resolvedNameEn = nameEn || nick || nameKo;
  const isTbd = playerNo <= 0 && !resolvedNameEn;

  return {
    playerNo,
    nameEn: resolvedNameEn,
    nameKo,
    nick,
    nationality: toStr(p.nationality).toUpperCase(),
    photoUrl: normalizeUmbPhotoUrl(toStr(p.photo)),
    flagUrl: sanitizeHttpsUrl(p.flag),
    score,
    innings,
    average: parseAverage(p.total_average, score, innings),
    highRun1: toInt(p.highrun1),
    highRun2: toInt(p.highrun2),
    extScore: toInt(p.ext_score),
    result: normalizeMatchResult(p.result),
    brokeFirst: firstAttackNo > 0 && playerNo > 0 && firstAttackNo === playerNo,
    ...(isTbd ? { isTbd: true } : {}),
  };
}

export function parseSoopMatches(payload: unknown): UmbMatch[] {
  const rawList = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.match_list)
      ? payload.match_list
      : isRecord(payload) && Array.isArray(payload.list)
        ? payload.list
        : [];

  const out: UmbMatch[] = [];
  for (const item of rawList) {
    if (!isRecord(item)) continue;
    const matchNo = toInt(item.match_no);
    if (matchNo <= 0) continue;

    const datetime = toStr(item.match_datetime);
    const titleEn = toStr(item.title_en);
    const titleKo = toStr(item.title_ko);
    const players = Array.isArray(item.player_list)
      ? item.player_list.map(parseSoopMatchPlayer)
      : [];

    const liveId = toStr(item.live_id);
    const broadNo = toInt(item.broad_no);
    const streamTitle = broadNo > 0 ? resolveStreamTitle(item) : "";
    const viewers = broadNo > 0 ? toInt(item.current_viewer) : 0;

    const match: UmbMatch = {
      matchNo,
      gameNo: toInt(item.game_no),
      stageType: toStr(item.stage_type),
      stageName: toStr(item.stage_name),
      groupName: toStr(item.stage_group_name),
      tableNo: toInt(item.match_table_no),
      datetime,
      kickoffIso: soopKstToUtcIso(datetime),
      status: toStr(item.match_status),
      hasRecord: toStr(item.record_yn).toUpperCase() === "Y",
      replayNo: toInt(item.replay_no),
      highlightNo: toInt(item.highlight_no),
      liveId,
      broadNo,
      players,
    };
    if (streamTitle) match.streamTitle = streamTitle;
    if (viewers > 0) match.viewers = viewers;
    if (titleEn) match.titleEn = titleEn;
    if (titleKo) match.titleKo = titleKo;
    out.push(match);
  }

  return out;
}

export function parseSoopMatchRecord(payload: unknown, matchNo: number): UmbMatchRecord | null {
  if (!isRecord(payload)) return null;
  const rawPlayers = Array.isArray(payload.player_list) ? payload.player_list : [];
  if (rawPlayers.length === 0) return null;

  const players = rawPlayers.map(parseSoopMatchPlayer);
  const rawSets = Array.isArray(payload.set_list) ? payload.set_list : [];

  const sets: UmbMatchRecord["sets"] = [];
  for (const rawSet of rawSets) {
    if (!isRecord(rawSet)) continue;
    const setNo = toInt(rawSet.set_no) || sets.length + 1;
    const rawInnings = Array.isArray(rawSet.innings) ? rawSet.innings : [];
    const innings: UmbInningTurn[] = [];
    for (const rawInn of rawInnings) {
      if (!isRecord(rawInn)) continue;
      const inning = toInt(rawInn.no);
      if (inning <= 0) continue;
      const turnPlayers = Array.isArray(rawInn.players)
        ? rawInn.players.map((entry) => {
            const p = isRecord(entry) ? entry : {};
            return {
              addScore: toInt(p.add_score),
              sumScore: toInt(p.sum_score),
            };
          })
        : [];
      innings.push({ inning, players: turnPlayers });
    }
    innings.sort((a, b) => a.inning - b.inning);
    sets.push({ setNo, innings });
  }
  sets.sort((a, b) => a.setNo - b.setNo);

  return {
    matchNo,
    gameTitle: toStr(payload.game_title),
    players,
    sets,
  };
}

function resolveStreamTitle(raw: JsonRecord): string {
  const direct = decodeHtmlEntities(toStr(raw.broad_title));
  if (direct) return direct;
  const translation = toStr(raw.translation_broad_title);
  if (translation) {
    try {
      const parsed = JSON.parse(translation) as Record<string, unknown>;
      const fallback = toStr(parsed.en_US) || toStr(parsed.origin) || toStr(parsed.ko_KR);
      if (fallback) return decodeHtmlEntities(fallback);
    } catch {
      // ignore malformed translation JSON
    }
  }
  return "";
}

export function parseSoopLiveStreams(payload: unknown): UmbLiveFeed["streams"] {
  if (!isRecord(payload)) return [];

  const byBroadNo = new Map<number, UmbLiveStream>();
  const ingest = (items: unknown, official: boolean) => {
    if (!Array.isArray(items)) return;
    for (const raw of items) {
      if (!isRecord(raw)) continue;
      const broadNo = toInt(raw.broad_no);
      if (broadNo <= 0) continue;
      if (byBroadNo.has(broadNo)) continue;
      const liveId = toStr(raw.live_id) || toStr(raw.user_id);
      const matchNo = toInt(raw.match_no);
      const tableNo = toInt(raw.match_table_no);
      const entry: UmbLiveStream = {
        broadNo,
        title: resolveStreamTitle(raw),
        viewers: toInt(raw.current_viewer),
        liveId,
        official,
      };
      if (matchNo > 0) entry.matchNo = matchNo;
      if (tableNo > 0) entry.tableNo = tableNo;
      byBroadNo.set(broadNo, entry);
    }
  };

  ingest(payload.official_live_list, true);
  ingest(payload.billiard_live_list, false);

  return [...byBroadNo.values()];
}

/**
 * Extracts official live matches directly from `/api/match/live`'s `official_live_list`
 * so live tables and schedule rows stay fresh even if `/api/game/{id}/matches` is cached.
 */
export function parseSoopOfficialLiveMatches(payload: unknown): UmbMatch[] {
  if (!isRecord(payload) || !Array.isArray(payload.official_live_list)) return [];
  return parseSoopMatches(payload.official_live_list);
}

/**
 * Merges live streams from `/api/match/live` with any active official broadcasts attached
 * directly to `PLAYING` tournament matches (fallback if `/api/match/live` blips or lags).
 */
export function mergeStreamsWithLiveMatches(
  streams: UmbLiveStream[],
  matches: UmbMatch[],
): UmbLiveStream[] {
  const byBroadNo = new Map<number, UmbLiveStream>();
  for (const s of streams) {
    if (s.broadNo > 0 && !byBroadNo.has(s.broadNo)) {
      byBroadNo.set(s.broadNo, s);
    }
  }
  for (const m of matches) {
    if (m.broadNo <= 0 || !m.liveId) continue;
    const status = m.status.toUpperCase();
    if (status !== "PLAYING" && status !== "LIVE" && status !== "IN_PLAY") continue;
    if (byBroadNo.has(m.broadNo)) continue;
    const p1 = m.players[0]?.nick || m.players[0]?.nameEn || "";
    const p2 = m.players[1]?.nick || m.players[1]?.nameEn || "";
    const fallbackTitle =
      m.streamTitle ||
      (p1 && p2 ? `${p1} vs ${p2}${m.tableNo > 0 ? ` (T${m.tableNo})` : ""}` : `UMB Table ${m.tableNo || ""}`.trim());
    byBroadNo.set(m.broadNo, {
      broadNo: m.broadNo,
      title: fallbackTitle,
      viewers: m.viewers ?? 0,
      liveId: m.liveId,
      official: true,
      ...(m.matchNo > 0 ? { matchNo: m.matchNo } : {}),
      ...(m.tableNo > 0 ? { tableNo: m.tableNo } : {}),
    });
  }
  return [...byBroadNo.values()];
}
