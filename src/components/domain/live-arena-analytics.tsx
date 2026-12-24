"use client";

import { ballsOf, type Ball } from "@/lib/ball";
import { BALL_TONES, type BallTone } from "./match/ball-tones";
import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import type { MatchSet, SetInnings } from "@/lib/pba/scoreboard-parse";
import { totalLabel, type ComparisonRow } from "@/lib/match";
import { Button } from "@/components/ui/button";
import { needsFreshDetail } from "./arena-model";
import { ProgressionChart, type ProgressionSeries } from "./match/progression-chart";

interface LiveDetailPayload {
  pstCode: string;
  sets: MatchSet[];
  totals: ComparisonRow[];
  latestSetNo: number;
  displaySetNo?: number;
  latestTarget: number | null;
  innings: SetInnings;
}

type AnalyticsTab = "race" | "stats" | "innings";

export function LiveArenaAnalytics({
  pstCode,
  playerNames,
  balls,
  refreshKey,
  freshTick = 0,
  onBreakerDetected,
}: {
  pstCode: string;
  playerNames: [string, string];
  balls: Ball[];
  refreshKey: string;
  freshTick?: number;
  onBreakerDetected?: (breaker: number | null, setNo: number) => void;
}) {
  const baseId = useId();
  const [tab, setTab] = useState<AnalyticsTab>("race");
  const [selectedSet, setSelectedSet] = useState<number | null>(null);
  const [detail, setDetail] = useState<LiveDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const consumedTicks = useRef({ freshTick, retryTick });

  useEffect(() => {
    setDetail(null);
    setSelectedSet(null);
    setError(false);
  }, [pstCode]);

  useEffect(() => {
    if (!pstCode) {
      setDetail(null);
      setError(false);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const ticks = { freshTick, retryTick };
    const isFresh = needsFreshDetail(consumedTicks.current, ticks);
    consumedTicks.current = ticks;
    const setQuery = selectedSet !== null ? `&set=${selectedSet}` : "";
    const freshQuery = isFresh ? "&fresh=1" : "";
    fetch(`/api/live/detail?pstCode=${encodeURIComponent(pstCode)}${setQuery}${freshQuery}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<LiveDetailPayload>;
      })
      .then((data) => {
        if (!controller.signal.aborted && data) {
          setDetail(data);
          setError(false);
          if (onBreakerDetected) {
            const isLatestSet =
              !data.latestSetNo ||
              !data.displaySetNo ||
              data.displaySetNo === data.latestSetNo;
            if (isLatestSet) {
              const setNo = data.displaySetNo || data.latestSetNo || 0;
              onBreakerDetected(data.innings?.breaker ?? null, setNo);
            }
          }
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && (err as Error)?.name !== "AbortError") {
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [pstCode, refreshKey, selectedSet, freshTick, retryTick]);

  // Never render prior table's payload under a newly selected match even on the first frame.
  const activeDetail = detail && detail.pstCode === pstCode ? detail : null;
  const rows = activeDetail?.innings?.rows ?? [];
  const target = activeDetail?.latestTarget ?? 15;
  const p1 = activeDetail?.innings?.players?.[0] || playerNames[0];
  const p2 = activeDetail?.innings?.players?.[1] || playerNames[1];
  const shownSetNo = activeDetail?.displaySetNo || activeDetail?.latestSetNo || 0;
  const isPriorFallback =
    selectedSet === null &&
    Boolean(
      activeDetail?.latestSetNo &&
        activeDetail?.displaySetNo &&
        activeDetail.displaySetNo < activeDetail.latestSetNo,
    );
  const setList = activeDetail?.sets ?? [];
  // Balls are published per set, so follow the set on screen rather than the one in play.
  const shownSet = setList.find((set) => set.setNo === shownSetNo);
  const shownBalls = shownSet ? ballsOf(shownSet.players) : balls;
  const tones = shownBalls.map((ball) => BALL_TONES[ball]);
  const totals = activeDetail?.totals ?? [];

  const series: ProgressionSeries[] = [
    {
      name: p1,
      ball: shownBalls[0],
      values: rows.map((r) => r.sides[0]?.total ?? 0),
      runs: rows.map((r) => (r.sides[0]?.onePoint ?? 0) + (r.sides[0]?.twoPoint ?? 0) * 2),
      onePoints: rows.map((r) => r.sides[0]?.onePoint ?? 0),
      twoPoints: rows.map((r) => r.sides[0]?.twoPoint ?? 0),
    },
    {
      name: p2,
      ball: shownBalls[1],
      values: rows.map((r) => r.sides[1]?.total ?? 0),
      runs: rows.map((r) => (r.sides[1]?.onePoint ?? 0) + (r.sides[1]?.twoPoint ?? 0) * 2),
      onePoints: rows.map((r) => r.sides[1]?.onePoint ?? 0),
      twoPoints: rows.map((r) => r.sides[1]?.twoPoint ?? 0),
    },
  ];

  const analyticsTabs: Array<{ id: AnalyticsTab; label: string }> = [
    { id: "race", label: "Point Race" },
    { id: "stats", label: "H2H Stats" },
    { id: "innings", label: "Inning Log" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-2.5">
        <div
          role="tablist"
          aria-label="Live match analytics"
          className="inline-flex h-auto items-center justify-center rounded-lg bg-secondary p-1 text-muted-foreground"
        >
          {analyticsTabs.map((item, idx) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                id={`${baseId}-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`${baseId}-panel`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    e.preventDefault();
                    const step = e.key === "ArrowRight" ? 1 : -1;
                    const next = analyticsTabs[(idx + step + analyticsTabs.length) % analyticsTabs.length];
                    setTab(next.id);
                    document.getElementById(`${baseId}-tab-${next.id}`)?.focus();
                  }
                }}
                className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[28px] ${
                  active
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {setList.length > 1 && (
            <div className="flex items-center gap-1" role="group" aria-label="Select set">
              {setList.map((s) => {
                const active = shownSetNo === s.setNo;
                return (
                  <button
                    key={s.setNo}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedSet(s.setNo)}
                    className={`mono inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-[28px] sm:min-w-[28px] sm:px-2 sm:py-0.5 sm:text-[12px] ${
                      active
                        ? "bg-foreground text-background"
                        : "bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    S{s.setNo}
                  </button>
                );
              })}
            </div>
          )}
          <span className="text-xs text-muted-foreground">
            {shownSetNo
              ? isPriorFallback
                ? `Showing Set ${shownSetNo} (Set ${activeDetail?.latestSetNo} inning sheet pending)`
                : `Set ${shownSetNo} turn-by-turn`
              : "Live match telemetry"}
          </span>
        </div>
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${tab}`}
        className="p-4"
      >
        {error && activeDetail && (
          <div
            role="status"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              Telemetry refresh failed — showing last loaded set.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRetryTick((n) => n + 1)}
              className="h-auto min-h-[34px] px-2.5 text-xs sm:min-h-[28px]"
            >
              <RefreshCw className="size-3" />
              Retry
            </Button>
          </div>
        )}

        {!pstCode ? (
          <p className="text-[12.5px] text-muted-foreground">
            Turn-by-turn charts are available for individual tour scorecards.
          </p>
        ) : loading && !activeDetail ? (
          <div className="h-[188px] animate-pulse rounded-lg bg-secondary" aria-hidden="true" />
        ) : error && !activeDetail ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-4 text-xs"
          >
            <div className="flex items-center gap-2 text-foreground">
              <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Could not load turn-by-turn telemetry for this table.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRetryTick((n) => n + 1)}
              className="h-auto min-h-[38px] sm:min-h-[32px]"
            >
              <RefreshCw className="size-3.5" />
              Retry
            </Button>
          </div>
        ) : rows.length === 0 && tab === "stats" && totals.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="stat-table">
              <thead>
                <tr>
                  <th className="!text-left text-zinc-900 dark:text-zinc-100">{p1}</th>
                  <th className="text-center">Match stat</th>
                  <th className={`text-right ${tones[1].text}`}>{p2}</th>
                </tr>
              </thead>
              <tbody>
                {totals.map((row) => (
                  <tr key={row.label}>
                    <td
                      className={`mono !text-left ${
                        row.better === "left"
                          ? `font-semibold ${tones[0].text}`
                          : "font-medium text-muted-foreground"
                      }`}
                    >
                      {row.left}
                    </td>
                    <td className="text-center text-xs text-muted-foreground">
                      {totalLabel(row.label)}
                    </td>
                    <td
                      className={`mono text-right ${
                        row.better === "right"
                          ? `font-semibold ${tones[1].text}`
                          : "font-medium text-muted-foreground"
                      }`}
                    >
                      {row.right}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : rows.length === 0 ? (
          <p className="text-[12.5px] text-muted-foreground">
            Live turn-by-turn inning data has not been published by the scoring terminal for this set yet.
          </p>
        ) : tab === "race" ? (
          <div className={loading ? "opacity-65 transition-opacity" : undefined}>
            <ProgressionChart key={`${pstCode}:${shownSetNo}`} series={series} target={target} innings={rows.length} />
          </div>
        ) : tab === "stats" ? (
          <StatCompareBars rows={rows} p1={p1} p2={p2} tones={tones} />
        ) : (
          <div className="overflow-x-auto">
            <table className="stat-table">
              <thead>
                <tr>
                  <th>
                    <abbr title="Inning" className="cursor-help no-underline">
                      Inn
                    </abbr>
                  </th>
                  <th className="text-right text-zinc-900 dark:text-zinc-100">{p1}</th>
                  <th className={`text-right ${tones[1].text}`}>{p2}</th>
                  <th className="text-left">Highlight</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const s1 = row.sides[0];
                  const s2 = row.sides[1];
                  const pts1 = (s1?.onePoint ?? 0) + (s1?.twoPoint ?? 0) * 2;
                  const pts2 = (s2?.onePoint ?? 0) + (s2?.twoPoint ?? 0) * 2;
                  const notes: string[] = [];
                  if (pts1 >= 5) notes.push(`${p1} HR ${pts1}`);
                  if (pts2 >= 5) notes.push(`${p2} HR ${pts2}`);
                  if ((s1?.twoPoint ?? 0) > 0) notes.push(`${p1} 2pt bank`);
                  if ((s2?.twoPoint ?? 0) > 0) notes.push(`${p2} 2pt bank`);
                  return (
                    <tr key={row.inning}>
                      <td className="num font-semibold">{row.inning}</td>
                      <td className="num text-right">
                        +{pts1}{" "}
                        <span className="text-muted-foreground">({s1?.total ?? 0})</span>
                      </td>
                      <td className="num text-right">
                        +{pts2}{" "}
                        <span className="text-muted-foreground">({s2?.total ?? 0})</span>
                      </td>
                      <td className="text-left text-muted-foreground">
                        {notes.length > 0 ? notes.join(" · ") : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCompareBars({
  rows,
  p1,
  p2,
  tones,
}: {
  tones: BallTone[];
  rows: SetInnings["rows"];
  p1: string;
  p2: string;
}) {
  const inn = Math.max(rows.length, 1);
  let p1Pts = 0;
  let p2Pts = 0;
  let p1Hr = 0;
  let p2Hr = 0;
  let p1Banks = 0;
  let p2Banks = 0;
  let p1Scoring = 0;
  let p2Scoring = 0;

  for (const r of rows) {
    const s1 = r.sides[0];
    const s2 = r.sides[1];
    const g1 = (s1?.onePoint ?? 0) + (s1?.twoPoint ?? 0) * 2;
    const g2 = (s2?.onePoint ?? 0) + (s2?.twoPoint ?? 0) * 2;
    p1Pts += g1;
    p2Pts += g2;
    if (g1 > p1Hr) p1Hr = g1;
    if (g2 > p2Hr) p2Hr = g2;
    p1Banks += s1?.twoPoint ?? 0;
    p2Banks += s2?.twoPoint ?? 0;
    if (g1 > 0) p1Scoring += 1;
    if (g2 > 0) p2Scoring += 1;
  }

  const metrics = [
    { label: "Set Average", v1: p1Pts / inn, v2: p2Pts / inn, fmt: (v: number) => v.toFixed(3) },
    { label: "High Run", v1: p1Hr, v2: p2Hr, fmt: (v: number) => String(v) },
    {
      label: "Scoring Innings %",
      v1: Math.round((p1Scoring / inn) * 100),
      v2: Math.round((p2Scoring / inn) * 100),
      fmt: (v: number) => `${v}%`,
    },
    { label: "2-Point Bank Shots", v1: p1Banks, v2: p2Banks, fmt: (v: number) => String(v) },
  ];

  return (
    <div className="stat-compare-list">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2 text-xs font-semibold text-foreground">
        <span className={`inline-flex min-w-0 items-center gap-1.5 ${tones[0].text}`}>
          <span
            className={`inline-block size-3 shrink-0 rounded-full ${tones[0].dot}`}
            aria-hidden="true"
          />
          <span className="truncate">{p1}</span>
        </span>
        <span className={`inline-flex min-w-0 items-center justify-end gap-1.5 text-right ${tones[1].text}`}>
          <span className="truncate">{p2}</span>
          <span
            className={`inline-block size-3 shrink-0 rounded-full ${tones[1].dot}`}
            aria-hidden="true"
          />
        </span>
      </div>
      {metrics.map((m) => {
        const total = Math.max(m.v1 + m.v2, 0.001);
        return (
          <div key={m.label}>
            <div className="sc-nums">
              <strong
                className={
                  m.v1 > m.v2 ? tones[0].text : "text-muted-foreground"
                }
              >
                {m.fmt(m.v1)}
              </strong>
              <span className="text-[12px] font-semibold text-muted-foreground">{m.label}</span>
              <strong
                className={
                  m.v2 > m.v1 ? tones[1].text : "text-muted-foreground"
                }
              >
                {m.fmt(m.v2)}
              </strong>
            </div>
            <div className="sc-bars">
              <div className="sc-track-l">
                <div
                  className={`h-full transition-[width] duration-300 ${tones[0].bar}`}
                  style={{ width: `${Math.round((m.v1 / total) * 100)}%` }}
                />
              </div>
              <div className="sc-track-r">
                <div
                  className={`h-full transition-[width] duration-300 ${tones[1].bar}`}
                  style={{ width: `${Math.round((m.v2 / total) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
