"use client";

import Link from "@/components/ui/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  FileBarChart2,
  PlayCircle,
  Radio,
} from "lucide-react";
import type { UmbMatch, UmbMatchPlayer } from "@/lib/umb/types";
import { Card } from "@/components/ui/card";
import { Chip, EmptyState, LiveChip, SectionHeading, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime, UmbTzSwitcher, useUmbTzMode } from "./umb-time";
import {
  describeUmbStage,
  federationLabel,
  formatAvg,
  formatUmbCountdown,
  formatUmbPlayerName,
  isMatchLive,
  isPlayerTbd,
  parseUmbKickoffDate,
  soopVodUrl,
} from "./umb-format";

export type ProfileMatchItem = UmbMatch & {
  tournamentTitle: string;
  venueTimeZone?: string | null;
};

function findSides(
  match: UmbMatch,
  playerNo: number,
): { self: UmbMatchPlayer | null; opponent: UmbMatchPlayer | null } {
  const selfIdx = match.players.findIndex((p) => p.playerNo === playerNo);
  if (selfIdx === -1) {
    return { self: match.players[0] ?? null, opponent: match.players[1] ?? null };
  }
  return {
    self: match.players[selfIdx] ?? null,
    opponent: match.players[selfIdx === 0 ? 1 : 0] ?? null,
  };
}

