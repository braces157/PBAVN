/**
 * The live match centre.
 *
 * Two circuits publish "what is on the table right now", on two different
 * hosts, and an earlier version of this module only knew about one of them:
 *
 *   PBA / LPBA tours   app.pbatour.org live board → scorecards by PSTCode
 *   Team League        team.pbatour.org/mob/ko/live.asp → a fixture block with
 *                      club names, sets won, the points in the set being played,
 *                      the player on the table and the broadcast link
 *
 * The tour board answers an empty fragment for a team-league round, so a site
 * that reads only that board reports "no match in play" while a franchise
 * fixture is running. Both surfaces are therefore read, and whichever has a
 * match supplies the feed. The result is a single list of `LiveMatch`, so the
 * board component does not need to know which host answered.
 *
 * Nothing is inferred: a side that the terminal has not named stays unnamed, and
 * a score the page did not publish is null rather than zero.
 */
import { IN_PLAY } from "./scoreboard";
import { getTourLive } from "./live-tour";
import { getTeamLive } from "./live-team";
import type { LiveBout } from "./team-live-parse";

export interface LiveSide {
  name: string;
  memCode?: string | null;
  nation?: string | null;
  photo?: string | null;
  setsWon: number;
  /** Points in the latest set on the table. */
  points: number | null;
  innings: number | null;
  average?: number | null;
  highRun?: number | null;
  /** Active points scored in the current visit, when published by the live board. */
  currentRun?: number | null;
  logo?: string | null;
  /** True when this side broke first in the current set (`선공`). */
  broke?: boolean;
  /** True when this side has already won the latest set. */
  won?: boolean;
}

/** Which feed answered, so the page can say where the numbers come from. */
export type LiveSource = "tour-terminal" | "team-terminal" | "none";

export interface LiveMatch {
  /** A stable key for lists: the scorecard code, or a team fixture identifier. */
  key: string;
  /** The scorecard code for a tour match; empty for a team fixture. */
  pstCode: string;
  watchUrl: string | null;
  sides: LiveSide[];
  /** Index (`0` or `1`) of the side currently in its inning at the table, when determinable. */
  activeSide?: 0 | 1 | null;
  /** The set being played, when the feed says which one. */
  latestSet: { setNo: number; gameType: string | null; target: number | null };
  /** Completed sets, oldest first, as points per side. */
  completedSets: number[][];
  /** "Team League" when the fixture came from the team terminal. */
  competition?: string;
  /** Inferred circuit code from set targets or feed origin (`PBA1`, `LPBA1`, `TLG`). */
  circuit?: "PBA1" | "LPBA1" | "TLG";
  venue?: string | null;
  /** The player (or doubles pair) on the table for each side, when published. */
  players?: (string | null)[];
  /**
   * Games won so far, for a match scored as a series of bouts (a team fixture).
   * Absent for an individual match, whose `setsWon` already is that figure.
   */
  fixtureScore?: number[];
  /** Every bout of a team fixture the terminal lists, newest first. */
  bouts?: LiveBout[];
}

export interface LiveFeed {
  available: boolean;
  matches: LiveMatch[];
  /**
   * False when neither board answered at all. An unreachable scoreboard is not
   * an idle one, and the UI must not print "no match in play" for it.
   */
  reachable: boolean;
  /** Raw text of the tour board, used only when nothing could be read from it. */
  lines: string[];
  fetchedAt: string;
  source: string;
  /** Which surface the matches came from. */
  origin: LiveSource;
}

/** Enough to cover a full 8-table stadium session without dropping live tables. */
const MAX_MATCHES = 8;

async function readLiveFeed(tourCode: string, fresh: boolean): Promise<LiveFeed> {
  const ttl = fresh ? 0 : IN_PLAY;
  const [tour, team] = await Promise.all([getTourLive(tourCode, ttl, MAX_MATCHES), getTeamLive(ttl, MAX_MATCHES)]);
  const matches = [...tour.matches, ...team.matches];
  const surfaces = [
    ...(tour.matches.length ? ["app.pbatour.org scoring terminal"] : []),
    ...(team.matches.length ? ["team.pbatour.org live board"] : []),
  ];
  return {
    available: matches.length > 0,
    reachable: tour.reachable || team.reachable,
    matches,
    lines: tour.lines,
    fetchedAt: new Date().toISOString(),
    source: surfaces.join(" + ") || "app.pbatour.org scoring terminal",
    origin: tour.matches.length ? "tour-terminal" : team.matches.length ? "team-terminal" : "none",
  };
}

/**
 * Concurrent reads of the same wire share one flight.
 *
 * The feed is polled every 20 seconds from every open tab, and the home page
 * reads it in two places (header and wire panel) of one render. The underlying
 * `unstable_cache` stores results but does not single-flight a cold or expired
 * window, so without this guard N simultaneous callers fire N identical fan-outs
 * at the terminals — a dozen upstream requests each. The map holds only the
 * promises in flight; it is empty at rest.
 */
const inFlight = new Map<string, Promise<LiveFeed>>();

export function getLiveFeed(tourCode = "", options: { fresh?: boolean } = {}): Promise<LiveFeed> {
  const fresh = Boolean(options.fresh);
  const flightKey = `${tourCode}:${fresh ? "1" : "0"}`;
  const existing = inFlight.get(flightKey);
  if (existing) return existing;

  const flight = readLiveFeed(tourCode, fresh).finally(() => inFlight.delete(flightKey));
  inFlight.set(flightKey, flight);
  return flight;
}
