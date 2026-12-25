import Link from "@/components/ui/link";
import { resultLabel } from "./umb-schedule-params";
import { ArrowRight, PlayCircle, Radio } from "lucide-react";
import type { UmbLiveTable } from "@/lib/umb/types";
import { Card } from "@/components/ui/card";
import { Chip, LiveChip, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime } from "./umb-time";
import {
  describeUmbStage,
  federationLabel,
  formatAvg,
  formatUmbCountdown,
  formatUmbPlayerName,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  soopVodUrl,
  type UmbTzMode,
} from "./umb-format";
import { type PlayerScheduleGroup } from "./umb-schedule-model";

export function PlayerScheduleCard({
  group,
  mode,
  venueTimeZone,
  activeTableByMatchNo,
  nowMs,
  selectedGameNo,
}: {
  group: PlayerScheduleGroup;
  mode: UmbTzMode;
  venueTimeZone: string | null;
  activeTableByMatchNo: Map<number, UmbLiveTable>;
  nowMs: number | null;
  selectedGameNo: number | null;
}) {
  const name = formatUmbPlayerName(group.player);
  const nextCountdown =
    !group.hasLive && group.nextKickoffMs < Number.MAX_SAFE_INTEGER && nowMs
      ? formatUmbCountdown(new Date(group.nextKickoffMs), nowMs)
      : null;

  return (
    <Card className="flex flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {group.player.playerNo > 0 ? (
            <Link
              href={`/umb/players/${group.player.playerNo}`}
              prefetch={false}
              className="shrink-0"
              aria-label={`View ${name} UMB profile`}
            >
              <UmbPlayerAvatar photoUrl={group.player.photoUrl} name={name} size="sm" />
            </Link>
          ) : (
            <UmbPlayerAvatar photoUrl={group.player.photoUrl} name={name} size="sm" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <UmbCountryFlag code={group.player.nationality} />
              <h3 className="truncate text-sm font-semibold text-foreground" title={name}>
                {group.player.playerNo > 0 ? (
                  <Link
                    href={`/umb/players/${group.player.playerNo}`}
                    prefetch={false}
                    className="hover:text-[var(--pba)] hover:underline"
                  >
                    {name}
                  </Link>
                ) : (
                  name
                )}
              </h3>
              {group.pbaCode && (
                <Link
                  href={`/players/${encodeURIComponent(group.pbaCode)}`}
                  prefetch={false}
                  className="shrink-0 rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[12px] font-semibold text-[var(--pba)] hover:underline"
                >
                  PBA ↗
                </Link>
              )}
            </div>
            <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">
              {federationLabel(group.iso2)} · {group.matches.length}{" "}
              {group.matches.length === 1 ? "match" : "matches"}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {group.hasLive ? (
            <LiveChip label="On table" />
          ) : nextCountdown ? (
            <Chip tone="amber" className="font-mono">
              {nextCountdown}
            </Chip>
          ) : null}
        </div>
      </header>

      <ul className="divide-y divide-border/60">
        {group.matches.map(({ match, self, opponent }) => {
          const liveTable = activeTableByMatchNo.get(match.matchNo) ?? null;
          const isLive = isMatchLive(match) || Boolean(liveTable);
          const finished = isMatchFinished(match) && !liveTable;
          const stage = describeUmbStage(match.stageType, match.stageName);
          const oppTbd = isPlayerTbd(opponent);
          const oppName = formatUmbPlayerName(opponent);
          const vodHref = soopVodUrl(match.replayNo);
          const won = finished && self.result === "WIN";

          return (
            <li
              key={`${group.key}-${match.matchNo}`}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs transition-colors hover:bg-accent/40"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                  <UmbKickoffTime
                    kickoffIso={match.kickoffIso}
                    datetime={match.datetime}
                    venueTimeZone={venueTimeZone}
                    mode={mode}
                    showDate
                    className="font-semibold text-foreground"
                  />
                  <span>·</span>
                  <Chip tone="carom" className="px-1.5 py-0 text-[12px]">
                    {stage.label}
                  </Chip>
                  {match.groupName && <span className="font-mono">Grp {match.groupName}</span>}
                  {match.tableNo > 0 && <span className="font-mono">T{match.tableNo}</span>}
                </div>

                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-muted-foreground">vs</span>
                  {oppTbd ? (
                    <span className="italic text-muted-foreground">TBD (Qualifier)</span>
                  ) : opponent && opponent.playerNo > 0 ? (
                    <Link
                      href={`/umb/players/${opponent.playerNo}`}
                      prefetch={false}
                      className="group flex min-w-0 items-center gap-1.5 hover:no-underline"
                      title={oppName}
                    >
                      <UmbPlayerAvatar photoUrl={opponent.photoUrl} name={oppName} size="xs" />
                      <UmbCountryFlag code={opponent.nationality} />
                      <span className="truncate font-medium text-foreground group-hover:text-[var(--pba)] group-hover:underline">
                        {oppName}
                      </span>
                    </Link>
                  ) : (
                    <>
                      <UmbPlayerAvatar photoUrl={opponent?.photoUrl} name={oppName} size="xs" />
                      <UmbCountryFlag code={opponent?.nationality} />
                      <span className="truncate font-medium text-foreground" title={oppName}>
                        {oppName}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {isLive ? (
                  <Link
                    href="/umb/live"
                    prefetch={false}
                    className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-red-700 hover:underline dark:text-red-400"
                  >
                    <Radio className="size-3" aria-hidden="true" />
                    Live
                  </Link>
                ) : finished ? (
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[12px] font-bold uppercase",
                        won
                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                          : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {resultLabel(self.result)}
                    </span>
                    <span className="font-semibold text-foreground">
                      {self.score}–{opponent?.score ?? 0}
                    </span>
                    <span className="hidden text-[12px] text-muted-foreground sm:inline">
                      ({formatAvg(self.average)})
                    </span>
                  </span>
                ) : (
                  <Chip tone="neutral">Upcoming</Chip>
                )}

                {match.hasRecord && (
                  <Link
                    href={`/umb/matches/${match.matchNo}${selectedGameNo ? `?game=${selectedGameNo}` : ""}`}
                    prefetch={false}
                    className="inline-flex items-center gap-0.5 font-medium text-[var(--pba)] hover:underline"
                    title="Open inning scorecard"
                  >
                    <span>Sheet</span>
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                )}
                {vodHref && (
                  <a
                    href={vodHref}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-muted-foreground hover:text-foreground"
                    title="Watch SOOP VOD"
                    aria-label="Watch SOOP VOD"
                  >
                    <PlayCircle className="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
