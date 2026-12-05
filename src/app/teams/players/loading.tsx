export default function TeamPlayersLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading Team League player statistics…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
            <div className="h-3.5 w-48 animate-pulse rounded bg-secondary/70" />
          </div>
          <div className="mt-2 h-8 w-64 animate-pulse rounded-md bg-secondary sm:w-80" />
          <div className="mt-4 flex flex-col gap-3">
            <div className="inline-flex w-fit gap-1 rounded-lg bg-secondary/60 p-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-8 w-24 animate-pulse rounded-md bg-secondary" />
              ))}
            </div>
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-2">
                  <div className="h-3.5 w-14 animate-pulse rounded bg-secondary/70" />
                  <div className="flex gap-1.5">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="wrap py-6" aria-hidden="true">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-secondary" />
          <div className="flex gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-8 w-16 animate-pulse rounded-md bg-secondary/80" />
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="grid grid-cols-[44px_1.5fr_1fr_70px_70px_70px_70px] gap-3 border-b border-border bg-secondary/40 px-4 py-3">
            {[0, 1, 2, 3, 4, 5, 6].map((col) => (
              <div key={col} className="h-3 w-full animate-pulse rounded bg-secondary" />
            ))}
          </div>
          <div className="divide-y divide-border/60">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((row) => (
              <div
                key={row}
                className="grid grid-cols-[44px_1.5fr_1fr_70px_70px_70px_70px] items-center gap-3 px-4 py-3"
              >
                <div className="h-5 w-6 animate-pulse rounded bg-secondary/70" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-2/3 animate-pulse rounded bg-secondary/70" />
                <div className="ml-auto h-3.5 w-10 animate-pulse rounded bg-secondary/80" />
                <div className="ml-auto h-3.5 w-10 animate-pulse rounded bg-secondary/70" />
                <div className="ml-auto h-3.5 w-10 animate-pulse rounded bg-secondary/70" />
                <div className="ml-auto h-3.5 w-12 animate-pulse rounded bg-secondary" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
