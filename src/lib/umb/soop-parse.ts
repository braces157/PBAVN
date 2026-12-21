import type { UmbInningTurn, UmbMatch, UmbMatchPlayer, UmbMatchRecord } from "./types";
import { isRecord, toInt, toStr } from "./json-parse.ts";
import { sanitizeHttpsUrl } from "./soop-catalog-parse.ts";
import { resolveStreamTitle } from "./soop-streams-parse.ts";

export { parseSoopGames, resolveVenueTimeZone, sanitizeHttpsUrl } from "./soop-catalog-parse.ts";
export { mergeStreamsWithLiveMatches, parseSoopLiveStreams } from "./soop-streams-parse.ts";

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

  // If the string already carries an explicit offset/Z, preserve it directly.
  if (/[Zz]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const parsed = new Date(raw.replace(" ", "T"));
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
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

export function soopMatchList(payload: unknown): unknown[] | null {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return null;
  if (Array.isArray(payload.match_list)) return payload.match_list;
  return Array.isArray(payload.list) ? payload.list : null;
}

export function parseSoopMatches(payload: unknown): UmbMatch[] {
  const rawList = soopMatchList(payload) ?? [];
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

/**
 * Extracts official live matches directly from `/api/match/live`'s `official_live_list`
 * so live tables and schedule rows stay fresh even if `/api/game/{id}/matches` is cached.
 */
export function parseSoopOfficialLiveMatches(payload: unknown): UmbMatch[] {
  if (!isRecord(payload) || !Array.isArray(payload.official_live_list)) return [];
  return parseSoopMatches(payload.official_live_list);
}
