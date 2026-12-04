"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, Clock, Star, X } from "lucide-react";
import type { LiveMatch } from "@/lib/pba/live";
import type { UpcomingLite } from "@/app/api/upcoming/route";
import { flagClass } from "@/lib/flag";
import { useFollowing, type FollowedPlayer } from "@/lib/following";
import { formatKickoffDisplay, playScoreChime, useLiveAlerts, useLocale, useTimeMode } from "@/lib/prefs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

function normName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/\s+/g, " ");
}

function initialsAlias(fullName: string): string | null {
  const parts = normName(fullName).split(" ").filter(Boolean);
  if (parts.length < 2) return null;
  const surname = parts[parts.length - 1];
  const given = parts
    .slice(0, -1)
    .flatMap((part) => part.split("-"))
    .filter(Boolean);
  if (given.length < 2) return null;
  return `${given.map((p) => p[0]).join("")} ${surname}`;
}

function findLiveStatus(player: FollowedPlayer, liveMatches: LiveMatch[]) {
  const needle = normName(player.name);
  const alias = initialsAlias(player.name);
  for (const m of liveMatches) {
    const idx = m.sides.findIndex((s) => {
      if (s.memCode && player.code && s.memCode === player.code) return true;
      const n = normName(s.name);
      if (n === needle) return true;
      if (alias && n === alias) return true;
      return false;
    });
    if (idx !== -1) {
      const opp = m.sides[idx === 0 ? 1 : 0];
      const self = m.sides[idx];
      const setsA = m.fixtureScore ? m.fixtureScore[idx] : self?.setsWon ?? 0;
      const setsB = m.fixtureScore ? m.fixtureScore[idx === 0 ? 1 : 0] : opp?.setsWon ?? 0;
      return {
        pstCode: m.pstCode,
        opponent: opp?.name ?? "Opponent",
        score: `${self?.points ?? setsA}–${opp?.points ?? setsB}`,
        sets: `${setsA}–${setsB}`,
      };
    }
  }
  return null;
}

function findUpcomingStatus(player: FollowedPlayer, upcoming: UpcomingLite[]) {
  const needle = normName(player.name);
  const alias = initialsAlias(player.name);
  for (const m of upcoming) {
    const idx = m.sides.findIndex((s) => {
      if (s.memCode && player.code && s.memCode === player.code) return true;
      const n = normName(s.name);
      if (n === needle) return true;
      if (alias && n === alias) return true;
      return false;
    });
    if (idx !== -1) {
      const opp = m.sides[idx === 0 ? 1 : 0];
      return {
        day: m.day,
        iso: m.iso,
        clock: m.clock,
        round: m.round,
        opponent: opp?.name ?? "TBD",
        href: m.href,
      };
    }
  }
  return null;
}

