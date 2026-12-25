import Link from "@/components/ui/link";
import { grouped } from "@/lib/format";
import { EmptyState, RankBadge } from "@/components/ui/primitives";
import { displayNameOf } from "./umb-directory-model";
import { federationLabel, formatAvg, umbFlagCode } from "./umb-format";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbPagination } from "./umb-pagination";
import { UmbSortableHeader } from "./umb-sort-button";
import { FullRowsStatus } from "./use-full-rows";
import type { UmbDirectoryState } from "./use-umb-directory-state";

export function UmbDirectoryTable({
  filters: { sortKey, sortDir },
  pagination,
  matchCount,
  playerCount,
  waiting,
  failed,
  load,
  selectSort,
  resetFilters,
  setPage,
}: Pick<
  UmbDirectoryState,
  "filters" | "pagination" | "matchCount" | "playerCount" | "waiting" | "failed" | "load" | "selectSort" | "resetFilters" | "setPage"
>) {
  const { visible } = pagination;
  if (waiting) return <FullRowsStatus total={playerCount} failed={failed} onRetry={load} />;
  if (visible.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          title="No players match your filter"
          description="Try searching another name or resetting the country filter."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
            >
              Reset filters
            </button>
          }
        />
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-secondary/50 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
              <UmbSortableHeader
                className="w-[46px] px-2.5 py-2.5 sm:w-[68px] sm:px-4"
                label="Rank"
                active={sortKey === "rank"}
                dir={sortDir}
                onClick={() => selectSort("rank")}
              />
              <th scope="col" className="px-2 py-2.5 sm:px-3">
                Player
              </th>
              <th scope="col" className="hidden px-3 py-2.5 sm:table-cell">
                Nation
              </th>
              <UmbSortableHeader
                className="px-3 py-2.5 text-right"
                label="AVG"
                align="right"
                active={sortKey === "avg"}
                dir={sortDir}
                onClick={() => selectSort("avg")}
              />
              <UmbSortableHeader
                className="hidden px-3 py-2.5 text-right sm:table-cell"
                label="Best HR"
                align="right"
                active={sortKey === "hr"}
                dir={sortDir}
                onClick={() => selectSort("hr")}
              />
              <UmbSortableHeader
                className="hidden px-3 py-2.5 text-right md:table-cell"
                label="W–L"
                align="right"
                active={sortKey === "wins"}
                dir={sortDir}
                onClick={() => selectSort("wins")}
              />
              <UmbSortableHeader
                className="hidden px-4 py-2.5 text-right lg:table-cell"
                label="Matches"
                align="right"
                active={sortKey === "matches"}
                dir={sortDir}
                onClick={() => selectSort("matches")}
              />
            </tr>
          </thead>

          <tbody className="divide-y divide-border/60">
            {visible.map((p) => {
              const name = displayNameOf(p);
              const iso2 = umbFlagCode(p.nationality);
              const winPct =
                p.matches > 0 ? Math.round((p.wins / p.matches) * 100) : null;

              return (
                <tr
                  key={p.playerNo}
                  className="transition-colors hover:bg-accent/40"
                >
                  <td className="px-2.5 py-2.5 sm:px-4">
                    {p.worldRank ? (
                      <RankBadge rank={p.worldRank} size="sm" />
                    ) : (
                      <span className="font-mono text-xs text-muted-foreground">—</span>
                    )}
                  </td>

                  <td className="px-2 py-2.5 sm:px-3">
                    <div className="flex items-center gap-2.5">
                      <Link
                        href={`/umb/players/${p.playerNo}`}
                        prefetch={false}
                        className="shrink-0 hover:no-underline"
                        tabIndex={-1}
                        aria-hidden="true"
                      >
                        <UmbPlayerAvatar photoUrl={p.photoUrl} name={name} size="sm" />
                      </Link>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/umb/players/${p.playerNo}`}
                            prefetch={false}
                            className="truncate font-semibold text-foreground hover:text-[var(--pba)] hover:underline"
                          >
                            {name}
                          </Link>
                          {p.pbaMemCode && (
                            <Link
                              href={`/players/${encodeURIComponent(p.pbaMemCode)}`}
                              prefetch={false}
                              className="inline-flex shrink-0 items-center rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[12px] font-semibold text-[var(--pba)] transition-colors hover:bg-[var(--pba)]/20 hover:no-underline"
                              title="Open PBA Tour profile"
                            >
                              PBA ↗
                            </Link>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 sm:hidden">
                            <UmbCountryFlag code={iso2} />
                            <span className="font-mono">{iso2 || p.nationality}</span>
                          </span>
                          {p.nameKo && p.nameKo !== name && (
                            <span className="truncate">{p.nameKo}</span>
                          )}
                          {p.worldPoints !== null && (
                            <span className="font-mono tabular-nums">
                              {grouped(p.worldPoints)} pts
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="hidden px-3 py-2.5 sm:table-cell">
                    {iso2 ? (
                      <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                        <UmbCountryFlag code={iso2} />
                        <span className="font-mono font-semibold text-foreground">{iso2}</span>
                        <span className="hidden xl:inline">{federationLabel(iso2)}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>

                  <td className="px-3 py-2.5 text-right font-mono text-sm font-semibold tabular-nums text-foreground">
                    {formatAvg(p.average)}
                  </td>

                  <td className="hidden px-3 py-2.5 text-right font-mono text-sm tabular-nums text-foreground sm:table-cell">
                    {p.bestHighRun > 0 ? p.bestHighRun : "—"}
                  </td>

                  <td className="hidden px-3 py-2.5 text-right font-mono text-xs tabular-nums md:table-cell">
                    <span className="font-semibold text-foreground">
                      {p.wins}–{p.losses}
                      {p.draws > 0 ? `–${p.draws}` : ""}
                    </span>
                    {winPct !== null && (
                      <span className="ml-1.5 text-muted-foreground">({winPct}%)</span>
                    )}
                  </td>

                  <td className="hidden px-4 py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground lg:table-cell">
                    <span className="font-medium text-foreground">{p.matches}</span>
                    <span className="ml-1">({p.eventsCount} ev)</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <UmbPagination
        pagination={pagination}
        total={matchCount}
        onPageChange={setPage}
      />
    </>
  );
}
