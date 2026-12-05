export default function MatchLoading() {
  return (
    <div className="wrap pb-10 pt-5" aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading match scorecard…</p>

      {/* Breadcrumb & share bar skeleton */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="h-4 w-56 animate-pulse rounded bg-secondary" />
        <div className="flex items-center gap-3">
          <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
          <div className="h-8 w-20 animate-pulse rounded-lg bg-secondary" />
        </div>
      </div>

      {/* 2-column Match Centre skeleton: MatchHeader + SetNav + SetPanels | Sticky MatchTotals */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* MatchHeader scoreboard card */}
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-3">
              <div className="h-4 w-48 animate-pulse rounded bg-secondary" />
              <div className="h-5 w-14 animate-pulse rounded bg-secondary" />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-5 py-6">
              <div className="space-y-2">
                <div className="h-5 w-32 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
              </div>
              <div className="h-12 w-24 animate-pulse rounded-lg bg-secondary" />
              <div className="flex flex-col items-end space-y-2">
                <div className="h-5 w-32 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
              </div>
            </div>
            <div className="flex gap-2 border-t border-border/60 bg-secondary/30 px-4 py-2.5">
              <div className="h-7 w-28 animate-pulse rounded-md bg-secondary" />
              <div className="h-7 w-28 animate-pulse rounded-md bg-secondary" />
            </div>
          </div>

          {/* Sticky SetNav pills */}
          <div className="flex gap-1.5 rounded-xl border border-border bg-card px-3 py-2">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-8 w-16 animate-pulse rounded-md bg-secondary" />
            ))}
          </div>

          {/* SetPanel cards with chart + inning sheet */}
          {[0, 1].map((panel) => (
            <div key={panel} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-3">
                <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
                <div className="h-5 w-24 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border/60">
                {[0, 1].map((row) => (
                  <div key={row} className="flex items-center justify-between px-4 py-3">
                    <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-40 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
              <div className="space-y-3 border-t border-border/60 p-4">
                <div className="h-[180px] animate-pulse rounded-lg bg-secondary/70" />
                <div className="h-28 animate-pulse rounded-lg bg-secondary/50" />
              </div>
            </div>
          ))}
        </div>

        {/* Right-rail MatchTotals sidebar */}
        <aside className="min-w-0 space-y-4">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border bg-secondary/40 px-4 py-3">
              <div className="h-4 w-24 animate-pulse rounded bg-secondary" />
            </div>
            <div className="divide-y divide-border/60">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2 px-4 py-3">
                  <div className="flex items-center justify-between">
                    <div className="h-3.5 w-12 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-20 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-12 animate-pulse rounded bg-secondary" />
                  </div>
                  <div className="h-1.5 w-full animate-pulse rounded-full bg-secondary" />
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
