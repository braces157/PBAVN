import { TabLinks } from "@/components/ui/primitives";

export type TeamLeagueTab = "standings" | "fixtures" | "players";

export function TeamLeagueNav({
  active,
  season,
  round,
  className,
}: {
  active: TeamLeagueTab;
  season?: string;
  round?: string;
  className?: string;
}) {
  const buildHref = (basePath: string, includeOverallRound: boolean) => {
    const search = new URLSearchParams();
    if (season) search.set("season", season);
    if (round && (includeOverallRound || round !== "0")) {
      search.set("round", round);
    }
    const qs = search.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const standingsHref = buildHref("/teams", true);
  const fixturesHref = buildHref("/teams/matches", false);
  const playersHref = buildHref("/teams/players", true);

  const activeHref =
    active === "standings"
      ? standingsHref
      : active === "fixtures"
        ? fixturesHref
        : playersHref;

  return (
    <TabLinks
      className={className}
      active={activeHref}
      items={[
        { href: standingsHref, label: "Standings" },
        { href: fixturesHref, label: "Fixtures" },
        { href: playersHref, label: "Players" },
      ]}
    />
  );
}
