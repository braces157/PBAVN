import { fmtDate, fmtRange } from "@/lib/format";
import type { UmbLiveTable, UmbMatch, UmbMatchPlayer, UmbTournament } from "@/lib/umb/types";

export type UmbTzMode = "local" | "kst" | "venue";

/**
 * Only allow HTTPS or site-relative URLs in `<SafeImage>` so CSP (`img-src 'self' data: https:`)
 * is strictly respected and `http://` assets never render or fail with mixed-content warnings.
 */
export function safeHttpsImageUrl(url: string | null | undefined): string | null {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return null;
  if (/\/players\/fs\.png(?:$|[?#])/i.test(trimmed)) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("/")) return trimmed;
  return null;
}

/** Strictly allow `https://` external URLs (e.g. official UMB PDFs). */
export function safeExternalHttpsUrl(url: string | null | undefined): string | null {
  const trimmed = (url ?? "").trim();
  if (!trimmed || !trimmed.startsWith("https://")) return null;
  return trimmed;
}

/** Extra ISO-3 / IOC federation codes common in UMB tournaments mapped to ISO-2 for CSS flag rendering. */
const EXTRA_ISO2: Record<string, string> = {
  VIE: "VN",
  VNM: "VN",
  KOR: "KR",
  EGY: "EG",
  TUR: "TR",
  BEL: "BE",
  NED: "NL",
  NLD: "NL",
  ESP: "ES",
  ITA: "IT",
  GER: "DE",
  DEU: "DE",
  FRA: "FR",
  JPN: "JP",
  COL: "CO",
  USA: "US",
  SWE: "SE",
  DEN: "DK",
  DNK: "DK",
  AUT: "AT",
  GRE: "GR",
  GRC: "GR",
  POR: "PT",
  PRT: "PT",
  MEX: "MX",
  PER: "PE",
  ECU: "EC",
  SUI: "CH",
  CHE: "CH",
  CZE: "CZ",
  POL: "PL",
  HUN: "HU",
  ROU: "RO",
  CHN: "CN",
  TPE: "TW",
  TWN: "TW",
  CAM: "KH",
  KHM: "KH",
  GBR: "GB",
  JOR: "JO",
  LBN: "LB",
  LUX: "LU",
  NOR: "NO",
  FIN: "FI",
  CYP: "CY",
  CRO: "HR",
  SRB: "RS",
  VEN: "VE",
  BOL: "BO",
  CRC: "CR",
  GUA: "GT",
  PAN: "PA",
  NIC: "NI",
  DOM: "DO",
  SYR: "SY",
  ALG: "DZ",
  MAR: "MA",
  TUN: "TN",
  RSA: "ZA",
  IND: "IN",
  INA: "ID",
  SGP: "SG",
  HKG: "HK",
  MAC: "MO",
  SLO: "SI",
  SVK: "SK",
  BUL: "BG",
  IRL: "IE",
  UKR: "UA",
  ISR: "IL",
  THA: "TH",
  MAS: "MY",
  MYS: "MY",
  PHI: "PH",
  PHL: "PH",
  AUS: "AU",
  CAN: "CA",
  BRA: "BR",
  ARG: "AR",
  CHL: "CL",
  CHI: "CL",
};

const FEDERATION_NAMES: Record<string, string> = {
  VN: "Vietnam",
  KR: "Korea",
  BE: "Belgium",
  TR: "Turkey",
  NL: "Netherlands",
  ES: "Spain",
  IT: "Italy",
  DE: "Germany",
  FR: "France",
  EG: "Egypt",
  JP: "Japan",
  CO: "Colombia",
  SE: "Sweden",
  US: "United States",
  GR: "Greece",
  DK: "Denmark",
  AT: "Austria",
  PT: "Portugal",
  MX: "Mexico",
  PE: "Peru",
  EC: "Ecuador",
  CH: "Switzerland",
  CZ: "Czechia",
  PL: "Poland",
  JO: "Jordan",
  LB: "Lebanon",
  CN: "China",
  TW: "Chinese Taipei",
  KH: "Cambodia",
  GB: "Great Britain",
  LU: "Luxembourg",
  NO: "Norway",
  FI: "Finland",
  CY: "Cyprus",
  HR: "Croatia",
  RS: "Serbia",
  VE: "Venezuela",
  HU: "Hungary",
  RO: "Romania",
  AU: "Australia",
  CA: "Canada",
  BR: "Brazil",
  AR: "Argentina",
  MA: "Morocco",
  DZ: "Algeria",
  TN: "Tunisia",
  SY: "Syria",
};

/** Normalize any UMB/SOOP nation code (ISO-2 or ISO-3/IOC) to ISO-2 for CSS `flagClass` & filtering. */
export function umbFlagCode(code: string | null | undefined): string {
  const key = (code ?? "").trim().toUpperCase();
  if (!key || key === "—" || key === "-") return "";
  if (EXTRA_ISO2[key]) return EXTRA_ISO2[key];
  return key;
}

export function federationLabel(code: string | null | undefined): string {
  const iso2 = umbFlagCode(code);
  return FEDERATION_NAMES[iso2] ?? (code || "").trim().toUpperCase();
}

export function extractDateOnly(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match ? match[1] : "";
}

export function formatUmbDateRange(startDate: string, endDate: string): string {
  const s = extractDateOnly(startDate);
  const e = extractDateOnly(endDate);
  if (!s && !e) return "Dates TBA";
  return fmtRange(s || e, e || s);
}

export function extractYear(dateStr: string | null | undefined): string {
  const match = /^(\d{4})/.exec((dateStr ?? "").trim());
  return match ? match[1] : "";
}

export function formatMatchDatetime(datetime: string | null | undefined): {
  dateLabel: string;
  timeLabel: string;
} {
  const trimmed = (datetime ?? "").trim();
  if (!trimmed) return { dateLabel: "", timeLabel: "" };
  const datePart = extractDateOnly(trimmed);
  const timeMatch = /\b(\d{2}:\d{2})/.exec(trimmed);
  return {
    dateLabel: datePart ? fmtDate(datePart, false) : "",
    timeLabel: timeMatch ? timeMatch[1] : "",
  };
}

/**
 * Parse a canonical UTC ISO string (`kickoffIso`) or fallback SOOP KST `YYYY-MM-DD HH:MM(:SS)`
 * into a JavaScript `Date` instant.
 */
export function parseUmbKickoffDate(
  kickoffIso?: string | null,
  fallbackKstDatetime?: string | null,
): Date | null {
  if (kickoffIso) {
    const parsed = new Date(kickoffIso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const raw = (fallbackKstDatetime ?? "").trim();
  const m = /^(\d{4}-\d{2}-\d{2})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(raw);
  if (!m) return null;
  const hh = m[2].padStart(2, "0");
  const mm = m[3];
  const ss = m[4] ?? "00";
  const parsed = new Date(`${m[1]}T${hh}:${mm}:${ss}+09:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface FormattedZonedInstant {
  isoDay: string;
  dateShort: string;
  weekdayShort: string;
  timeHm: string;
  tzShort: string;
}

function cleanTzLabel(raw: string, timeZone?: string): string {
  const trimmed = raw.trim();
  if (timeZone === "Asia/Seoul") return "KST";
  if (timeZone === "Asia/Tokyo") return "JST";
  if (timeZone === "Asia/Ho_Chi_Minh" && /^GMT\+7$/i.test(trimmed)) return "ICT";
  if (timeZone === "Africa/Cairo" && /^GMT\+2$/i.test(trimmed)) return "EET";
  if (timeZone === "Africa/Cairo" && /^GMT\+3$/i.test(trimmed)) return "EEST";
  if (timeZone === "Europe/Istanbul" && /^GMT\+3$/i.test(trimmed)) return "TRT";
  return trimmed || "Local";
}

/** Format an instant in an explicit IANA timezone (or browser local when `timeZone` is undefined). */
export function formatInstantInTimeZone(
  date: Date,
  timeZone?: string,
): FormattedZonedInstant {
  try {
    const opts: Intl.DateTimeFormatOptions = {
      ...(timeZone ? { timeZone } : {}),
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
      timeZoneName: "short",
    };
    const parts = new Intl.DateTimeFormat("en-US", opts).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? "";

    const year = get("year");
    const month = get("month");
    const day = get("day");
    const rawHour = get("hour");
    const hour = rawHour === "24" ? "00" : rawHour.padStart(2, "0");
    const minute = get("minute").padStart(2, "0");
    const weekdayShort = get("weekday");
    const tzShort = cleanTzLabel(get("timeZoneName"), timeZone);
    const isoDay = `${year}-${month}-${day}`;
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const monthName = monthNames[Number(month) - 1] ?? month;
    const dateShort = `${monthName} ${Number(day)}`;

    return {
      isoDay,
      dateShort,
      weekdayShort,
      timeHm: `${hour}:${minute}`,
      tzShort,
    };
  } catch {
    return {
      isoDay: date.toISOString().slice(0, 10),
      dateShort: date.toISOString().slice(5, 10),
      weekdayShort: "",
      timeHm: date.toISOString().slice(11, 16),
      tzShort: "UTC",
    };
  }
}

export function resolveUmbTimeZone(
  mode: UmbTzMode,
  hydrated: boolean,
  venueTimeZone?: string | null,
): string | undefined {
  if (!hydrated || mode === "kst") return "Asia/Seoul";
  if (mode === "venue" && venueTimeZone) return venueTimeZone;
  return undefined;
}

export function shortZoneBadge(
  mode: UmbTzMode,
  hydrated: boolean,
  venueTimeZone?: string | null,
  refDate: Date = new Date(),
): string {
  const tz = resolveUmbTimeZone(mode, hydrated, venueTimeZone);
  return formatInstantInTimeZone(refDate, tz).tzShort;
}

export function buildUmbKickoffTooltip(
  date: Date,
  venueTimeZone: string | null | undefined,
  hydrated: boolean,
): string {
  const kst = formatInstantInTimeZone(date, "Asia/Seoul");
  const parts: string[] = [];
  if (hydrated) {
    const local = formatInstantInTimeZone(date, undefined);
    parts.push(`Local: ${local.dateShort}, ${local.timeHm} ${local.tzShort}`);
  }
  if (venueTimeZone && venueTimeZone !== "Asia/Seoul") {
    const venue = formatInstantInTimeZone(date, venueTimeZone);
    parts.push(`Venue: ${venue.dateShort}, ${venue.timeHm} ${venue.tzShort}`);
  }
  parts.push(`KST: ${kst.dateShort}, ${kst.timeHm} KST`);
  return parts.join(" · ");
}

/** Whole-day delta between two `YYYY-MM-DD` strings (`a - b`). */
export function isoDayDiff(a: string, b: string): number {
  const pa = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a);
  const pb = /^(\d{4})-(\d{2})-(\d{2})$/.exec(b);
  if (!pa || !pb) return 0;
  const ua = Date.UTC(Number(pa[1]), Number(pa[2]) - 1, Number(pa[3]));
  const ub = Date.UTC(Number(pb[1]), Number(pb[2]) - 1, Number(pb[3]));
  return Math.round((ua - ub) / 86_400_000);
}

/** Imminent countdown label for an upcoming kickoff (e.g. "In 35m", "In 2h 10m"). */
export function formatUmbCountdown(kickoffDate: Date, nowMs: number): string | null {
  const diffMin = Math.round((kickoffDate.getTime() - nowMs) / 60_000);
  if (diffMin < -20 || diffMin > 12 * 60) return null;
  if (diffMin <= 0) return "Starting soon";
  if (diffMin < 60) return `In ${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem > 0 ? `In ${hrs}h ${rem}m` : `In ${hrs}h`;
}

export function formatZonedDayHeader(
  isoDay: string,
  todayIsoDay: string,
  tomorrowIsoDay: string,
  yesterdayIsoDay: string,
): { title: string; shortLabel: string; dateStr: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!m) return { title: isoDay, shortLabel: isoDay, dateStr: isoDay };
  const utc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0));
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const wd = weekdays[utc.getUTCDay()] ?? "";
  const mo = months[utc.getUTCMonth()] ?? "";
  const d = utc.getUTCDate();
  const dateStr = `${wd}, ${mo} ${d}`;

  if (isoDay === todayIsoDay) {
    return { title: `Today · ${dateStr}`, shortLabel: "Today", dateStr };
  }
  if (isoDay === tomorrowIsoDay) {
    return { title: `Tomorrow · ${dateStr}`, shortLabel: "Tomorrow", dateStr };
  }
  if (isoDay === yesterdayIsoDay) {
    return { title: `Yesterday · ${dateStr}`, shortLabel: "Yesterday", dateStr };
  }
  return { title: dateStr, shortLabel: `${wd} ${mo} ${d}`, dateStr };
}

export function shiftCalendarDay(isoDay: string, delta: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!m) return isoDay;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + delta));
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

export function formatAvg(avg: number | null | undefined): string {
  if (avg === null || avg === undefined || !Number.isFinite(avg)) return "—";
  return avg.toFixed(3);
}

/** True when SOOP emits a placeholder `{ player_no: 0 }` slot for an undecided qualifier/opponent. */
export function isPlayerTbd(
  player: Pick<UmbMatchPlayer, "playerNo" | "nameEn" | "nameKo" | "nick" | "isTbd"> | null | undefined,
): boolean {
  if (!player) return true;
  if (player.isTbd) return true;
  if (player.playerNo === 0 && !player.nameEn.trim() && !player.nick.trim() && !player.nameKo.trim()) {
    return true;
  }
  return false;
}

export function formatUmbPlayerName(
  player: Pick<UmbMatchPlayer, "playerNo" | "nameEn" | "nameKo" | "nick" | "isTbd"> | null | undefined,
): string {
  if (isPlayerTbd(player)) return "TBD";
  const primary = (player?.nameEn || "").trim();
  if (primary) return primary;
  const nick = (player?.nick || "").trim();
  if (nick) return nick;
  const ko = (player?.nameKo || "").trim();
  if (ko) return ko;
  return "TBD";
}

/** Stable server/client key for looking up PBA crossover codes on match players. */
export function umbPlayerLookupKey(player: Pick<UmbMatchPlayer, "playerNo" | "nameEn" | "nameKo">): string {
  if (player.playerNo > 0) return `id:${player.playerNo}`;
  return `name:${(player.nameEn || player.nameKo || "").trim().toLowerCase()}`;
}

/** Rich search text indexing player EN/KO/nick, ISO-2, ISO-3, and full English country names ("Vietnam", "Korea", etc.). */
export function matchSearchHaystack(m: UmbMatch): string {
  const parts: string[] = [m.stageName, m.groupName, m.titleEn ?? "", m.titleKo ?? ""];
  for (const p of m.players) {
    if (isPlayerTbd(p)) continue;
    const iso2 = umbFlagCode(p.nationality);
    parts.push(p.nameEn, p.nameKo, p.nick, p.nationality, iso2, federationLabel(iso2));
  }
  return parts.filter(Boolean).join(" ").toLowerCase();
}

export function soopVodUrl(id: number): string | null {
  return id > 0 ? `https://vod.sooplive.com/player/${id}` : null;
}

export function soopStreamUrl(liveId: string, broadNo: number): string | null {
  const id = (liveId ?? "").trim();
  if (!id) return null;
  if (broadNo > 0) return `https://play.sooplive.com/${encodeURIComponent(id)}/${broadNo}`;
  return `https://ch.sooplive.com/${encodeURIComponent(id)}`;
}

export function isTournamentLive(t: Pick<UmbTournament, "status">): boolean {
  return (t.status ?? "").trim().toUpperCase() === "PLAYING";
}

export function isMatchLive(m: Pick<UmbMatch, "status">): boolean {
  const s = (m.status ?? "").trim().toUpperCase();
  return s === "PLAYING" || s === "LIVE" || s === "IN_PLAY";
}

export function isMatchFinished(m: Pick<UmbMatch, "status">): boolean {
  const s = (m.status ?? "").trim().toUpperCase();
  return s === "FINISHED" || s === "END" || s === "DONE";
}

/** True ONLY for tables genuinely in play or on mid-match break (excludes pre-session `"scheduled"` tables). */
export function isLiveTableActive(t: Pick<UmbLiveTable, "status">): boolean {
  return t.status === "playing" || t.status === "paused";
}

function matchTimestampMs(m: Pick<UmbMatch, "kickoffIso" | "datetime">): number {
  const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
  return dt ? dt.getTime() : Number.MAX_SAFE_INTEGER;
}

/** Pure chronological sort (earliest kickoff first, then tableNo, then matchNo). */
export function compareUmbMatchesChrono(a: UmbMatch, b: UmbMatch): number {
  const ta = matchTimestampMs(a);
  const tb = matchTimestampMs(b);
  if (ta !== tb) return ta - tb;
  if (a.tableNo !== b.tableNo) return a.tableNo - b.tableNo;
  return a.matchNo - b.matchNo;
}

/** Schedule sort: Live first -> Upcoming (soonest kickoff first) -> Final (chronological). */
export function compareUmbMatchesSchedule(a: UmbMatch, b: UmbMatch): number {
  const rank = (m: UmbMatch) => (isMatchLive(m) ? 0 : isMatchFinished(m) ? 2 : 1);
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  return compareUmbMatchesChrono(a, b);
}

/**
 * Normalize UMB stage labels across World Cups, World Championships, and Team events.
 * Returns a display label and a sort rank (lower = deeper / more prominent stage shown first).
 */
export function describeUmbStage(stageType: string, stageName: string): {
  key: string;
  label: string;
  order: number;
} {
  const rawName = (stageName ?? "").trim();
  const rawType = (stageType ?? "").trim();
  const upper = rawName.toUpperCase();
  const typeUpper = rawType.toUpperCase();

  if (upper === "FINAL-2" || upper === "FINAL" || upper === "FINALS" || upper === "F") {
    return { key: "FINAL", label: "Final", order: 1 };
  }
  if (upper === "FINAL-4" || upper === "SF" || upper === "SEMI-FINAL" || upper === "SEMIFINAL") {
    return { key: "SF", label: "SF", order: 2 };
  }
  if (upper === "FINAL-8" || upper === "QF" || upper === "QUARTER-FINAL" || upper === "QUARTERFINAL") {
    return { key: "QF", label: "QF", order: 3 };
  }
  if (upper === "FINAL-16" || upper === "R16" || upper === "L16" || upper === "LAST 16") {
    return { key: "FINAL-16", label: "FINAL-16", order: 4 };
  }
  if (upper === "L32" || upper === "FINAL-32" || upper === "R32" || upper === "LAST 32" || upper === "MAIN") {
    return { key: "L32", label: "L32", order: 5 };
  }
  if (upper === "QUAL." || upper === "Q" || upper === "QUAL" || upper === "QUALIFICATION") {
    return { key: "QUAL", label: "Qual.", order: 6 };
  }
  if (upper === "PQ" || upper === "PRE-QUAL.") {
    return { key: "PQ", label: "PQ", order: 7 };
  }
  if (upper === "PPQ") {
    return { key: "PPQ", label: "PPQ", order: 8 };
  }
  if (upper === "PPPQ") {
    return { key: "PPPQ", label: "PPPQ", order: 9 };
  }

  const label = rawName || rawType || "Matches";
  const order = typeUpper === "FINALS" ? 4.5 : 10;
  return { key: label.toUpperCase(), label, order };
}

export function tournamentCategoryLabel(eventCode: string, titleEn: string): string {
  const title = titleEn.toLowerCase();
  if (title.includes("world cup")) return "World Cup";
  if (title.includes("national teams") || title.includes("nat. teams")) return "World Teams";
  if (title.includes("ladies")) return "World Ladies";
  if (title.includes("junior")) return "World Juniors";
  if (title.includes("world championship")) return "World Championship";
  if (eventCode === "01") return "World Cup";
  if (eventCode === "02") return "World Championship";
  return "UMB Event";
}

/**
 * Diacritic- and case-folding normalizer for client-side UMB search inputs.
 * Handles Vietnamese (`đ`), Turkish (`ı`/`İ`), and NFD accents so queries like
 * `"Bao Phuong"`, `"Trần Quyết"`, or `"Tasdemir"` match regardless of order.
 */
export function foldSearchText(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[ıİ]/g, "i")
    .toLowerCase();
}

/** Order-insensitive tokenized search match across diacritic-folded text. */
export function matchesSearchTokens(haystack: string, query: string): boolean {
  const tokens = foldSearchText(query).trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const folded = foldSearchText(haystack);
  return tokens.every((token) => folded.includes(token));
}

const CF_PLAYER_PREFIX = "https://d10vbuomtgnp40.cloudfront.net/players/";
const KZ_PREFIX = "https://live.kozoom.com/";

/** Shrinks repeated HTTPS portrait host prefixes for smaller RSC payloads. */
export function packUmbPhotoUrl(url: string | null | undefined): string | null {
  const safe = safeHttpsImageUrl(url);
  if (!safe) return null;
  if (safe.startsWith(CF_PLAYER_PREFIX)) return `cf:${safe.slice(CF_PLAYER_PREFIX.length)}`;
  if (safe.startsWith(KZ_PREFIX)) return `kz:${safe.slice(KZ_PREFIX.length)}`;
  return safe;
}

/** Restores packed portrait URLs produced by `packUmbPhotoUrl`. */
export function unpackUmbPhotoUrl(packed: string | null | undefined): string | null {
  if (!packed) return null;
  if (packed.startsWith("cf:")) return `${CF_PLAYER_PREFIX}${packed.slice(3)}`;
  if (packed.startsWith("kz:")) return `${KZ_PREFIX}${packed.slice(3)}`;
  return safeHttpsImageUrl(packed);
}

/**
 * Strips unused upstream strings (`flagUrl`, duplicate tournament titles, raw broadcast IDs)
 * before serializing `UmbMatch[]` into Next.js RSC/HTML payloads.
 */
export function stripUmbMatchForUi(m: UmbMatch): UmbMatch {
  return {
    matchNo: m.matchNo,
    gameNo: m.gameNo,
    stageType: m.stageType,
    stageName: m.stageName,
    groupName: m.groupName,
    tableNo: m.tableNo,
    datetime: m.datetime,
    kickoffIso: m.kickoffIso,
    status: m.status,
    hasRecord: m.hasRecord,
    replayNo: m.replayNo,
    highlightNo: m.highlightNo,
    liveId: m.liveId,
    broadNo: m.broadNo,
    ...(m.broadNo > 0 && m.streamTitle ? { streamTitle: m.streamTitle } : {}),
    ...(m.broadNo > 0 && m.viewers ? { viewers: m.viewers } : {}),
    players: m.players.map((p) => ({
      playerNo: p.playerNo,
      nameEn: p.nameEn,
      nameKo: p.nameKo,
      nick: p.nameEn ? "" : p.nick,
      nationality: p.nationality,
      photoUrl: safeHttpsImageUrl(p.photoUrl),
      flagUrl: null,
      score: p.score,
      innings: p.innings,
      average: p.average,
      highRun1: p.highRun1,
      highRun2: p.highRun2,
      extScore: p.extScore,
      result: p.result,
      brokeFirst: p.brokeFirst,
      ...(p.isTbd ? { isTbd: true } : {}),
    })),
  };
}