export function UmbPlayerMatches({
  playerNo,
  countryIso2,
  upcomingMatches,
  recentMatches,
  primaryVenueTimeZone,
}: {
  playerNo: number;
  countryIso2: string;
  upcomingMatches: ProfileMatchItem[];
  recentMatches: ProfileMatchItem[];
  primaryVenueTimeZone: string | null;
}) {
  const { mode, setMode, hydrated } = useUmbTzMode(primaryVenueTimeZone);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const tick = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(tick);
  }, []);

  const countryScheduleHref = countryIso2
    ? `/umb/schedule?country=${encodeURIComponent(countryIso2)}&view=players`
    : "/umb/schedule";

  return (
    <div className="space-y-7">
      {/* Upcoming Schedule */}
      {upcomingMatches.length > 0 && (
        <section aria-label="Upcoming UMB matches">
          <SectionHeading
            eyebrow="Upcoming Schedule"
            title="Scheduled Matches"
            action={
              <Link
                href={countryScheduleHref}
                prefetch={false}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pba)] hover:underline"
              >
                <span>
                  {countryIso2 ? `${federationLabel(countryIso2)} schedule` : "Full schedule"}
                </span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            }
          />

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <UmbTzSwitcher
              mode={mode}
              onChange={setMode}
              venueTimeZone={primaryVenueTimeZone}
              hydrated={hydrated}
            />
          </div>

          <Card className="mt-3 overflow-hidden">
            <ul className="divide-y divide-border/70">
              {upcomingMatches.map((m) => {
                const { opponent } = findSides(m, playerNo);
                const oppTbd = isPlayerTbd(opponent);
                const oppName = formatUmbPlayerName(opponent);
                const live = isMatchLive(m);
                const stage = describeUmbStage(m.stageType, m.stageName);
                const kickoffDate = parseUmbKickoffDate(m.kickoffIso, m.datetime);
                const countdown =
                  !live && kickoffDate && nowMs ? formatUmbCountdown(kickoffDate, nowMs) : null;
                const venueTz = m.venueTimeZone ?? primaryVenueTimeZone;

                return (
                  <li
                    key={m.matchNo}
                    className={cn(
                      "px-4 py-3.5 transition-colors hover:bg-accent/40 sm:px-5",
                      live && "bg-red-500/[0.03]",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {live ? (
                          <LiveChip label={m.tableNo > 0 ? `Live · T${m.tableNo}` : "Live"} />
                        ) : (
                          <UmbKickoffTime
                            kickoffIso={m.kickoffIso}
                            datetime={m.datetime}
                            venueTimeZone={venueTz}
                            mode={mode}
                            showDate
                            className="font-semibold text-foreground"
                          />
                        )}
                        {countdown && <Chip tone="amber">{countdown}</Chip>}
                        <Chip tone="carom">{stage.label}</Chip>
                        {m.groupName && <span className="font-mono">Grp {m.groupName}</span>}
                        {!live && m.tableNo > 0 && <span className="font-mono">· T{m.tableNo}</span>}
                      </div>

                      <Link
                        href={`/umb/tournaments/${m.gameNo}`}
                        prefetch={false}
                        className="max-w-full truncate text-xs font-medium text-muted-foreground hover:text-[var(--pba)] hover:underline"
                      >
                        {m.tournamentTitle}
                      </Link>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5 text-sm">
                        <span className="text-xs font-medium text-muted-foreground">vs</span>
                        {oppTbd ? (
                          <span className="inline-flex items-center gap-1.5 text-xs italic text-muted-foreground">
                            <span className="rounded border border-dashed border-border px-1.5 py-px font-mono text-[12px] not-italic">
                              TBD
                            </span>
                            <span>Qualifier</span>
                          </span>
                        ) : (
                          <Link
                            href={`/umb/players/${opponent!.playerNo}`}
                            prefetch={false}
                            className="group inline-flex min-w-0 items-center gap-2 hover:no-underline"
                          >
                            <UmbPlayerAvatar
                              photoUrl={opponent!.photoUrl}
                              name={oppName}
                              size="xs"
                            />
                            <UmbCountryFlag code={opponent!.nationality} />
                            <span className="truncate font-semibold text-foreground group-hover:text-[var(--pba)] group-hover:underline">
                              {oppName}
                            </span>
                          </Link>
                        )}
                      </div>

                      {live ? (
                        <Link
                          href="/umb/live"
                          prefetch={false}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline dark:text-red-400"
                        >
                          <Radio className="size-3.5" aria-hidden="true" />
                          Watch Live Table
                        </Link>
                      ) : (
                        <Link
                          href={`/umb/tournaments/${m.gameNo}`}
                          prefetch={false}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pba)] hover:underline"
                        >
                          <span>Tournament draw</span>
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}

      {/* Recent Matches */}
      <section aria-label="Recent UMB matches">
        <SectionHeading
          eyebrow="Match Log"
          title="Recent Matches"
          description={
            recentMatches.length > 0
              ? `${recentMatches.length} recent UMB matches across latest stops`
              : undefined
          }
        />

        {upcomingMatches.length === 0 && recentMatches.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <UmbTzSwitcher
              mode={mode}
              onChange={setMode}
              venueTimeZone={primaryVenueTimeZone}
              hydrated={hydrated}
            />
          </div>
        )}

        {recentMatches.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No recent match details loaded"
              description="Recent match records from SOOP Billiards are unavailable or running in offline mode. Career totals above reflect the 2022–2026 UMB archive."
              action={
                <Link
                  href="/umb/schedule"
                  prefetch={false}
                  className="mt-1 inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent hover:no-underline"
                >
                  Browse UMB Schedule
                </Link>
              }
            />
          </div>
        ) : (
          <Card className="mt-3 overflow-hidden">
            <ul className="divide-y divide-border/70">
              {recentMatches.map((m) => {
                const { self, opponent } = findSides(m, playerNo);
                const oppTbd = isPlayerTbd(opponent);
                const oppName = formatUmbPlayerName(opponent);
                const stage = describeUmbStage(m.stageType, m.stageName);
                const vodHref = soopVodUrl(m.replayNo);
                const won = self?.result === "WIN";
                const draw = self?.result === "DRAW";
                const hasShootout = (self?.extScore ?? 0) > 0 || (opponent?.extScore ?? 0) > 0;
                const venueTz = m.venueTimeZone ?? primaryVenueTimeZone;
                const hrLabel =
                  self && self.highRun2 > 0
                    ? `${self.highRun1}/${self.highRun2}`
                    : self && self.highRun1 > 0
                      ? String(self.highRun1)
                      : "—";

                return (
                  <li
                    key={m.matchNo}
                    className="px-4 py-3.5 transition-colors hover:bg-accent/40 sm:px-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/umb/tournaments/${m.gameNo}`}
                          prefetch={false}
                          className="font-medium text-foreground hover:text-[var(--pba)] hover:underline"
                        >
                          {m.tournamentTitle}
                        </Link>
                        <Chip tone="carom">{stage.label}</Chip>
                        {m.groupName && <span className="font-mono">Grp {m.groupName}</span>}
                        {hasShootout && (
                          <Chip tone="amber">
                            SO {self?.extScore ?? 0}–{opponent?.extScore ?? 0}
                          </Chip>
                        )}
                      </div>

                      {(m.kickoffIso || m.datetime) && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="size-3" aria-hidden="true" />
                          <UmbKickoffTime
                            kickoffIso={m.kickoffIso}
                            datetime={m.datetime}
                            venueTimeZone={venueTz}
                            mode={mode}
                            showDate
                          />
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className={cn(
                            "inline-grid size-6 shrink-0 place-items-center rounded-md font-mono text-[12px] font-bold uppercase",
                            won
                              ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                              : draw
                                ? "bg-secondary text-muted-foreground"
                                : "bg-red-500/12 text-red-700 dark:text-red-400",
                          )}
                          title={won ? "Win" : draw ? "Draw" : "Loss"}
                        >
                          {won ? "W" : draw ? "D" : "L"}
                        </span>

                        <span className="font-mono text-base font-bold tabular-nums text-foreground">
                          {self?.score ?? 0}–{opponent?.score ?? 0}
                        </span>

                        <span className="text-xs text-muted-foreground">vs</span>

                        {oppTbd ? (
                          <span className="text-xs italic text-muted-foreground">TBD</span>
                        ) : (
                          <Link
                            href={`/umb/players/${opponent!.playerNo}`}
                            prefetch={false}
                            className="group inline-flex min-w-0 items-center gap-2 hover:no-underline"
                          >
                            <UmbPlayerAvatar
                              photoUrl={opponent!.photoUrl}
                              name={oppName}
                              size="xs"
                            />
                            <UmbCountryFlag code={opponent!.nationality} />
                            <span className="truncate text-sm font-medium text-foreground group-hover:text-[var(--pba)] group-hover:underline">
                              {oppName}
                            </span>
                          </Link>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        {self && (
                          <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                            AVG <strong className="text-foreground">{formatAvg(self.average)}</strong> ·{" "}
                            {self.innings} inn · HR {hrLabel}
                          </span>
                        )}

                        {m.hasRecord && (
                          <Link
                            href={`/umb/matches/${m.matchNo}?game=${m.gameNo}`}
                            prefetch={false}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--pba)] hover:underline"
                          >
                            <FileBarChart2 className="size-3.5" aria-hidden="true" />
                            <span>Scorecard</span>
                          </Link>
                        )}

                        {vodHref && (
                          <a
                            href={vodHref}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground hover:underline"
                          >
                            <PlayCircle className="size-3.5" aria-hidden="true" />
                            <span>VOD</span>
                            <ExternalLink className="size-3 opacity-70" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
