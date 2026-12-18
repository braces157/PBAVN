"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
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

const UPCOMING_TTL_MS = 120_000;

export function FollowingPopover({ liveMatches }: { liveMatches: LiveMatch[] }) {
  const [open, setOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<UpcomingLite[]>([]);
  const [upcomingLoading, setUpcomingLoading] = useState(false);
  const [upcomingError, setUpcomingError] = useState(false);
  const [clearedBackup, setClearedBackup] = useState<FollowedPlayer[] | null>(null);
  const [notifBlocked, setNotifBlocked] = useState(false);
  const { players, toggle, remove, clear } = useFollowing();
  const { enabled: alertsOn, toggleAlerts } = useLiveAlerts();
  const { timeMode, hydrated: timeHydrated } = useTimeMode();
  const { t } = useLocale();
  const prevLiveCodesRef = useRef<Set<string> | null>(null);
  const upcomingFetchedAtRef = useRef(0);
  const upcomingInFlightRef = useRef(false);

  const loadUpcoming = useCallback(async (force = false) => {
    if (upcomingInFlightRef.current) return;
    if (!force && Date.now() - upcomingFetchedAtRef.current < UPCOMING_TTL_MS) return;
    upcomingInFlightRef.current = true;
    setUpcomingLoading(true);
    setUpcomingError(false);
    try {
      const res = await fetch("/api/upcoming");
      if (!res.ok) {
        setUpcomingError(true);
        return;
      }
      const data = (await res.json()) as { matches?: UpcomingLite[] } | null;
      if (data && Array.isArray(data.matches)) {
        setUpcoming(data.matches);
        upcomingFetchedAtRef.current = Date.now();
      } else {
        setUpcomingError(true);
      }
    } catch {
      setUpcomingError(true);
    } finally {
      upcomingInFlightRef.current = false;
      setUpcomingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || players.length === 0) return;
    void loadUpcoming(false);
  }, [open, players.length, loadUpcoming]);

  useEffect(() => {
    if (players.length > 0 && clearedBackup) {
      setClearedBackup(null);
    }
  }, [players.length, clearedBackup]);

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

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setClearedBackup(null);
      setNotifBlocked(false);
    }
  };

  const handleToggleAlerts = async () => {
    if (!alertsOn && typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "denied") {
        setNotifBlocked(true);
        return;
      }
    }
    setNotifBlocked(false);
    const wasOff = !alertsOn;
    await toggleAlerts();
    if (
      wasOff &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "denied"
    ) {
      await toggleAlerts();
      setNotifBlocked(true);
    }
  };

  const handleClearAll = () => {
    setClearedBackup([...players]);
    clear();
  };

  const handleUndoClear = () => {
    if (!clearedBackup) return;
    for (const player of [...clearedBackup].reverse()) {
      toggle(player);
    }
    setClearedBackup(null);
  };

  const liveFollowedCount = players.reduce(
    (acc, p) => acc + (findLiveStatus(p, liveMatches) ? 1 : 0),
    0,
  );
  const triggerAriaLabel =
    players.length > 0
      ? `Followed players watchlist (${players.length}${liveFollowedCount > 0 ? `, ${liveFollowedCount} live` : ""})`
      : "Followed players watchlist";

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-10 min-w-10 gap-1.5 px-2.5 text-xs font-medium sm:h-9 sm:min-w-9 sm:px-3"
          aria-label={triggerAriaLabel}
        >
          <Star
            className={`size-3.5 ${
              players.length > 0
                ? "fill-amber-600 text-amber-600 dark:fill-amber-400 dark:text-amber-400"
                : "text-muted-foreground"
            }`}
            aria-hidden="true"
          />
          <span className="hidden 2xl:inline">{t("Following")}</span>
          {players.length > 0 && (
            <span className="mono rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-semibold text-foreground">
              {players.length}
            </span>
          )}
          {liveFollowedCount > 0 && (
            <span className="size-1.5 rounded-full bg-red-600 dark:bg-red-500" aria-hidden="true" />
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="p-0" align="end">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2">
          <span className="text-xs font-semibold text-foreground">{t("Following")}</span>
          <div className="flex items-center gap-1">
            {players.length > 0 && (
              <button
                type="button"
                onClick={() => void handleToggleAlerts()}
                title={t("Live alerts")}
                aria-pressed={alertsOn}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors sm:min-h-7 ${
                  alertsOn
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {alertsOn ? <Bell className="size-3" aria-hidden="true" /> : <BellOff className="size-3" aria-hidden="true" />}
                <span>{alertsOn ? "Alerts on" : "Alerts"}</span>
              </button>
            )}
            {players.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex min-h-9 cursor-pointer items-center rounded px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:min-h-7"
              >
                Clear all
              </button>
            )}
          </div>
        </div>

        {notifBlocked && (
          <div
            role="status"
            className="border-b border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-[11px] leading-snug text-amber-800 dark:text-amber-300"
          >
            Browser notifications are blocked for this site. Enable notifications in browser site settings to receive live match alerts.
          </div>
        )}

        {players.length === 0 ? (
          <div className="px-4 py-6 text-center">
            {clearedBackup && clearedBackup.length > 0 && (
              <div
                role="status"
                className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/60 px-3 py-2 text-left text-xs text-foreground"
              >
                <span>
                  Cleared {clearedBackup.length} {clearedBackup.length === 1 ? "player" : "players"}.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleUndoClear}
                  className="min-h-8 shrink-0 px-2.5"
                >
                  Undo
                </Button>
              </div>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              Star any player in World Rankings or search to track their live &amp; upcoming matches here.
            </p>
            <Button variant="outline" size="sm" asChild className="mt-3 min-h-9 sm:min-h-8">
              <Link href="/rankings" onClick={() => setOpen(false)}>
                Browse Rankings
              </Link>
            </Button>
          </div>
        ) : (
          <>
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
                  <li key={player.code} className="flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-accent/50">
                    <Link
                      prefetch={false}
                      href={`/players/${encodeURIComponent(player.code)}`}
                      onClick={() => setOpen(false)}
                      className="flex min-w-0 flex-1 items-center gap-2 py-0.5"
                    >
                      <i className={flagClass(player.nation)} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{player.name}</span>
                        {live ? (
                          <span className="block truncate text-[11px] text-muted-foreground">
                            vs {live.opponent} · Sets {live.sets}
                          </span>
                        ) : nextMatch ? (
                          <span className="block truncate text-[11px] text-muted-foreground">
                            vs {nextMatch.opponent}
                          </span>
                        ) : (
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {player.circuit || "PBA Tour"}
                          </span>
                        )}
                      </span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      {live ? (
                        <Link
                          href={live.pstCode ? `/matches/${live.pstCode}?live=1` : "/live"}
                          onClick={() => setOpen(false)}
                          aria-label={`Open live match for ${player.name}: ${live.score}`}
                        >
                          <Badge variant="live" className="mono">
                            {live.score}
                          </Badge>
                        </Link>
                      ) : nextMatch ? (
                        <Link
                          href={nextMatch.href}
                          onClick={() => setOpen(false)}
                          title={nextTime?.title}
                          className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border bg-secondary/70 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-accent sm:min-h-7"
                        >
                          <Clock className="size-3 shrink-0 text-[var(--pba)]" aria-hidden="true" />
                          <span className="mono whitespace-nowrap" suppressHydrationWarning>
                            {nextMatch.day === "tomorrow" ? "Tmrw" : "Today"} {nextTime?.primary}
                          </span>
                        </Link>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 text-muted-foreground hover:text-foreground sm:h-7 sm:w-7"
                        onClick={() => remove(player.code)}
                        aria-label={`Unfollow ${player.name}`}
                        title={`Unfollow ${player.name}`}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {(upcomingLoading && upcoming.length === 0) || upcomingError ? (
              <div className="flex items-center justify-between gap-2 border-t border-border bg-secondary/30 px-3.5 py-2 text-[11px] text-muted-foreground">
                {upcomingError ? (
                  <>
                    <span>Could not refresh upcoming matches.</span>
                    <button
                      type="button"
                      onClick={() => void loadUpcoming(true)}
                      className="cursor-pointer font-semibold text-foreground underline-offset-2 hover:underline"
                    >
                      Retry
                    </button>
                  </>
                ) : (
                  <span>Checking upcoming matches…</span>
                )}
              </div>
            ) : null}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
