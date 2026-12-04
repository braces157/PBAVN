import type { TeamFixture } from "@/lib/pba/team-matches-parse";

export interface ParsedFixtureStamp {
  /** Canonical YYYY-MM-DD calendar date from the timestamp. */
  isoDay: string;
  /** Zero-padded HH:MM clock in KST. */
  clock: string;
  /** Hour (0..23) in KST. */
  hour: number;
  /** Lexicographically sortable timestamp key `YYYY-MM-DD HH:MM`. */
  sortKey: string;
  /**
   * Competition day key (`YYYY-MM-DD`).
   *
   * PBA Team League plays 5 matches per competition day (~12:30 to ~23:30 KST).
   * When the late 5th match goes 7 sets and finishes after midnight (`00:00`–`04:59` KST),
   * upstream records the next calendar date; shifting pre-05:00 finishes back by 1 day
   * keeps all 5 matches of that evening together under their real competition day.
   */
  matchday: string;
  /** True when the recorded timestamp crossed midnight into the early morning. */
  afterMidnight: boolean;
}

export interface MatchdayGroup {
  /** `YYYY-MM-DD` competition day key, or `"tbd"` for undated fixtures. */
  key: string;
  /** 1-based matchday index within the round (`1..9`), or null for undated. */
  dayNumber: number | null;
  /** Human-readable date label, e.g. `"Wed 12 Aug"` or `"Schedule TBA"`. */
  dateLabel: string;
  /** Matches within this day, sorted chronologically. */
  rows: TeamFixture[];
  /** Counts for quick scanning. */
  playedCount: number;
  upcomingCount: number;
}

export interface FixturePointsSummary {
  homePts: number;
  awayPts: number;
  /** True when the match went the full 7 sets (`4–3` / `3–4`, splitting 2–1 pts). */
  isFullDistance: boolean;
}

