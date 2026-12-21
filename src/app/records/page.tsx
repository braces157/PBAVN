import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "next/link";
import { getAwards, getPeriodStats, getSeasonLeaders, getTourHistory, getWelcomeTopRanking, trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { warmInBackground } from "@/lib/pba/http";
import {
  getCurrentSeason,
  getPlayerNameIndex,
  getSeasonList,
  resolveKoreanName,
  resolvePlayerCode,
  resolveTourLabels,
} from "@/lib/pba/service";
import { LEADER_CATEGORIES, leagueShort } from "@/lib/normalize";
import {
  PERIOD_CATEGORIES,
  normalizePeriodStat,
  periodCategory,
  periodWindow,
  rankPeriod,
  seasonWindow,
  tourSeasonWindow,
} from "@/lib/period";
import { cleanPlayerName, grouped, hasHangul, percent } from "@/lib/format";
import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { PeriodTable } from "@/components/domain/period-table";
import { NationPlate } from "@/components/ui/media";
import { EmptyState, RankBadge, SectionHeading, TextLink, cn } from "@/components/ui/primitives";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "Stats & Records",
  description:
    "Season 3-cushion statistical leaders and the full roll of honour for the PBA and LPBA tours — averages, high runs, bank-shot rates and titles.",
  alternates: { canonical: "/records" },
  openGraph: {
    title: "Stats & Records — PBA Hub",
    description:
      "Season 3-cushion statistical leaders and the full roll of honour for the PBA and LPBA tours — averages, high runs, bank-shot rates and titles.",
    url: "/records",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Stats & Records — PBA Hub",
    description:
      "Season 3-cushion statistical leaders and the full roll of honour for the PBA and LPBA tours — averages, high runs, bank-shot rates and titles.",
  },
};

const LEADER_TO_PERIOD_STAT: Record<string, string> = {
  에버리지: "average",
  하이런: "highRun",
  최다승: "wins",
  공격성공률: "attackRate",
  초구성공률: "firstShotRate",
  장타율: "longRunRate",
  뱅크샷비율: "bankShotRate",
  기대득점: "expectedPoints",
};

const CIRCUITS = [
  { value: "PBA1", label: "PBA Tour" },
  { value: "LPBA1", label: "LPBA Tour" },
  { value: "PBA2", label: "Dream Tour" },
  { value: "PBA3", label: "Challenge Tour" },
];

interface PageProps {
  searchParams: SearchParams<"season" | "circuit" | "stat">;
}

