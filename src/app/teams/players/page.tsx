import type { Metadata } from "next";
import { getTeamLeagueRounds, getTeamLeagueSeasons, getTeamPlayerStats, trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { getPlayerNameIndex, resolveOfficialTeamPlayer, teamLeagueTitle } from "@/lib/pba/service";
import { normalizeTeamPlayer, type TeamPlayer } from "@/lib/normalize";
import { percent, average, grouped } from "@/lib/format";
import { normalizeNationCode } from "@/lib/flag";
import { photoUrl } from "@/lib/photo";
import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { TeamLeagueNav } from "@/components/domain/team-league-nav";
import { DataTable, type CellValue, type TableColumn, type TableRow } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/primitives";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "Team league player stats",
  description:
    "Every PBA Team League player ranked by average, win rate, high run and set record for the selected round.",
  alternates: { canonical: "/teams/players" },
  openGraph: {
    title: "Team League Player Stats — PBA Hub",
    description:
      "Every PBA Team League player ranked by average, win rate, high run and set record for the selected round.",
    type: "website",
  },
};

const SORT_ACCESSORS: Record<SortKey, (player: TeamPlayer) => number> = {
  average: (p) => p.average,
  winRate: (p) => p.winRate,
  highRun: (p) => p.highRun,
  points: (p) => p.pointsFor,
  matches: (p) => p.sets,
  bank: (p) => p.bankShotRate,
};

type SortKey = "average" | "winRate" | "highRun" | "points" | "matches" | "bank";

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  KOREA: "KOR",
  "SOUTH KOREA": "KOR",
  "REPUBLIC OF KOREA": "KOR",
  대한민국: "KOR",
  한국: "KOR",
  VIETNAM: "VIE",
  베트남: "VIE",
  SPAIN: "ESP",
  스페인: "ESP",
  TURKEY: "TUR",
  TURKIYE: "TUR",
  튀르키예: "TUR",
  터키: "TUR",
  BELGIUM: "BEL",
  벨기에: "BEL",
  JAPAN: "JPN",
  일본: "JPN",
  CAMBODIA: "CAM",
  캄보디아: "CAM",
  GREECE: "GRE",
  그리스: "GRE",
  COLOMBIA: "COL",
  콜롬비아: "COL",
  NETHERLANDS: "NED",
  네덜란드: "NED",
  ECUADOR: "ECU",
  에콰도르: "ECU",
  ITALY: "ITA",
  이탈리아: "ITA",
  GERMANY: "GER",
  독일: "GER",
  FRANCE: "FRA",
  프랑스: "FRA",
  USA: "USA",
  "UNITED STATES": "USA",
  미국: "USA",
  CHINA: "CHN",
  중국: "CHN",
};

function toNationCode(raw: string | null | undefined): string | undefined {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "—") return undefined;
  const upper = trimmed.toUpperCase();
  const mapped = COUNTRY_NAME_TO_CODE[upper] ?? COUNTRY_NAME_TO_CODE[trimmed];
  return normalizeNationCode(mapped ?? upper) ?? undefined;
}

/** Numeric W–L sort key: prioritizes higher wins, then fewer losses on ties. */
function wlSortValue(wins: number, losses: number): number {
  return wins * 1000 - losses;
}

function columnsFor(): TableColumn[] {
  return [
    { id: "player", label: "Player", align: "left" },
    { id: "team", label: "Team", align: "left", shortLabel: "Team", hideBelow: "sm" },
    { id: "average", label: "Avg", numeric: true, defaultDirection: "desc" },
    { id: "winRate", label: "Win%", numeric: true, defaultDirection: "desc" },
    { id: "highRun", label: "HR", numeric: true, hideBelow: "sm", defaultDirection: "desc" },
    { id: "points", label: "Pts", shortLabel: "Pts", numeric: true, hideBelow: "lg", defaultDirection: "desc" },
    { id: "matches", label: "Sets", shortLabel: "Sets", numeric: true, hideBelow: "md", defaultDirection: "desc" },
    { id: "sets", label: "W–L", align: "right", numeric: true, hideBelow: "md", defaultDirection: "desc" },
    { id: "singles", label: "Singles", align: "right", numeric: true, hideBelow: "lg", defaultDirection: "desc" },
    { id: "doubles", label: "Doubles", align: "right", numeric: true, hideBelow: "xl", defaultDirection: "desc" },
    { id: "bank", label: "Bank%", shortLabel: "Bank%", numeric: true, hideBelow: "xl", defaultDirection: "desc" },
  ];
}

function rowsFor(players: TeamPlayer[], seasonCode: string, roundCode: string): TableRow[] {
  return players.map((player) => {
    const teamHref = player.teamCode
      ? `/teams/${encodeURIComponent(player.teamCode)}?season=${encodeURIComponent(seasonCode)}&round=${encodeURIComponent(roundCode)}`
      : null;
    const nationCode = toNationCode(player.nation);
    const cells: Record<string, CellValue> = {
      player: {
        kind: "person",
        href: `/players/${player.code}`,
        name: player.name,
        sub: `${nationCode ?? player.nation}${player.team ? ` · ${player.team}` : ""}${player.isCaptain ? " · C" : ""}`,
        photo: photoUrl(player.photoPath, 96) ?? player.photo,
      },
      team: teamHref ? { kind: "link", href: teamHref, text: player.team } : player.team,
      average: average(player.average),
      winRate: percent(player.winRate),
      highRun: player.highRun,
      points: grouped(player.pointsFor),
      matches: player.sets,
      sets: `${player.setWins}–${player.setLosses}`,
      singles: `${player.singlesWins}–${player.singlesLosses}`,
      doubles: `${player.doublesWins}–${player.doublesLosses}`,
      bank: percent(player.bankShotRate),
    };
    return {
      key: player.code || `${player.name}-${player.team}`,
      href: player.code ? `/players/${player.code}` : undefined,
      linkLabel: `Open ${player.name}`,
      cells,
      searchText: `${player.name} ${player.team} ${nationCode ?? player.nation}`,
      nationCode,
      sortValues: {
        average: player.average,
        winRate: player.winRate,
        highRun: player.highRun,
        points: player.pointsFor,
        matches: player.sets,
        sets: wlSortValue(player.setWins, player.setLosses),
        singles: wlSortValue(player.singlesWins, player.singlesLosses),
        doubles: wlSortValue(player.doublesWins, player.doublesLosses),
        bank: player.bankShotRate,
      },
    };
  });
}

