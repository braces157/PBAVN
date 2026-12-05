export default function PlayerMatchesLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading player match history…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3 w-56 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-52 animate-pulse rounded bg-secondary" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="h-10 w-80 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
            <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
          </div>
        </div>
      </header>

      <div className="wrap py-5" aria-hidden="true">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap gap-6">
            {[0, 1, 2, 3, 4].map((cell) => (
              <div key={cell} className="space-y-1.5">
                <div className="h-2.5 w-12 animate-pulse rounded bg-secondary" />
                <div className="h-5 w-16 animate-pulse rounded bg-secondary" />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {[0, 1, 2, 3, 4].map((dot) => (
              <div key={dot} className="h-5 w-5 animate-pulse rounded bg-secondary" />
            ))}
          </div>
        </div>

        <div className="mb-4 h-10 w-72 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="h-9 border-b border-border bg-secondary/40" />
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center gap-4 border-b border-border/60 px-4 py-3 last:border-0"
            >
              <div className="h-3.5 w-14 animate-pulse rounded bg-secondary" />
              <div className="h-3.5 w-40 animate-pulse rounded bg-secondary" />
              <div className="h-5 w-5 animate-pulse rounded bg-secondary" />
              <div className="ml-auto h-3.5 w-12 animate-pulse rounded bg-secondary" />
              <div className="h-3.5 w-14 animate-pulse rounded bg-secondary" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
