export default function UmbRankingsLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading UMB WorldPlayers rankings…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3.5 w-44 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-64 animate-pulse rounded bg-secondary" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="h-9 w-64 animate-pulse rounded-lg bg-secondary" />
            <div className="h-8 w-36 animate-pulse rounded-lg bg-secondary" />
          </div>
        </div>
      </header>

      <div className="wrap space-y-5 py-6 pb-12" aria-hidden="true">
        {/* Top 3 podium cards */}
        <div className="grid gap-3.5 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="size-6 shrink-0 animate-pulse rounded-md bg-secondary" />
              <div className="size-11 shrink-0 animate-pulse rounded-full bg-secondary" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="h-6 w-16 shrink-0 animate-pulse rounded-md bg-secondary" />
            </div>
          ))}
        </div>

        <div className="h-11 animate-pulse rounded-xl border border-border bg-secondary/40" />

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="border-b border-border bg-secondary/40 px-5 py-3">
            <div className="h-4 w-44 animate-pulse rounded bg-secondary" />
          </div>
          <div className="space-y-3 border-b border-border bg-secondary/20 px-5 py-3.5">
            <div className="flex flex-wrap gap-2">
              <div className="h-8 w-64 animate-pulse rounded-md bg-secondary" />
              <div className="h-8 w-44 animate-pulse rounded-md bg-secondary" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="h-7 w-16 animate-pulse rounded-md bg-secondary" />
              ))}
            </div>
          </div>
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-4 border-b border-border/60 px-5 py-3 last:border-0"
            >
              <div className="size-5 shrink-0 animate-pulse rounded bg-secondary" />
              <div className="h-3.5 w-44 animate-pulse rounded bg-secondary" />
              <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/80" />
              <div className="ml-auto h-3.5 w-14 animate-pulse rounded bg-secondary" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