interface PageProps {
  searchParams: Promise<{ season?: string; round?: string; sort?: string; team?: string }>;
}

export default async function TeamPlayersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const loaded = await trackFailures(async () => {
    const seasons = await getTeamLeagueSeasons();
    const season = seasons.find((s) => s.시즌코드 === params.season) ?? seasons[0] ?? null;
    if (!season) {
      return {
        seasons,
        season: null,
        rounds: [],
        round: null,
        isOverall: false,
        raw: [],
        failures: getRequestFailures(),
      };
    }

    const rounds = await getTeamLeagueRounds(season.리그코드);
    const isOverall = params.round === "0";
    const round = isOverall
      ? null
      : rounds.find((r) => String(r.라운드코드) === params.round) ??
        rounds.find((r) => r.진행상황 === "진행중") ??
        rounds[0] ??
        null;
    const roundCode = round ? String(round.라운드코드) : "0";
    const raw = await getTeamPlayerStats({
      seasonCode: season.시즌코드,
      leagueCode: String(season.리그코드),
      roundCode,
    });
    return { seasons, season, rounds, round, isOverall, raw, failures: getRequestFailures() };
  });

  const { seasons, season, rounds, round, isOverall, raw, failures } = loaded;

  if (!season) {
    return (
      <>
        <PageHeader failures={failures} eyebrow="Team league" title="Player Statistics" />
        <div className="wrap py-10">
          <EmptyState title="No team league season published" />
        </div>
      </>
    );
  }

  const roundCode = round ? String(round.라운드코드) : "0";
  const nameIndex = getPlayerNameIndex();
  const allPlayers = raw.map(normalizeTeamPlayer).map((p) => resolveOfficialTeamPlayer(p, nameIndex));
  const teams = [...new Set(allPlayers.map((p) => p.team))].sort();
  const teamFilter = params.team && teams.includes(params.team) ? params.team : "";
  const filtered = teamFilter ? allPlayers.filter((p) => p.team === teamFilter) : allPlayers;

  const sortKey: SortKey = params.sort && params.sort in SORT_ACCESSORS ? (params.sort as SortKey) : "average";
  const accessor = SORT_ACCESSORS[sortKey];
  const players = [...filtered].sort((a, b) => accessor(b) - accessor(a));

  return (
    <>
      <PageHeader
        failures={failures}
        eyebrow="Team league"
        title="Player Statistics"
        description={`${teamLeagueTitle(season.시즌명)}${isOverall ? " · Overall Season" : round ? ` · Round ${round.라운드}` : ""} · ${allPlayers.length} players across ${teams.length} clubs`}
      >
        <div className="flex flex-col gap-3">
          <TeamLeagueNav active="players" season={season.시즌코드} round={roundCode} />
          <div className="flex flex-col gap-2">
            <FilterRow
              label="Season"
              basePath="/teams/players"
              paramKey="season"
              active={season.시즌코드}
              params={{}}
              options={seasons.map((s) => ({ value: s.시즌코드, label: s.시즌명 }))}
            />
            {rounds.length > 0 && (
              <FilterRow
                label="Round"
                basePath="/teams/players"
                paramKey="round"
                active={isOverall ? "0" : round ? String(round.라운드코드) : "0"}
                params={{ season: season.시즌코드, team: teamFilter || undefined }}
                options={[
                  { value: "0", label: "Overall" },
                  ...[...rounds]
                    .sort((a, b) => a.라운드 - b.라운드)
                    .map((r) => ({
                      value: String(r.라운드코드),
                      label: `${r.포스트여부 === "Y" ? "PO " : ""}R${r.라운드}`,
                    })),
                ]}
              />
            )}
            {teams.length > 0 && (
              <FilterRow
                label="Team"
                basePath="/teams/players"
                paramKey="team"
                active={teamFilter}
                params={{ season: season.시즌코드, round: roundCode }}
                options={[{ value: "", label: "All teams" }, ...teams.map((t) => ({ value: t, label: t }))]}
              />
            )}
          </div>
        </div>
      </PageHeader>

      <div className="wrap py-6">
        <DataTable
          key={`${season.시즌코드}-${roundCode}-${sortKey}-${teamFilter}`}
          payload={{
            columns: columnsFor(),
            rows: rowsFor(players, season.시즌코드, roundCode),
            initialSort: { id: sortKey, direction: "desc" },
            maxHeight: "76vh",
            searchable: true,
            searchPlaceholder: "Search players or teams…",
            nationFilter: true,
          }}
          empty="No players match these filters."
        />

        <p className="mt-3 text-xs text-muted-foreground">
          Averages combine singles, doubles and mixed-doubles sets for{" "}
          {isOverall ? "the full season" : "the selected round"}.
        </p>
      </div>
    </>
  );
}
