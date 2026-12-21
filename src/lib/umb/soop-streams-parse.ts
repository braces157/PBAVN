import type { UmbLiveFeed, UmbLiveStream, UmbMatch } from "./types";
import { isRecord, toInt, toStr, type JsonRecord } from "./json-parse.ts";
import { decodeHtml } from "./html-parse.ts";

export function resolveStreamTitle(raw: JsonRecord): string {
  const direct = decodeHtml(toStr(raw.broad_title));
  if (direct) return direct;
  const translation = toStr(raw.translation_broad_title);
  if (translation) {
    try {
      const parsed = JSON.parse(translation) as Record<string, unknown>;
      const fallback = toStr(parsed.en_US) || toStr(parsed.origin) || toStr(parsed.ko_KR);
      if (fallback) return decodeHtml(fallback);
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