export default async function RecordsPage({ searchParams }: PageProps) {
  const params = await readQuery(searchParams);
  const seasons = await getSeasonList();
  const current = await getCurrentSeason();

  const seasonCode =
    params.season && seasons.some((s) => s.SeasonCode === params.season) ? params.season : current.SeasonCode;
  const circuit = CIRCUITS.some((c) => c.value === params.circuit) ? params.circuit! : "PBA1";
  const category = periodCategory(params.stat);
  const isTopCircuit = circuit === "PBA1" || circuit === "LPBA1";
  const perfectQRange = `2022-${Math.max(2026, (Number(current.SeasonCode) || 2026) + 1)}`;

  const { leaders, tours, period, window, welcomeTop, perfectQ, failures } = await trackFailures(async () => {
    const toursPromise = getTourHistory();
    const windowPromise = toursPromise.then(
      (tourList) => tourSeasonWindow(tourList, seasonCode) ?? seasonWindow(seasonCode),
    );
    const [leaders, tours, window, period, welcomeTop, perfectQ] = await Promise.all([
      getSeasonLeaders({ seasonCode, pbaType: circuit }),
      toursPromise,
      windowPromise,
      windowPromise.then((w) =>
        getPeriodStats({ startDate: w.startDate, endDate: w.endDate, pbaType: circuit }),
      ),
      isTopCircuit
        ? getWelcomeTopRanking({ leagueCode: circuit, season: seasonCode })
        : Promise.resolve([]),
      isTopCircuit
        ? getAwards({ category: "퍼펙트큐", season: perfectQRange }).catch(() => [])
        : Promise.resolve([]),
    ]);
    return { leaders, tours, period, window, welcomeTop, perfectQ, failures: getRequestFailures() };
  });

  // Warm the previous season's stats & leaders in RAM so switching seasons is instant.
  const altSeason = seasons.find((s) => s.SeasonCode !== seasonCode)?.SeasonCode;
  if (altSeason) {
    const altWindow = tourSeasonWindow(tours, altSeason) ?? seasonWindow(altSeason);
    warmInBackground(`records:${circuit}:${altSeason}`, () =>
      Promise.all([
        getSeasonLeaders({ seasonCode: altSeason, pbaType: circuit }),
        getPeriodStats({ startDate: altWindow.startDate, endDate: altWindow.endDate, pbaType: circuit }),
        ...(circuit === "PBA1" || circuit === "LPBA1"
          ? [getWelcomeTopRanking({ leagueCode: circuit, season: altSeason })]
          : []),
      ]),
    );
  }

  const ranked = rankPeriod(period.map(normalizePeriodStat), category);
  const nameIndex = getPlayerNameIndex();
  const byCategory = new Map<string, typeof leaders>();
  for (const row of leaders) {
    if (!(Number(row.Value) > 0)) continue;
    const bucket = byCategory.get(row.Category) ?? [];
    bucket.push(row);
    byCategory.set(row.Category, bucket);
  }

  const categories = LEADER_CATEGORIES.filter((cat) => (byCategory.get(cat.key)?.length ?? 0) > 0).map((cat) => ({
    ...cat,
    rows: (byCategory.get(cat.key) ?? []).sort((a, b) => a.Rank - b.Rank).slice(0, 5),
  }));

  const activeCircuitLabel = CIRCUITS.find((c) => c.value === circuit)?.label ?? circuit;
  const matchesCircuit = (pbaType: string | null | undefined) =>
    String(pbaType ?? "").trim().toUpperCase() === circuit;

  const seasonTours = tours
    .filter((tour) => String(tour.시즌코드) === seasonCode && matchesCircuit(tour.PBA타입))
    .sort((a, b) => (a.투어시작일자 < b.투어시작일자 ? 1 : -1));

  const allCircuitHonour = tours
    .filter((tour) => tour.우승자 && matchesCircuit(tour.PBA타입))
    .sort((a, b) => (a.투어종료일자 < b.투어종료일자 ? 1 : -1));
  const rollOfHonour = allCircuitHonour.slice(0, 40);
  const rollOfHonourCapped = allCircuitHonour.length > rollOfHonour.length;

  const seasonLabels = resolveTourLabels(
    seasonTours.map((tour) => ({ title: tour.투어명, champion: tour.우승자, code: tour.투어코드 })),
  );
  const honourLabels = resolveTourLabels(
    rollOfHonour.map((tour) => ({ title: tour.투어명, champion: tour.우승자, code: tour.투어코드 })),
  );

  // Group Roll of Honour by season so multi-season champions read cleanly.
  const honourBySeason: {
    season: string;
    rows: { tour: (typeof rollOfHonour)[number]; label: (typeof honourLabels)[number] }[];
  }[] = [];
  rollOfHonour.forEach((tour, index) => {
    const s = String(tour.시즌코드);
    let bucket = honourBySeason.find((b) => b.season === s);
    if (!bucket) {
      bucket = { season: s, rows: [] };
      honourBySeason.push(bucket);
    }
    bucket.rows.push({ tour, label: honourLabels[index] });
  });

  const seasonTitleStr = `${seasonCode}-${Number(seasonCode) + 1}`;
  const isWomenCircuit = circuit === "LPBA1";
  const allPerfectQ = perfectQ
    .map((row) => {
      const winner = cleanPlayerName(isWomenCircuit ? row.LPBA_NAME : row.PBA_NAME);
      const round = (isWomenCircuit ? row.LPBA_DESCRIPTION : row.PBA_DESCRIPTION)?.trim() ?? "";
      const detail = (isWomenCircuit ? row.LPBA_DES2 : row.PBA_DES2)?.trim() ?? "";
      return {
        season: row.SEASON,
        event: row.RALLY_NAME,
        winner,
        code: winner ? resolvePlayerCode(winner) : null,
        round,
        detail,
      };
    })
    .filter((item) => item.winner && item.winner !== "—");
  const seasonPerfectQ = allPerfectQ.filter((item) => item.season === seasonTitleStr);
  const visiblePerfectQ = isTopCircuit
    ? (seasonPerfectQ.length > 0 ? seasonPerfectQ : allPerfectQ).slice(0, 16)
    : [];
  const perfectQLabel =
    seasonPerfectQ.length > 0 ? seasonTitleStr : `${perfectQRange.replace("-", "–")} Archive`;

  return (
    <>
      <PageHeader
        failures={failures}
        eyebrow="Statistics"
        title="Tour Statistics & Leaders"
        description="3-cushion category leaders, period form tables, and tournament champions."
      >
        <div className="flex flex-col gap-2">
          <FilterRow
            label="Season"
            basePath="/records"
            paramKey="season"
            active={seasonCode}
            params={{ circuit, stat: category.key }}
            options={seasons.map((s) => ({ value: s.SeasonCode, label: s.SeasonTitle || s.SeasonCode }))}
          />
          <FilterRow
            label="Circuit"
            basePath="/records"
            paramKey="circuit"
            active={circuit}
            params={{ season: seasonCode, stat: category.key }}
            options={CIRCUITS}
          />
        </div>
      </PageHeader>

      <div className="wrap py-6">
        <SectionHeading
          eyebrow="Category leaders"
          title="Season Statistical Leaders"
          description="Official PBA full-season top five in each category (official season eligibility; period-window tables appear below)."
          action={<TextLink href="/about#rules">Rules &amp; Glossary</TextLink>}
        />

        {categories.length === 0 ? (
          <EmptyState
            className="mt-4"
            title="No leader data published"
            description="No category leaders have been released for this season and circuit yet."
          />
        ) : (
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {categories.map((cat) => {
              const periodStat = LEADER_TO_PERIOD_STAT[cat.key];
              const displayLabel = cat.key === "퍼펙트큐" ? "Perfect Q" : cat.label;
              return (
                <div key={cat.key} className="overflow-hidden rounded-xl border border-border bg-card">
                  <div className="border-b border-border bg-secondary/40 px-4 py-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">{displayLabel}</p>
                      {periodStat && (
                        <Link
                          href={`/records?season=${encodeURIComponent(seasonCode)}&circuit=${encodeURIComponent(circuit)}&stat=${periodStat}#season-form`}
                          aria-label={`Top 25 by ${displayLabel.toLowerCase()}`}
                          className="shrink-0 font-mono text-[11px] font-medium text-[var(--pba)] hover:underline"
                        >
                          Top 25<span aria-hidden="true"> →</span>
                        </Link>
                      )}
                    </div>
                    {cat.key === "기대득점" && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Official full-season per-inning index
                      </p>
                    )}
                  </div>
                  <ul className="divide-y divide-border/60">
                    {cat.rows.map((row) => (
                      <li key={`${cat.key}-${row.MemCode}-${row.Rank}`}>
                        <Link
                          prefetch={false}
                          href={`/players/${row.MemCode}`}
                          className="group flex min-h-10 items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-accent/50 hover:no-underline sm:min-h-0"
                        >
                          <span
                            className={cn(
                              "grid h-5 w-5 shrink-0 place-items-center rounded-md font-mono text-[11px] font-semibold tabular-nums",
                              row.Rank === 1
                                ? "bg-foreground text-background"
                                : "text-muted-foreground",
                            )}
                          >
                            {row.Rank}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground group-hover:underline">
                            {(() => {
                              const rawName = cleanPlayerName(row.MemNameEn || row.MemName);
                              return hasHangul(rawName) ? resolveKoreanName(rawName, nameIndex) : rawName;
                            })()}
                          </span>
                          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-foreground">
                            {formatValue(cat.unit, row.Value)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {welcomeTop.length > 0 && (
          <section className="mt-10">
            <SectionHeading
              eyebrow="Special Award · ₩4M per tournament"
              title="Welcome Top Ranking Leaders"
              description="Official highest single-match average award standings for this circuit and season."
            />
            <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="stat-table">
                <thead>
                  <tr>
                    <th className="!w-10">#</th>
                    <th className="!text-left">Player</th>
                    <th className="hidden !text-left sm:table-cell">Nation</th>
                    <th className="hidden sm:table-cell">Round</th>
                    <th>Match AVG</th>
                    <th>HR</th>
                  </tr>
                </thead>
                <tbody>
                  {welcomeTop.slice(0, 10).map((row, idx) => {
                    const rawName = cleanPlayerName(
                      row.NameFullEn || row.NameShortEn || row.NameFull || row.NameShort || "",
                    );
                    const display = hasHangul(rawName) ? resolveKoreanName(rawName, nameIndex) : rawName;
                    const roundLabel = row.Round
                      ? row.Round === 2
                        ? "Final"
                        : row.Round === 4
                          ? "SF"
                          : row.Round === 8
                            ? "QF"
                            : `R${row.Round}`
                      : "—";
                    return (
                      <tr key={`${row.MemCode}-${idx}`}>
                        <td>
                          <RankBadge rank={row.Rank || idx + 1} size="sm" />
                        </td>
                        <td className="!text-left">
                          <Link
                            prefetch={false}
                            href={`/players/${encodeURIComponent(row.MemCode)}`}
                            className="-my-2 inline-flex min-h-10 items-center text-[13px] font-medium text-foreground hover:underline sm:my-0 sm:min-h-0"
                          >
                            {display || row.MemCode}
                          </Link>
                        </td>
                        <td className="hidden !text-left sm:table-cell">
                          <NationPlate code={row.NationCode ?? ""} />
                        </td>
                        <td className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                          {roundLabel}
                        </td>
                        <td className="font-mono text-xs font-semibold tabular-nums text-foreground">
                          {Number.isFinite(Number(row.Average)) ? Number(row.Average).toFixed(3) : "—"}
                        </td>
                        <td className="font-mono text-xs tabular-nums text-muted-foreground">
                          {row.HighRun ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section id="season-form" className="mt-10 scroll-mt-24">
          <SectionHeading
            eyebrow="Season form"
            title={`${category.label} Leaders`}
            description={`${category.hint} Ranked across ${periodWindow(window.startDate, window.endDate)}.`}
          />
          <div className="mt-4">
            <FilterRow
              label="Metric"
              basePath="/records"
              paramKey="stat"
              active={category.key}
              params={{ season: seasonCode, circuit }}
              options={PERIOD_CATEGORIES.map((item) => ({ value: item.key, label: item.label }))}
            />
          </div>
          <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
            {ranked.length > 0 ? (
              <PeriodTable rows={ranked} category={category} />
            ) : (
              <EmptyState
                className="border-0"
                title="No period data published"
                description="No per-player statistics published for this circuit and window."
              />
            )}
          </div>
        </section>

        {visiblePerfectQ.length > 0 && (
          <section className="mt-10">
            <SectionHeading
              eyebrow="Special Awards · TS Shampoo Perfect Q"
              title={`Perfect Q Winners · ${perfectQLabel}`}
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Awarded for winning a set in a single unbroken inning ({isWomenCircuit ? "11 pts in 1 inn" : "15 pts in 1 inn"}).
            </p>
            <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="stat-table">
                <thead>
                  <tr>
                    <th className="!text-left">Season</th>
                    <th className="!text-left">Player</th>
                    <th className="!text-left">Tournament</th>
                    <th className="hidden sm:table-cell !text-left">Round</th>
                    <th className="hidden md:table-cell !text-right">Inning</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePerfectQ.map((item, idx) => (
                    <tr key={`${item.season}-${item.event}-${item.winner}-${idx}`}>
                      <td className="!text-left font-mono text-xs tabular-nums text-muted-foreground">
                        {item.season}
                      </td>
                      <td className="!text-left text-[13px] font-semibold text-foreground">
                        {item.code ? (
                          <Link
                            prefetch={false}
                            href={`/players/${encodeURIComponent(item.code)}`}
                            className="-my-2 inline-flex min-h-10 items-center underline-offset-2 transition-colors hover:underline sm:my-0 sm:min-h-0"
                          >
                            {item.winner}
                          </Link>
                        ) : (
                          item.winner
                        )}
                      </td>
                      <td className="!text-left">
                        <span className="block max-w-[140px] truncate text-[13px] text-muted-foreground sm:max-w-[260px]">
                          {item.event}
                        </span>
                      </td>
                      <td className="hidden text-left text-xs text-muted-foreground sm:table-cell">
                        {item.round || "—"}
                      </td>
                      <td className="hidden text-right font-mono text-xs text-amber-700 dark:text-amber-400 md:table-cell">
                        {item.detail || "Perfect Q"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-2 lg:gap-8">
          <section className="min-w-0">
            <SectionHeading
              eyebrow="This season"
              title="Events & Champions"
              description={`${activeCircuitLabel} · ${seasonTitleStr}`}
              action={<TextLink href={`/schedule?season=${seasonCode}`}>Schedule</TextLink>}
            />
            <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
              {seasonTours.length > 0 ? (
                <table className="stat-table">
                  <thead>
                    <tr>
                      <th className="!text-left">Tour</th>
                      <th className="!text-left">Champion</th>
                      <th className="hidden sm:table-cell">Circuit</th>
                      <th className="hidden md:table-cell">Dates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasonTours.map((tour, index) => (
                      <tr key={tour.투어코드}>
                        <td className="!text-left">
                          <span className="block max-w-[165px] truncate text-[13px] font-medium text-foreground sm:max-w-[240px]">
                            {seasonLabels[index]?.title ?? tour.투어명}
                          </span>
                        </td>
                        <td className="!text-left">
                          {seasonLabels[index]?.championCode ? (
                            <Link
                              prefetch={false}
                              href={`/players/${encodeURIComponent(seasonLabels[index].championCode!)}`}
                              className="-my-2 inline-flex min-h-10 items-center text-[13px] font-semibold text-foreground underline-offset-2 transition-colors hover:underline sm:my-0 sm:min-h-0"
                            >
                              {seasonLabels[index]?.champion || "—"}
                            </Link>
                          ) : (
                            <span className="text-[13px] font-semibold text-foreground">
                              {seasonLabels[index]?.champion || "—"}
                            </span>
                          )}
                        </td>
                        <td className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                          {leagueShort(tour.PBA타입)}
                        </td>
                        <td className="hidden font-mono text-xs tabular-nums text-muted-foreground md:table-cell">
                          {tour.투어시작일자} → {tour.투어종료일자}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <EmptyState className="border-0" title="No events recorded" />
              )}
            </div>
          </section>

          <section className="min-w-0">
            <SectionHeading
              eyebrow={rollOfHonourCapped ? "Latest 40 titles" : "All time"}
              title="Roll of Honour"
              description={
                rollOfHonourCapped
                  ? `${activeCircuitLabel} · showing latest ${rollOfHonour.length} of ${allCircuitHonour.length} titles`
                  : `${activeCircuitLabel} champions`
              }
            />
            <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
              {rollOfHonour.length > 0 ? (
                <table className="stat-table">
                  <thead>
                    <tr>
                      <th className="!text-left">Circuit</th>
                      <th className="hidden !text-left sm:table-cell">Tour</th>
                      <th className="!text-left">Champion</th>
                    </tr>
                  </thead>
                  {honourBySeason.map((group) => (
                    <tbody key={group.season}>
                      <tr className="stat-group-row">
                        <td colSpan={3}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground">
                              {group.season}–{Number(group.season) + 1} Season
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                              {group.rows.length} {group.rows.length === 1 ? "title" : "titles"}
                            </span>
                          </div>
                        </td>
                      </tr>
                      {group.rows.map(({ tour, label }) => {
                        const short = leagueShort(tour.PBA타입);
                        const tourTitle = label?.title ?? tour.투어명;
                        const dot =
                          tour.PBA타입.toUpperCase().startsWith("LPBA")
                            ? "bg-pink-500"
                            : tour.PBA타입 === "PBA2" || tour.PBA타입 === "PBA3"
                              ? "bg-amber-500"
                              : "bg-blue-500";
                        return (
                          <tr key={`${tour.투어코드}-h`}>
                            <td className="!text-left whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-muted-foreground">
                                <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden="true" />
                                {short}
                              </span>
                            </td>
                            <td className="hidden !text-left sm:table-cell">
                              <span className="block max-w-[230px] truncate text-[13px] text-muted-foreground">
                                {tourTitle}
                              </span>
                            </td>
                            <td className="!text-left text-[13px] font-semibold text-foreground">
                              <div className="min-w-0">
                                {label?.championCode ? (
                                  <Link
                                    prefetch={false}
                                    href={`/players/${encodeURIComponent(label.championCode)}`}
                                    className="-my-1 inline-flex min-h-10 items-center underline-offset-2 transition-colors hover:underline sm:my-0 sm:min-h-0"
                                  >
                                    {label?.champion || "—"}
                                  </Link>
                                ) : (
                                  <span>{label?.champion || "—"}</span>
                                )}
                                <span className="block max-w-[210px] truncate text-[11px] font-normal text-muted-foreground sm:hidden">
                                  {tourTitle}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  ))}
                </table>
              ) : (
                <EmptyState className="border-0" title="No champions recorded" />
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function formatValue(unit: "avg" | "int" | "pct", value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (unit === "avg") return n.toFixed(3);
  if (unit === "pct") return percent(n);
  return grouped(n);
}
