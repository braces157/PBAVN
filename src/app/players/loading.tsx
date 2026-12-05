export default function PlayersLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading player directory…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3 w-48 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-36 animate-pulse rounded bg-secondary" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="h-10 w-80 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
            <div className="h-10 w-full animate-pulse rounded-md bg-secondary sm:h-8 sm:w-72" />
          </div>
        </div>
      </header>

      <div className="wrap py-6" aria-hidden="true">
        <div className="mb-4 flex items-center justify-between">
          <div className="h-3.5 w-36 animate-pulse rounded bg-secondary" />
          <div className="hidden h-3.5 w-48 animate-pulse rounded bg-secondary sm:block" />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="flex items-start gap-3 p-4">
                <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-secondary" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3.5 w-20 animate-pulse rounded bg-secondary" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-secondary/70" />
                </div>
              </div>
              <div className="grid grid-cols-4 divide-x divide-border/60 border-t border-border/60 bg-secondary/40">
                {[0, 1, 2, 3].map((cell) => (
                  <div key={cell} className="space-y-1.5 px-2 py-2.5">
                    <div className="mx-auto h-2.5 w-8 animate-pulse rounded bg-secondary" />
                    <div className="mx-auto h-3.5 w-10 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
