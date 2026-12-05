export default function RankingsLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading PBA and LPBA rankings…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3 w-48 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-56 animate-pulse rounded bg-secondary" />
          <div className="mt-4 flex flex-wrap gap-2">
            <div className="h-10 w-72 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
            <div className="h-10 w-48 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
          </div>
          <div className="mt-2 hidden h-8 w-96 animate-pulse rounded-lg bg-secondary sm:block" />
        </div>
      </header>

      <div className="wrap py-4 sm:py-6" aria-hidden="true">
        {/* Top 3 podium cards */}
        <div className="grid gap-3.5 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="h-6 w-6 shrink-0 animate-pulse rounded-md bg-secondary" />
              <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-secondary" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="h-6 w-16 shrink-0 animate-pulse rounded-md bg-secondary" />
            </div>
          ))}
        </div>

        {/* Stakes banner */}
        <div className="mt-5 h-11 animate-pulse rounded-xl border border-border bg-secondary/40" />

        {/* Full standings table */}
        <div className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-3">
            <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
            <div className="h-3.5 w-44 animate-pulse rounded bg-secondary" />
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-secondary/20 px-4 py-2.5">
            <div className="h-9 w-56 animate-pulse rounded-md bg-secondary sm:h-8" />
            <div className="h-8 w-72 max-w-full animate-pulse rounded-md bg-secondary/70" />
          </div>
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-4 border-b border-border/60 px-4 py-3 last:border-0"
            >
              <div className="h-5 w-5 shrink-0 animate-pulse rounded bg-secondary" />
              <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-secondary" />
              <div className="h-3.5 w-40 animate-pulse rounded bg-secondary" />
              <div className="ml-auto h-3.5 w-16 animate-pulse rounded bg-secondary" />
              <div className="hidden h-3.5 w-14 animate-pulse rounded bg-secondary/80 md:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
