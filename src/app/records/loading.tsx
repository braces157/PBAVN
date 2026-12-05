export default function RecordsLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading tour statistics and records…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3 w-52 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-64 animate-pulse rounded bg-secondary" />
          <div className="mt-4 space-y-2">
            <div className="h-10 w-96 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
            <div className="h-10 w-80 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
          </div>
        </div>
      </header>

      <div className="wrap py-6" aria-hidden="true">
        <div className="space-y-1.5">
          <div className="h-3 w-28 animate-pulse rounded bg-secondary" />
          <div className="h-6 w-56 animate-pulse rounded bg-secondary" />
        </div>

        {/* Category leader cards grid */}
        <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, cardIdx) => (
            <div
              key={cardIdx}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="border-b border-border bg-secondary/40 px-4 py-2.5">
                <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border/60">
                {[0, 1, 2, 3, 4].map((row) => (
                  <div key={row} className="flex items-center gap-2.5 px-4 py-2.5">
                    <div className="h-5 w-5 shrink-0 animate-pulse rounded-md bg-secondary" />
                    <div className="h-3.5 flex-1 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-12 shrink-0 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Season form table skeleton */}
        <div className="mt-10 space-y-3">
          <div className="h-6 w-48 animate-pulse rounded bg-secondary" />
          <div className="h-10 w-full max-w-2xl animate-pulse rounded-lg bg-secondary sm:h-8" />
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="h-9 border-b border-border bg-secondary/40" />
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-4 border-b border-border/60 px-4 py-3 last:border-0"
              >
                <div className="h-5 w-5 shrink-0 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-36 animate-pulse rounded bg-secondary" />
                <div className="ml-auto h-3.5 w-14 animate-pulse rounded bg-secondary" />
                <div className="hidden h-3.5 w-12 animate-pulse rounded bg-secondary sm:block" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
