export default function TeamsLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading Team League standings…</p>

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
              <div className="flex items-center gap-2">
                <div className="h-3.5 w-14 animate-pulse rounded bg-secondary/70" />
                <div className="flex gap-1.5">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-3.5 w-14 animate-pulse rounded bg-secondary/70" />
                <div className="flex gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap space-y-8 py-6" aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
          <div className="space-y-1.5">
            <div className="h-4 w-48 animate-pulse rounded bg-secondary" />
            <div className="h-3.5 w-64 animate-pulse rounded bg-secondary/70" />
          </div>
          <div className="h-8 w-28 animate-pulse rounded-md bg-secondary" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
              <div className="h-3.5 w-24 animate-pulse rounded bg-secondary/70" />
            </div>
            <div className="divide-y divide-border/60">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
                <div key={row} className="flex items-center gap-3 px-4 py-3">
                  <div className="h-5 w-5 shrink-0 animate-pulse rounded bg-secondary/80" />
                  <div className="h-7 w-7 shrink-0 animate-pulse rounded-md bg-secondary" />
                  <div className="h-4 flex-1 animate-pulse rounded bg-secondary" />
                  <div className="h-3.5 w-10 animate-pulse rounded bg-secondary/70" />
                  <div className="h-3.5 w-10 animate-pulse rounded bg-secondary/70" />
                  <div className="h-4 w-10 animate-pulse rounded bg-secondary" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            {[0, 1].map((panel) => (
              <div key={panel} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                  <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/70" />
                </div>
                <div className="divide-y divide-border/60">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div key={row} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="h-5 w-5 animate-pulse rounded bg-secondary/70" />
                      <div className="h-3.5 flex-1 animate-pulse rounded bg-secondary" />
                      <div className="h-3.5 w-12 animate-pulse rounded bg-secondary/80" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="h-5 w-36 animate-pulse rounded bg-secondary" />
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((card) => (
              <div key={card} className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 animate-pulse rounded-lg bg-secondary" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
                    <div className="h-3 w-16 animate-pulse rounded bg-secondary/70" />
                  </div>
                </div>
                <div className="h-3.5 w-28 animate-pulse rounded bg-secondary/70" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
