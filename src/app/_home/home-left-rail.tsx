import { mapCircuit, shortTourTitle, shortClubName, leagueAccent } from "./home-format";
import Link from "@/components/ui/link";
import { leagueShort } from "@/lib/normalize";
import { fmtRange } from "@/lib/format";
import { eventArtSrcSet, eventArtUrl } from "@/lib/event-art";
import { SafeImage } from "@/components/ui/safe-image";
import { clubBadge } from "@/components/ui/media";
import { matchTeamByNameOrLogo } from "@/lib/team-links";
import { HomeSeasonLeadersCard } from "@/components/domain/home-season-leaders-card";
import { Scale, Trophy, Users } from "lucide-react";
import type { HomeModel } from "./home-model";

export function HomeLeftRail({ ribbonEvents, seasonLeaderCategories, teamSeason, standings }: HomeModel["leftRail"]) {
  const liveRound = teamSeason?.liveRound ?? null;
  const standingMap = new Map(standings.map((s) => [s.code, s]));
  const clubLogoFor = (code?: string | null, name?: string | null): string | null => {
    const direct = code ? standingMap.get(code.toUpperCase())?.logo : null;
    if (direct) return direct;
    return name ? matchTeamByNameOrLogo(standings, name, null)?.logo ?? null : null;
  };

  return (
    <>
      <section aria-label="Active tournaments and circuits">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Tournaments</h2>
          <Link
            href="/tournaments"
            className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            All stops
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>

        {ribbonEvents.length > 0 && (
          <ul className="divide-y divide-border/80">
            {ribbonEvents.slice(0, 4).map((ev, idx) => (
              <li key={ev.id} className={idx >= 3 ? "max-lg:hidden" : undefined}>
                <Link
                  href={`/schedule/${ev.id}`}
                  className="group -mx-0.5 flex items-start gap-2.5 rounded-md px-1.5 py-2.5 text-foreground transition-colors duration-150 hover:bg-accent/60 hover:text-foreground"
                >
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-125"
                    style={{ backgroundColor: leagueAccent(ev.league) }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[14px] font-medium leading-snug text-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[1.5px]">
                      {shortTourTitle(ev.title)}
                    </div>
                    <div className="mono mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                      <span className="font-medium text-foreground/80">
                        {leagueShort(ev.league) || mapCircuit(ev.league)}
                      </span>
                      <span aria-hidden="true">·</span>
                      {fmtRange(ev.start, ev.end)}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-border pt-3">
          {[
            { href: "/tournaments?league=PBA1", label: "PBA Tour", icon: Trophy },
            { href: "/tournaments?league=LPBA1", label: "LPBA Tour", icon: Trophy },
            { href: "/teams", label: "Team League", icon: Users },
            { href: "/compare", label: "Compare", icon: Scale },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-1.5 rounded-md border border-border/80 bg-secondary/40 px-2.5 py-1.5 text-[12px] font-medium text-muted-foreground transition-[background-color,border-color,color,transform] duration-150 hover:border-foreground/20 hover:bg-accent hover:text-foreground active:scale-[0.98]"
              >
                <Icon className="size-3 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {seasonLeaderCategories.length > 0 && (
        <section aria-label="Season stat leaders" className="border-t border-border pt-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Season Leaders</h2>
            <Link
              href="/records"
              className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
              All
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
              >
                →
              </span>
            </Link>
          </div>
          <HomeSeasonLeadersCard categories={seasonLeaderCategories} />
        </section>
      )}

      <section aria-label="Team League standings" className="border-t border-border pt-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            {teamSeason && liveRound?.라운드 ? `Team League · R${liveRound.라운드}` : "Team League"}
          </h2>
          <Link
            href="/teams"
            className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            Table
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>

        {standings.length > 0 ? (
          <>
            <div className="mb-1 grid grid-cols-[16px_minmax(0,1fr)_36px_26px] items-center gap-2 px-1 text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
              <span className="text-center">#</span>
              <span>Club</span>
              <span className="text-right">W-L</span>
              <span className="text-right">Pts</span>
            </div>
            <ul className="divide-y divide-border/80">
            {standings.slice(0, 6).map((team, idx) => {
              const logo = clubLogoFor(team.code, team.name);
              const badge = clubBadge(team.name, idx);
              const clubLabel = shortClubName(team.shortName || team.name);
              return (
                <li
                  key={team.code}
                  className={`group/team -mx-0.5 grid grid-cols-[16px_minmax(0,1fr)_36px_26px] items-center gap-2 rounded-md px-1.5 py-2 transition-colors duration-150 hover:bg-accent/60 ${idx >= 4 ? "max-lg:hidden" : ""}`}
                >
                  <span
                    className={`mono text-center text-[12px] ${
                      team.rank <= 3
                        ? "font-semibold text-foreground"
                        : "font-medium text-muted-foreground"
                    }`}
                  >
                    {team.rank}
                  </span>
                  <Link
                    href={`/teams/${encodeURIComponent(team.code)}`}
                    className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-foreground hover:text-foreground"
                  >
                    {logo ? (
                      <SafeImage
                        src={eventArtUrl(logo, 20) ?? logo}
                        srcSet={eventArtSrcSet(logo, [40, 60])}
                        alt=""
                        className="size-5 shrink-0 rounded bg-white object-contain p-0.5 ring-1 ring-border transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/team:scale-105"
                        fallback={
                          <span className={`cr ${badge.cls}`} aria-hidden="true">
                            {badge.code}
                          </span>
                        }
                      />
                    ) : (
                      <span className={`cr ${badge.cls}`} aria-hidden="true">
                        {badge.code}
                      </span>
                    )}
                    <span className="truncate transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/team:translate-x-[1.5px]">
                      {clubLabel}
                    </span>
                  </Link>
                  <span className="mono text-right text-[12px] text-muted-foreground">
                    {team.wins}-{team.losses}
                  </span>
                  <span className="mono text-right text-xs font-semibold text-foreground">
                    {team.points}
                  </span>
                </li>
              );
            })}
            </ul>
          </>
        ) : (
          <p className="py-4 text-xs text-muted-foreground">Standings unavailable.</p>
        )}
      </section>
    </>
  );
}