const STAMP_RE = /^(\d{2}|\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/;

function shiftDate(isoDay: string, deltaDays: number): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Parse a `TeamFixture.playedAt` timestamp (`YYYY-MM-DD HH:MM` or `YY-MM-DD HH:MM`). */
export function parseFixtureStamp(playedAt: string | null | undefined): ParsedFixtureStamp | null {
  if (!playedAt) return null;
  const m = STAMP_RE.exec(playedAt.trim());
  if (!m) return null;
  const year = m[1].length === 2 ? `20${m[1]}` : m[1];
  const month = m[2];
  const day = m[3];
  const hourNum = Number(m[4]);
  const minute = m[5];
  if (!Number.isFinite(hourNum) || hourNum < 0 || hourNum > 23) return null;

  const isoDay = `${year}-${month}-${day}`;
  const hh = String(hourNum).padStart(2, "0");
  const clock = `${hh}:${minute}`;
  const afterMidnight = hourNum < 5;
  const matchday = afterMidnight ? shiftDate(isoDay, -1) : isoDay;

  return {
    isoDay,
    clock,
    hour: hourNum,
    sortKey: `${isoDay} ${clock}`,
    matchday,
    afterMidnight,
  };
}

/** Numeric game-number tiebreaker (`"10"` > `"2"`). */
function numericGameNo(gameNo: string | null | undefined): number {
  if (!gameNo) return Number.MAX_SAFE_INTEGER;
  const n = Number(gameNo);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

/** Chronological comparator for Team League fixtures (timestamp asc, then gameNo asc). */
export function compareFixturesChrono(a: TeamFixture, b: TeamFixture): number {
  const sa = parseFixtureStamp(a.playedAt);
  const sb = parseFixtureStamp(b.playedAt);
  if (sa && sb) {
    if (sa.sortKey !== sb.sortKey) return sa.sortKey < sb.sortKey ? -1 : 1;
  } else if (sa) {
    return -1;
  } else if (sb) {
    return 1;
  }
  return numericGameNo(a.gameNo) - numericGameNo(b.gameNo);
}

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Format `"2026-08-12"` -> `"Wed 12 Aug"` deterministically (locale-independent, SSR-safe). */
export function formatMatchdayDate(isoDay: string): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  if (!y || !m || !d) return isoDay;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = WEEKDAYS_SHORT[dt.getUTCDay()] ?? "";
  const mo = MONTHS_SHORT[dt.getUTCMonth()] ?? "";
  return `${wd} ${d} ${mo}`;
}

/**
 * Group fixtures into chronological Matchdays (`Day 1` … `Day 9`), fixing upstream's
 * pairing-matrix order and midnight rollover.
 *
 * `dayNumbers` are always assigned in true chronological order (`Day 1` = earliest
 * competition day of the round) even when rendered newest-first or filtered to a single club.
 */
export function groupFixturesByMatchday(
  fixtures: TeamFixture[],
  options: {
    /** Pass all round fixtures if `fixtures` is a filtered subset so Day 1..9 numbers stay true. */
    allRoundFixtures?: TeamFixture[];
    /** Display order of day groups: `"asc"` (Day 1 → 9), `"desc"` (Latest first), or `"smart"`. */
    order?: "asc" | "desc" | "smart";
    /** Reference KST date (`YYYY-MM-DD`) used by `"smart"` ordering for in-progress rounds. */
    today?: string;
  } = {},
): MatchdayGroup[] {
  const { allRoundFixtures, order = "asc", today } = options;

  // Build canonical Day 1..N mapping from the full round so filtering by club keeps true Day numbers.
  const universe = allRoundFixtures && allRoundFixtures.length > 0 ? allRoundFixtures : fixtures;
  const canonicalDays = new Set<string>();
  for (const f of universe) {
    const parsed = parseFixtureStamp(f.playedAt);
    if (parsed) canonicalDays.add(parsed.matchday);
  }
  const sortedCanonicalDays = [...canonicalDays].sort();
  const dayNumberMap = new Map<string, number>();
  sortedCanonicalDays.forEach((day, idx) => dayNumberMap.set(day, idx + 1));

  const buckets = new Map<string, TeamFixture[]>();
  const undated: TeamFixture[] = [];

  for (const f of fixtures) {
    const parsed = parseFixtureStamp(f.playedAt);
    if (!parsed) {
      undated.push(f);
      continue;
    }
    const list = buckets.get(parsed.matchday) ?? [];
    list.push(f);
    buckets.set(parsed.matchday, list);
  }

  const dayKeys = [...buckets.keys()].sort();
  const groups: MatchdayGroup[] = dayKeys.map((day) => {
    const rows = [...(buckets.get(day) ?? [])].sort(compareFixturesChrono);
    const playedCount = rows.filter((r) => r.played).length;
    return {
      key: day,
      dayNumber: dayNumberMap.get(day) ?? null,
      dateLabel: formatMatchdayDate(day),
      rows,
      playedCount,
      upcomingCount: rows.length - playedCount,
    };
  });

  let ordered: MatchdayGroup[];
  if (order === "desc") {
    ordered = [...groups].reverse();
  } else if (order === "smart") {
    const hasUpcoming = groups.some((g) => g.upcomingCount > 0);
    const hasPlayed = groups.some((g) => g.playedCount > 0);
    if (hasUpcoming && hasPlayed) {
      // In-progress round: Today & upcoming days chronologically first, then completed days newest first.
      const activeOrFuture = groups.filter((g) => g.upcomingCount > 0 || (today ? g.key >= today : false));
      const pastDone = groups
        .filter((g) => !(g.upcomingCount > 0 || (today ? g.key >= today : false)))
        .reverse();
      ordered = [...activeOrFuture, ...pastDone];
    } else {
      ordered = groups;
    }
  } else {
    ordered = groups;
  }

  if (undated.length > 0) {
    const rows = [...undated].sort(compareFixturesChrono);
    const playedCount = rows.filter((r) => r.played).length;
    ordered.push({
      key: "tbd",
      dayNumber: null,
      dateLabel: "Schedule TBA",
      rows,
      playedCount,
      upcomingCount: rows.length - playedCount,
    });
  }

  return ordered;
}

/** PBA Team League 7-set match points: 4–0/4–1/4–2 = 3–0 pts; 4–3 = 2–1 pts. */
export function fixtureLeaguePoints(fixture: TeamFixture): FixturePointsSummary | null {
  if (!fixture.played) return null;
  const h = fixture.home.sets;
  const a = fixture.away.sets;
  if (h === null || a === null) return null;
  if (h === 4 && a === 3) return { homePts: 2, awayPts: 1, isFullDistance: true };
  if (a === 4 && h === 3) return { homePts: 1, awayPts: 2, isFullDistance: true };
  if (h > a) return { homePts: 3, awayPts: 0, isFullDistance: false };
  if (a > h) return { homePts: 0, awayPts: 3, isFullDistance: false };
  return null;
}

/**
 * Pick the most relevant matchdays for a summary preview (e.g., on `/teams`):
 * - If the round has upcoming fixtures, take the earliest `maxDays` active/upcoming matchdays.
 * - If the round is finished, take the latest `maxDays` matchdays (newest day first).
 */
export function selectPreviewMatchdays(
  fixtures: TeamFixture[],
  maxDays = 2,
): { fixtures: TeamFixture[]; dayRangeLabel: string } {
  const groups = groupFixturesByMatchday(fixtures, { order: "asc" }).filter((g) => g.key !== "tbd");
  if (groups.length === 0) {
    return { fixtures: [...fixtures].sort(compareFixturesChrono).slice(0, 10), dayRangeLabel: "" };
  }

  const upcomingGroups = groups.filter((g) => g.upcomingCount > 0);
  const picked =
    upcomingGroups.length > 0
      ? upcomingGroups.slice(0, maxDays)
      : groups.slice(-maxDays).reverse();

  const dayNums = picked.map((g) => g.dayNumber).filter((n): n is number => n !== null);
  let dayRangeLabel = "";
  if (dayNums.length === 1) {
    dayRangeLabel = `Day ${dayNums[0]}`;
  } else if (dayNums.length > 1) {
    const min = Math.min(...dayNums);
    const max = Math.max(...dayNums);
    dayRangeLabel = upcomingGroups.length > 0 ? `Next up · Days ${min}–${max}` : `Latest · Days ${min}–${max}`;
  }

  return {
    fixtures: picked.flatMap((g) => g.rows),
    dayRangeLabel,
  };
}

/**
 * Select sibling fixtures for a fixture detail page (`/teams/matches/[gameNo]`):
 * prioritizes the other fixtures played on the SAME Matchday, falling back to adjacent days.
 */
export function selectSameDayFixtures(
  roundFixtures: TeamFixture[],
  currentGameNo: string,
  limit = 6,
): { fixtures: TeamFixture[]; dayNumber: number | null; dateLabel: string | null } {
  const groups = groupFixturesByMatchday(roundFixtures, { order: "asc" });
  const currentGroupIdx = groups.findIndex((g) => g.rows.some((r) => r.gameNo === currentGameNo));
  if (currentGroupIdx === -1) {
    return {
      fixtures: roundFixtures
        .filter((f) => f.gameNo && f.gameNo !== currentGameNo)
        .sort(compareFixturesChrono)
        .slice(0, limit),
      dayNumber: null,
      dateLabel: null,
    };
  }

  const sameDay = groups[currentGroupIdx];
  const others = sameDay.rows.filter((r) => r.gameNo && r.gameNo !== currentGameNo);
  return {
    fixtures: others.slice(0, limit),
    dayNumber: sameDay.dayNumber,
    dateLabel: sameDay.key !== "tbd" ? sameDay.dateLabel : null,
  };
}
