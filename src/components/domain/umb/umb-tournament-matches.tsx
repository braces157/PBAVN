"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ExternalLink,
  FileBarChart2,
  Film,
  PlayCircle,
  Search,
  Users,
  X,
} from "lucide-react";
import type { UmbMatch, UmbMatchPlayer } from "@/lib/umb/types";
import { Card } from "@/components/ui/card";
import { Chip, EmptyState, LiveChip, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime, UmbTzSwitcher, useUmbTzMode } from "./umb-time";
import {
  compareUmbMatchesChrono,
  describeUmbStage,
  federationLabel,
  formatAvg,
  formatUmbPlayerName,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  matchSearchHaystack,
  matchesSearchTokens,
  soopVodUrl,
  umbFlagCode,
  umbPlayerLookupKey,
  type UmbTzMode,
} from "./umb-format";

interface StageBucket {
  key: string;
  label: string;
  order: number;
  matches: UmbMatch[];
}

const PINNED_COUNTRIES = ["VN", "KR"] as const;

export function UmbTournamentMatches({
  gameNo,
  venueTimeZone,
  matches,
  pbaCodeByPlayerKey,
}: {
  gameNo: number;
  venueTimeZone: string | null;
  matches: UmbMatch[];
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const { mode, setMode, hydrated } = useUmbTzMode(venueTimeZone);

  const stages = useMemo<StageBucket[]>(() => {
    const map = new Map<string, StageBucket>();
    for (const m of matches) {
      const info = describeUmbStage(m.stageType, m.stageName);
      let bucket = map.get(info.key);
      if (!bucket) {
        bucket = { key: info.key, label: info.label, order: info.order, matches: [] };
        map.set(info.key, bucket);
      }
      bucket.matches.push(m);
    }
    for (const bucket of map.values()) {
      bucket.matches.sort(compareUmbMatchesChrono);
    }
    return [...map.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
  }, [matches]);

  const [selectedStage, setSelectedStage] = useState<string>("ALL");
  const [country, setCountry] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [vodOnly, setVodOnly] = useState(false);
  const [showAllStages, setShowAllStages] = useState(false);

  const countryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of matches) {
      const seen = new Set<string>();
      for (const p of m.players) {
        if (isPlayerTbd(p)) continue;
        const iso2 = umbFlagCode(p.nationality);
        if (!iso2 || seen.has(iso2)) continue;
        seen.add(iso2);
        counts.set(iso2, (counts.get(iso2) ?? 0) + 1);
      }
    }
    return counts;
  }, [matches]);

  const secondaryCountries = useMemo(
    () =>
      [...countryCounts.entries()]
        .filter(([code]) => !PINNED_COUNTRIES.includes(code as (typeof PINNED_COUNTRIES)[number]))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 8),
    [countryCounts],
  );

  const vodCount = useMemo(
    () => matches.filter((m) => m.replayNo > 0 || m.highlightNo > 0).length,
    [matches],
  );

  const visibleStages = useMemo<StageBucket[]>(() => {
    const q = query.trim();
    return stages
      .filter((stage) => selectedStage === "ALL" || stage.key === selectedStage)
      .map((stage) => {
        const filtered = stage.matches.filter((m) => {
          if (vodOnly && m.replayNo <= 0 && m.highlightNo <= 0) return false;
          if (country !== "ALL") {
            const hasCountry = m.players.some(
              (p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === country,
            );
            if (!hasCountry) return false;
          }
          if (q && !matchesSearchTokens(matchSearchHaystack(m), q)) return false;
          return true;
        });
        return { ...stage, matches: filtered };
      })
      .filter((stage) => stage.matches.length > 0);
  }, [stages, selectedStage, country, query, vodOnly]);

  const totalShown = useMemo(
    () => visibleStages.reduce((sum, s) => sum + s.matches.length, 0),
    [visibleStages],
  );

  // In unfiltered "All Stages" view on large 200+ match World Cups, render the first 48 matches
  // initially (covering Final -> L32) with an instant 1-click expand to keep initial SSR HTML fast.
  const isUnfilteredAll =
    selectedStage === "ALL" && country === "ALL" && !query.trim() && !vodOnly;
  const shouldCapAll = isUnfilteredAll && !showAllStages && totalShown > 48;

  const renderedStages = useMemo<StageBucket[]>(() => {
    if (!shouldCapAll) return visibleStages;
    const capped: StageBucket[] = [];
    let remaining = 48;
    for (const s of visibleStages) {
      if (remaining <= 0) break;
      if (s.matches.length <= remaining) {
        capped.push(s);
        remaining -= s.matches.length;
      } else {
        capped.push({ ...s, matches: s.matches.slice(0, remaining) });
        remaining = 0;
      }
    }
    return capped;
  }, [visibleStages, shouldCapAll]);

  const renderedCount = useMemo(
    () => renderedStages.reduce((sum, s) => sum + s.matches.length, 0),
    [renderedStages],
  );

  if (matches.length === 0) {
    return (
      <EmptyState
        title="No matches published yet"
        description="Match draws and results will appear here once SOOP Billiards publishes the tournament schedule."
      />
    );
  }

  const scheduleHref = `/umb/schedule?gameNo=${gameNo}${
    country !== "ALL" ? `&country=${encodeURIComponent(country)}` : ""
  }`;

  return (
    <div className="space-y-5">
      {/* Stage tabs, country filter chips, search, and timezone bar */}
      <Card className="overflow-hidden">
        <div className="space-y-3 bg-secondary/30 px-4 py-3.5 sm:px-5">
          {/* Stage Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
              role="tablist"
              aria-label="Tournament stages"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedStage === "ALL"}
                onClick={() => setSelectedStage("ALL")}
                className={cn(
                  "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors sm:min-h-[30px]",
                  selectedStage === "ALL"
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span>All Stages</span>
                <span className="font-mono text-[10.5px] opacity-80">{matches.length}</span>
              </button>

              {stages.map((stage) => {
                const active = selectedStage === stage.key;
                return (
                  <button
                    key={stage.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedStage(stage.key)}
                    className={cn(
                      "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors sm:min-h-[30px]",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{stage.label}</span>
                    <span className="font-mono text-[10.5px] opacity-75">{stage.matches.length}</span>
                  </button>
                );
              })}
            </div>

            <UmbTzSwitcher
              mode={mode}
              onChange={setMode}
              venueTimeZone={venueTimeZone}
              hydrated={hydrated}
            />
          </div>

          {/* Country Quick-Filter Chips */}
          {countryCounts.size > 0 && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter tournament matches by country"
            >
              <button
                type="button"
                onClick={() => setCountry("ALL")}
                aria-pressed={country === "ALL"}
                className={cn(
                  "inline-flex min-h-[30px] cursor-pointer items-center rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[26px]",
                  country === "ALL"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                All countries
              </button>

              {PINNED_COUNTRIES.map((code) => {
                const count = countryCounts.get(code) ?? 0;
                const active = country === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCountry(active ? "ALL" : code)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-semibold transition-colors sm:min-h-[26px]",
                      active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-[var(--pba)]/35 bg-[var(--pba)]/8 text-foreground hover:bg-[var(--pba)]/15",
                    )}
                  >
                    <UmbCountryFlag code={code} />
                    <span>{code}</span>
                    <span className="hidden text-[11px] font-medium opacity-85 sm:inline">
                      {federationLabel(code)}
                    </span>
                    <span className="font-mono text-[10px] opacity-80">{count}</span>
                  </button>
                );
              })}

              {secondaryCountries.map(([code, count]) => {
                const active = country === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setCountry(active ? "ALL" : code)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <UmbCountryFlag code={code} />
                    <span className="font-mono text-[10.5px]">{code}</span>
                    <span className="font-mono text-[10px] opacity-70">{count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Search, VOD filter, and Country Schedule link */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64 max-w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search player or country (e.g. Vietnam)…"
                  aria-label="Search matches in tournament"
                  className="h-8 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear match search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {vodCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVodOnly((v) => !v)}
                  aria-pressed={vodOnly}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
                    vodOnly
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <PlayCircle className="size-3.5" aria-hidden="true" />
                  <span>With VOD</span>
                  <span className="font-mono text-[10.5px] opacity-80">{vodCount}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono tabular-nums text-muted-foreground">
                {totalShown} {totalShown === 1 ? "match" : "matches"} shown
              </span>
              <Link
                href={scheduleHref}
                prefetch={false}
                className="inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
              >
                <Users className="size-3.5" aria-hidden="true" />
                <span>View By Player</span>
              </Link>
            </div>
          </div>
        </div>
      </Card>

      {/* Stage Sections */}
      {visibleStages.length === 0 ? (
        <EmptyState
          title="No matches found"
          description="Try clearing the player/country search or switching back to All Stages."
          action={
            <button
              type="button"
              onClick={() => {
                setSelectedStage("ALL");
                setCountry("ALL");
                setQuery("");
                setVodOnly(false);
              }}
              className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <div className="space-y-7">
          {renderedStages.map((stage) => (
            <StageSection
              key={stage.key}
              stage={stage}
              gameNo={gameNo}
              venueTimeZone={venueTimeZone}
              mode={mode}
              highlightCountry={country}
              pbaCodeByPlayerKey={pbaCodeByPlayerKey}
            />
          ))}
          {shouldCapAll && totalShown > renderedCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllStages(true)}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
              >
                <span>
                  Show all {totalShown} matches ({totalShown - renderedCount} earlier qualification
                  matches)
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StageSection({
  stage,
  gameNo,
  venueTimeZone,
  mode,
  highlightCountry,
  pbaCodeByPlayerKey,
}: {
  stage: StageBucket;
  gameNo: number;
  venueTimeZone: string | null;
  mode: UmbTzMode;
  highlightCountry: string;
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const groups = useMemo(() => {
    const distinctGroups = new Set(
      stage.matches.map((m) => (m.groupName ?? "").trim()).filter(Boolean),
    );
    const shouldGroup = distinctGroups.size > 1 && stage.order >= 5;
    if (!shouldGroup) {
      return [{ label: null as string | null, matches: stage.matches }];
    }
    const map = new Map<string, UmbMatch[]>();
    for (const m of stage.matches) {
      const key = (m.groupName ?? "").trim() || "Other";
      const list = map.get(key) ?? [];
      list.push(m);
      map.set(key, list);
    }
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true }))
      .map(([name, list]) => ({
        label: `Group ${name}`,
        matches: [...list].sort(compareUmbMatchesChrono),
      }));
  }, [stage]);

  return (
    <section aria-label={`${stage.label} matches`} className="space-y-3">
      <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{stage.label}</h2>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {stage.matches.length} {stage.matches.length === 1 ? "match" : "matches"}
          </span>
        </div>
      </div>

      {groups.map((grp, idx) => (
        <div key={grp.label ?? `stage-${idx}`} className="space-y-2.5">
          {grp.label && (
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {grp.label}
            </h3>
          )}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {grp.matches.map((match) => (
              <MatchCard
                key={match.matchNo}
                match={match}
                gameNo={gameNo}
                venueTimeZone={venueTimeZone}
                mode={mode}
                highlightCountry={highlightCountry}
                pbaCodeByPlayerKey={pbaCodeByPlayerKey}
              />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function MatchCard({
  match,
  gameNo,
  venueTimeZone,
  mode,
  highlightCountry,
  pbaCodeByPlayerKey,
}: {
  match: UmbMatch;
  gameNo: number;
  venueTimeZone: string | null;
  mode: UmbTzMode;
  highlightCountry: string;
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const live = isMatchLive(match);
  const finished = isMatchFinished(match);
  const vodHref = soopVodUrl(match.replayNo);
  const highlightHref = soopVodUrl(match.highlightNo);
  const p1 = match.players[0];
  const p2 = match.players[1];
  const hasShootout = (p1?.extScore ?? 0) > 0 || (p2?.extScore ?? 0) > 0;
  const isDraw = finished && p1?.result === "DRAW" && p2?.result === "DRAW";

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-card transition-colors",
        live ? "border-red-500/40" : "border-border hover:border-foreground/20",
      )}
    >
      {/* Top meta strip */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-secondary/35 px-3.5 py-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-1.5">
          {live ? (
            <LiveChip label="Live" />
          ) : isDraw ? (
            <Chip tone="neutral">Draw</Chip>
          ) : finished ? (
            <Chip tone="neutral">FT</Chip>
          ) : (
            <Chip tone="amber">Scheduled</Chip>
          )}
          {hasShootout && (
            <Chip tone="amber" title="Penalty shootout">
              SO {p1?.extScore ?? 0}–{p2?.extScore ?? 0}
            </Chip>
          )}
          {match.tableNo > 0 && (
            <span className="font-mono tabular-nums">T{match.tableNo}</span>
          )}
          {match.groupName && (
            <span className="font-mono">· Grp {match.groupName}</span>
          )}
        </div>

        {(match.kickoffIso || match.datetime) && (
          <UmbKickoffTime
            kickoffIso={match.kickoffIso}
            datetime={match.datetime}
            venueTimeZone={venueTimeZone}
            mode={mode}
            showDate
          />
        )}
      </header>

      {/* Player rows */}
      <div className="divide-y divide-border/60">
        {[p1, p2].map((player, idx) => {
          if (!player) return null;
          const other = idx === 0 ? p2 : p1;
          const pbaCode = !isPlayerTbd(player)
            ? (pbaCodeByPlayerKey[umbPlayerLookupKey(player)] ?? null)
            : null;
          return (
            <MatchPlayerRow
              key={`${match.matchNo}-${idx}-${player.playerNo}`}
              player={player}
              otherWon={other?.result === "WIN"}
              showStats={finished || live}
              highlightCountry={highlightCountry}
              pbaCode={pbaCode}
            />
          );
        })}
      </div>

      {/* Action footer */}
      {(match.hasRecord || vodHref || highlightHref) && (
        <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-secondary/20 px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {vodHref && (
              <a
                href={vodHref}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
              >
                <PlayCircle className="size-3.5" aria-hidden="true" />
                <span>SOOP VOD</span>
                <ExternalLink className="size-3 opacity-70" aria-hidden="true" />
              </a>
            )}
            {highlightHref && (
              <a
                href={highlightHref}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
              >
                <Film className="size-3.5" aria-hidden="true" />
                <span>Highlight</span>
                <ExternalLink className="size-3 opacity-70" aria-hidden="true" />
              </a>
            )}
          </div>

          {match.hasRecord && (
            <Link
              href={`/umb/matches/${match.matchNo}?game=${gameNo}`}
              prefetch={false}
              className="ml-auto inline-flex items-center gap-1 font-semibold text-[var(--pba)] hover:underline"
            >
              <FileBarChart2 className="size-3.5" aria-hidden="true" />
              <span>Inning Scorecard</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          )}
        </footer>
      )}
    </article>
  );
}

function MatchPlayerRow({
  player,
  otherWon,
  showStats,
  highlightCountry,
  pbaCode,
}: {
  player: UmbMatchPlayer;
  otherWon: boolean;
  showStats: boolean;
  highlightCountry: string;
  pbaCode: string | null;
}) {
  const tbd = isPlayerTbd(player);
  if (tbd) {
    return (
      <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-grid size-6 shrink-0 place-items-center rounded-full border border-dashed border-border bg-secondary/50 font-mono text-[9px] font-semibold text-muted-foreground"
          >
            ?
          </span>
          <span className="italic">TBD (Qualifier)</span>
        </div>
        <span className="font-mono text-sm text-muted-foreground">—</span>
      </div>
    );
  }

  const won = player.result === "WIN";
  const name = formatUmbPlayerName(player);
  const iso2 = umbFlagCode(player.nationality);
  const isHighlighted = highlightCountry !== "ALL" && iso2 === highlightCountry;
  const hrLabel =
    player.highRun2 > 0
      ? `${player.highRun1}/${player.highRun2}`
      : player.highRun1 > 0
        ? String(player.highRun1)
        : "—";

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2.5 px-3.5 py-2.5",
        isHighlighted && "bg-[var(--pba)]/[0.05]",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {player.playerNo > 0 ? (
          <Link
            href={`/umb/players/${player.playerNo}`}
            prefetch={false}
            className="shrink-0"
            aria-label={`View ${name} UMB profile`}
          >
            <UmbPlayerAvatar photoUrl={player.photoUrl} name={name} size="xs" />
          </Link>
        ) : (
          <UmbPlayerAvatar photoUrl={player.photoUrl} name={name} size="xs" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <UmbCountryFlag code={player.nationality} />
            {player.playerNo > 0 ? (
              <Link
                href={`/umb/players/${player.playerNo}`}
                prefetch={false}
                className={cn(
                  "truncate text-[13px] hover:text-[var(--pba)] hover:underline",
                  won || isHighlighted
                    ? "font-semibold text-foreground"
                    : otherWon
                      ? "font-normal text-muted-foreground"
                      : "font-medium text-foreground",
                )}
                title={name}
              >
                {name}
              </Link>
            ) : (
              <span
                className={cn(
                  "truncate text-[13px]",
                  won || isHighlighted
                    ? "font-semibold text-foreground"
                    : otherWon
                      ? "font-normal text-muted-foreground"
                      : "font-medium text-foreground",
                )}
                title={name}
              >
                {name}
              </span>
            )}
            {player.brokeFirst && (
              <span
                className="rounded bg-secondary px-1 py-px font-mono text-[9.5px] font-medium uppercase tracking-wide text-muted-foreground"
                title="Broke first"
              >
                Break
              </span>
            )}
            {pbaCode && (
              <Link
                href={`/players/${encodeURIComponent(pbaCode)}`}
                prefetch={false}
                className="inline-flex shrink-0 items-center rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] transition-colors hover:bg-[var(--pba)]/20 hover:no-underline"
                title="View PBA Tour profile"
              >
                PBA ↗
              </Link>
            )}
          </div>
          {showStats && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
              <span>{player.innings} inn</span>
              <span>AVG {formatAvg(player.average)}</span>
              <span>HR {hrLabel}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-baseline gap-1 font-mono tabular-nums">
        <span
          className={cn(
            "text-lg leading-none",
            won
              ? "font-bold text-foreground"
              : otherWon
                ? "font-medium text-muted-foreground"
                : "font-semibold text-foreground",
          )}
        >
          {showStats ? player.score : "—"}
        </span>
        {player.extScore > 0 && (
          <span
            className="text-xs font-semibold text-amber-700 dark:text-amber-400"
            title="Penalty shootout points"
          >
            ({player.extScore})
          </span>
        )}
      </div>
    </div>
  );
}