export function FollowingPopover({ liveMatches }: { liveMatches: LiveMatch[] }) {
  const [open, setOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<UpcomingLite[]>([]);
  const { players, remove, clear } = useFollowing();
  const { enabled: alertsOn, toggleAlerts } = useLiveAlerts();
  const { timeMode, hydrated: timeHydrated } = useTimeMode();
  const { t } = useLocale();
  const prevLiveCodesRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!open || players.length === 0 || upcoming.length > 0) return;
    fetch("/api/upcoming")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { matches?: UpcomingLite[] } | null) => {
        if (data && Array.isArray(data.matches)) setUpcoming(data.matches);
      })
      .catch(() => {});
  }, [open, players.length, upcoming.length]);

  useEffect(() => {
    if (!alertsOn || players.length === 0) {
      prevLiveCodesRef.current = null;
      return;
    }
    const activeNow = new Map<
      string,
      { player: FollowedPlayer; live: NonNullable<ReturnType<typeof findLiveStatus>> }
    >();
    for (const p of players) {
      const live = findLiveStatus(p, liveMatches);
      if (live) activeNow.set(p.code, { player: p, live });
    }
    if (prevLiveCodesRef.current !== null) {
      for (const [code, { player, live }] of activeNow) {
        if (!prevLiveCodesRef.current.has(code)) {
          playScoreChime();
          if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            try {
              new Notification(`${player.name} is LIVE`, {
                body: `vs ${live.opponent} · ${live.score} (Sets ${live.sets})`,
              });
            } catch {}
          }
        }
      }
    }
    prevLiveCodesRef.current = new Set(activeNow.keys());
  }, [alertsOn, liveMatches, players]);

  const liveFollowedCount = players.reduce(
    (acc, p) => acc + (findLiveStatus(p, liveMatches) ? 1 : 0),
    0,
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 px-2.5 text-xs font-medium sm:px-3"
          aria-label="Followed players watchlist"
        >
          <Star className={`size-3.5 ${players.length > 0 ? "fill-amber-500 text-amber-500" : "text-muted-foreground"}`} />
          <span className="hidden md:inline">{t("Following")}</span>
          {players.length > 0 && (
            <span className="mono rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-semibold text-foreground">
              {players.length}
            </span>
          )}
          {liveFollowedCount > 0 && (
            <span className="size-1.5 rounded-full bg-red-500" aria-label={`${liveFollowedCount} live`} />
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="p-0" align="end">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
          <span className="text-xs font-semibold text-foreground">{t("Following")}</span>
          <div className="flex items-center gap-2">
            {players.length > 0 && (
              <button
                type="button"
                onClick={() => void toggleAlerts()}
                title={t("Live alerts")}
                aria-pressed={alertsOn}
                className={`inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                  alertsOn
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {alertsOn ? <Bell className="size-3" /> : <BellOff className="size-3" />}
                <span>{alertsOn ? "Alerts on" : "Alerts"}</span>
              </button>
            )}
            {players.length > 0 && (
              <button
                type="button"
                onClick={clear}
                className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Clear all
              </button>
            )}
          </div>
        </div>

        {players.length === 0 ? (
          <div className="px-4 py-6 text-center">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Star any player in World Rankings or search to track their live &amp; upcoming matches here.
            </p>
            <Button variant="outline" size="sm" asChild className="mt-3">
              <Link href="/rankings" onClick={() => setOpen(false)}>
                Browse Rankings
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="max-h-[320px] divide-y divide-border overflow-y-auto">
            {players.map((player) => {
              const live = findLiveStatus(player, liveMatches);
              const nextMatch = !live ? findUpcomingStatus(player, upcoming) : null;
              const nextTime = nextMatch
                ? formatKickoffDisplay(nextMatch.clock, {
                    isoDay: nextMatch.iso,
                    mode: timeMode,
                    hydrated: timeHydrated,
                  })
                : null;
              return (
                <li key={player.code} className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-accent/50">
                  <Link
                    href={nextMatch?.href ?? `/players/${encodeURIComponent(player.code)}`}
                    onClick={() => setOpen(false)}
                    className="flex min-w-0 flex-1 items-center gap-2"
                  >
                    <i className={flagClass(player.nation)} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">{player.name}</span>
                      {live ? (
                        <span className="block truncate text-[11px] text-muted-foreground">
                          vs {live.opponent} · Sets {live.sets}
                        </span>
                      ) : nextMatch ? (
                        <span
                          className="flex items-center gap-1 truncate text-[11px] text-muted-foreground"
                          title={nextTime?.title}
                        >
                          <Clock className="size-3 shrink-0 text-[var(--pba)]" aria-hidden="true" />
                          <span className="mono font-medium text-foreground/85" suppressHydrationWarning>
                            {nextMatch.day === "tomorrow" ? "Tmrw" : "Today"} {nextTime?.primary}
                          </span>
                          <span className="truncate">vs {nextMatch.opponent}</span>
                        </span>
                      ) : (
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {player.circuit || "PBA Tour"}
                        </span>
                      )}
                    </span>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {live && (
                      <Link href={live.pstCode ? `/matches/${live.pstCode}?live=1` : "/live"} onClick={() => setOpen(false)}>
                        <Badge variant="live" className="mono">
                          {live.score}
                        </Badge>
                      </Link>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-muted-foreground hover:text-foreground"
                      onClick={() => remove(player.code)}
                      aria-label={`Unfollow ${player.name}`}
                      title={`Unfollow ${player.name}`}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
