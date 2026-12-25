import type { ReactNode } from "react";
import Link from "@/components/ui/link";
import { average, grouped, percent, wonCompact } from "@/lib/format";
import { Trophy } from "lucide-react";
import { InitialsPlate, NationPlate } from "@/components/ui/media";
import { SafeImage } from "@/components/ui/safe-image";
import { FollowButton } from "@/components/ui/follow-button";
import { ShareButton } from "@/components/ui/share-button";
import { cn } from "@/components/ui/primitives";
import type { ProfileModel } from "./profile-model";

export function ProfileHero({ model }: { model: ProfileModel }) {
  const { championships, teamClub, player, league, rate, age, matchesHref } = model;
  return (
    <section
      id="overview"
      className="relative scroll-mt-24 border-b border-zinc-800/80 bg-zinc-950 text-zinc-50"
    >
      <div className="wrap relative">
        <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
          <nav className="flex items-center gap-1.5 text-xs text-zinc-400" aria-label="Breadcrumb">
            <Link href="/players" className="transition-colors hover:text-zinc-100">
              Players
            </Link>
            <span aria-hidden="true" className="text-zinc-700">/</span>
            <Link href={`/players?league=${player.league}`} className="transition-colors hover:text-zinc-100">
              {league.name}
            </Link>
            <span aria-hidden="true" className="text-zinc-700">/</span>
            <span className="text-zinc-200">{player.name}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <FollowButton
              dark
              player={{
                code: player.code,
                name: player.name,
                circuit: league.name,
                nation: player.nation,
              }}
              className="h-10 w-10 rounded-lg sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5 sm:text-xs sm:font-medium sm:after:content-['Follow'] sm:aria-pressed:after:content-['Following']"
            />
            <ShareButton
              dark
              title={`${player.name} — PBA Hub`}
              text={`${player.name} · Career AVG ${average(player.average)}, HR ${grouped(player.highRun)}`}
            />
            <HeroButton href={matchesHref}>Match history</HeroButton>
            <HeroButton href={`/compare?a=${player.code}`} primary>
              Compare H2H
            </HeroButton>
          </div>
        </div>

        <div className="pb-7 pt-5 sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end sm:gap-7 sm:pt-6">
          <div className="flex items-center gap-4 sm:contents">
            <div className="relative shrink-0">
              <div className="relative aspect-[4/5] w-[76px] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 sm:w-[152px]">
                <div className="absolute inset-0">
                  <InitialsPlate name={player.name} dark />
                </div>
                <SafeImage
                  path={player.photoPath}
                  src={player.photoLarge ?? player.photo}
                  width={160}
                  alt=""
                  fetchPriority="high"
                  loading="eager"
                  revealOnLoad
                  className="relative z-10 h-full w-full object-cover object-top"
                  fallback={null}
                />
              </div>
            </div>

            <div className="min-w-0 flex-1 sm:hidden">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.1em] text-zinc-200">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-2 w-2 rounded-full",
                      player.league.startsWith("LPBA")
                        ? "bg-pink-400"
                        : player.league === "PBA2" || player.league === "PBA3"
                          ? "bg-amber-400"
                          : "bg-blue-400",
                    )}
                  />
                  {league.name}
                </span>
                {championships.length > 0 && (
                  <a
                    href="#titles"
                    className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-amber-400"
                  >
                    <Trophy className="h-3 w-3" aria-hidden="true" />
                    {championships.length}
                  </a>
                )}
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                {player.name}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
                {player.nameKo && <span className="font-medium text-zinc-200">{player.nameKo}</span>}
                <NationPlate code={player.nation} dark />
                {age !== null && <span className="font-mono tabular-nums">{age} yrs</span>}
              </p>
            </div>
          </div>

          <div className="min-w-0">
            <div className="hidden sm:block">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold uppercase tracking-[0.1em] text-zinc-200">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-2 w-2 rounded-full",
                      player.league.startsWith("LPBA")
                        ? "bg-pink-400"
                        : player.league === "PBA2" || player.league === "PBA3"
                          ? "bg-amber-400"
                          : "bg-blue-400",
                    )}
                  />
                  {league.name}
                </span>
                <span aria-hidden="true" className="text-zinc-700">/</span>
                <span className="font-mono text-[12px] uppercase tracking-wider text-zinc-400">
                  {player.gender === "F" ? "Women" : "Men"}
                </span>
                {teamClub && (
                  <>
                    <span aria-hidden="true" className="text-zinc-700">·</span>
                    <Link
                      href={`/teams/${encodeURIComponent(teamClub.teamCode)}?season=${encodeURIComponent(teamClub.seasonCode)}`}
                      className="inline-flex items-center gap-1 font-medium text-zinc-300 underline-offset-4 transition-colors hover:text-white hover:underline"
                    >
                      <span>{teamClub.teamName}</span>
                      <span aria-hidden="true" className="text-[12px] text-zinc-400">↗</span>
                    </Link>
                  </>
                )}
                {championships.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-zinc-700">·</span>
                    <a
                      href="#titles"
                      className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-amber-400 underline-offset-4 transition-colors hover:text-amber-300 hover:underline"
                    >
                      <Trophy className="h-3 w-3" aria-hidden="true" />
                      {championships.length} {championships.length === 1 ? "title" : "titles"}
                    </a>
                  </>
                )}
              </div>

              <h1 className="mt-2.5 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                {player.name}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-zinc-400">
                {player.nameKo && <span className="font-medium text-zinc-200">{player.nameKo}</span>}
                <NationPlate code={player.nation} dark />
                {age !== null && <span className="font-mono text-xs tabular-nums">{age} yrs</span>}
                <span className="font-mono text-xs tabular-nums text-zinc-400">ID {player.code}</span>
              </p>
            </div>
            {teamClub && (
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 sm:hidden">
                <Link
                  href={`/teams/${encodeURIComponent(teamClub.teamCode)}?season=${encodeURIComponent(teamClub.seasonCode)}`}
                  className="inline-flex items-center gap-1 font-medium text-zinc-300 hover:text-white"
                >
                  <span>{teamClub.teamName}</span>
                  <span aria-hidden="true" className="text-[12px]">↗</span>
                </Link>
                <span aria-hidden="true" className="text-zinc-700">·</span>
                <span className="font-mono text-[12px] tabular-nums">ID {player.code}</span>
              </div>
            )}

            <dl className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60 sm:mt-5 lg:grid-cols-5">
              <HeroStat label="Career avg" value={average(player.average)} highlight />
              <HeroStat label="High run" value={grouped(player.highRun)} />
              <HeroStat label="Win rate" value={percent(rate, 1)} hint={`${player.wins}W – ${player.losses}L`} />
              <HeroStat
                label="Career prize"
                value={wonCompact(player.prize)}
                hint={player.prizeRank > 0 ? `Rank #${player.prizeRank}` : undefined}
              />
              <HeroStat
                label="Ranking pts"
                value={grouped(player.points)}
                hint={player.pointsRank > 0 ? `Rank #${player.pointsRank}` : undefined}
              />
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroButton({ href, children, primary = false }: { href: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-10 items-center rounded-lg px-3 text-xs font-medium transition-colors hover:no-underline sm:h-8",
        primary
          ? "bg-white text-zinc-950 hover:bg-zinc-200"
          : "border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:text-white",
      )}
    >
      {children}
    </Link>
  );
}

function HeroStat({
  label,
  value,
  hint,
  highlight = false,
}: {
  label: string;
  value: string;
  hint?: string;
  highlight?: boolean;
}) {
  return (
    <div className="border-b border-r border-zinc-800 px-4 py-3.5 even:border-r-0 last:col-span-2 last:border-b-0 last:border-r-0 lg:border-b-0 lg:even:border-r lg:last:col-span-1">
      <dt className="text-[12px] font-medium uppercase tracking-wider text-zinc-400">{label}</dt>
      <dd
        className={cn(
          "mt-1 font-mono text-2xl font-semibold leading-none tabular-nums",
          highlight ? "text-emerald-400" : "text-white",
        )}
      >
        {value}
      </dd>
      {hint && <dd className="mt-1 font-mono text-[12px] tabular-nums text-zinc-400">{hint}</dd>}
    </div>
  );
}
