export default function UmbTournamentLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading UMB Tournament Centre…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3.5 w-48 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-80 max-w-[85vw] animate-pulse rounded bg-secondary" />
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="h-9 w-64 animate-pulse rounded-lg bg-secondary" />
            <div className="h-8 w-20 animate-pulse rounded-lg bg-secondary" />
          </div>
          <div className="mt-4 h-16 animate-pulse rounded-xl border border-border bg-secondary/35" />
        </div>
      </header>

      <div className="wrap space-y-5 py-6 pb-12" aria-hidden="true">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
            ))}
          </div>
          <div className="mt-3 h-8 w-64 animate-pulse rounded-md bg-secondary" />
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border/70 bg-secondary/35 px-3.5 py-2">
                <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
              </div>
              <div className="space-y-3 p-3.5">
                <div className="h-5 w-4/5 animate-pulse rounded bg-secondary" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-secondary" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
