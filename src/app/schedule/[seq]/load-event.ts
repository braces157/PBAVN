import { cache } from "react";
import { getRanking, getTournamentDetail, trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { getEventMatches, type BracketMatch } from "@/lib/pba/bracket";
import { getEventTeamFixtures } from "@/lib/pba/service";
import { calendarEvent } from "@/lib/pba/calendar";
import { getLiveFeed } from "@/lib/pba/live";
import type { RawRankingRow } from "@/lib/pba/types";
import { detailCalendarEntry } from "./event-model";

export type Tab = "fixtures" | "bracket" | "standings" | "overview";

export const loadDetail = cache((seq: string) => getTournamentDetail(seq));

export async function loadEvent(seq: string, search: { tab?: string; all?: string }) {
  const calendarMatch = calendarEvent(seq);
  const { detail, liveFeedMaybe, initFailures } = await trackFailures(async () => {
    const [detail, liveFeedMaybe] = await Promise.all([
      loadDetail(seq),
      calendarMatch?.status === "live" ? getLiveFeed() : Promise.resolve(null),
    ]);
    return { detail, liveFeedMaybe, initFailures: getRequestFailures() };
  });
  const entry = calendarMatch ?? (detail ? detailCalendarEntry(detail, seq) : null);
  if (!entry) return null;

  const showAll = search.all === "1";
  const isTeamLeague = entry.league === "TLG";
  const defaultTab: Tab = isTeamLeague ? "fixtures" : "bracket";
  const tab: Tab =
    search.tab === "overview"
      ? "overview"
      : search.tab === "standings"
        ? "standings"
        : isTeamLeague && (search.tab === "fixtures" || search.tab === "results")
          ? "fixtures"
          : defaultTab;

  const matchCode = detail && /^\d+$/.test(detail.MATCH_CODE ?? "") ? detail.MATCH_CODE : "";

  const { teamEvent, matches, feed, eventRankings, dataFailures } = await trackFailures(async () => {
    const [teamEvent, matches, feed, eventRankings] = await Promise.all([
      isTeamLeague && matchCode
        ? getEventTeamFixtures({ matchCode, seasonCode: entry.season })
        : Promise.resolve(null),
      !isTeamLeague && matchCode
        ? getEventMatches(matchCode, { settled: entry.status === "completed", league: entry.league })
        : Promise.resolve([] as BracketMatch[]),
      liveFeedMaybe
        ? Promise.resolve(liveFeedMaybe)
        : entry.status === "live"
          ? getLiveFeed()
          : Promise.resolve(null),
      !isTeamLeague && matchCode && tab === "standings"
        ? getRanking({
            kind: "prize",
            leagueCode: entry.league,
            season: entry.season,
            tourCode: matchCode,
          })
            .then((rows) =>
              rows.length > 0
                ? rows
                : getRanking({
                    kind: "point",
                    leagueCode: entry.league,
                    season: entry.season,
                    tourCode: matchCode,
                  }),
            )
            .catch(() => [] as RawRankingRow[])
        : Promise.resolve([] as RawRankingRow[]),
    ]);
    return { teamEvent, matches, feed, eventRankings, dataFailures: getRequestFailures() };
  });
  const failures = Array.from(new Set([...initFailures, ...dataFailures]));

  return {
    seq, entry, detail, showAll, isTeamLeague, tab, matchCode,
    teamEvent, matches, feed, eventRankings, failures,
  };
}

export type EventData = NonNullable<Awaited<ReturnType<typeof loadEvent>>>;
