export default function TeamMatchesLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading Team League fixtures…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
            <div className="h-3.5 w-44 animate-pulse rounded bg-secondary/70" />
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

      <div className="wrap space-y-5 py-6" aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
            ))}
          </div>
          <div className="h-4 w-32 animate-pulse rounded bg-secondary/70" />
        </div>

        {[0, 1].map((day) => (
          <div key={day} className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
              <div className="h-3.5 w-32 animate-pulse rounded bg-secondary" />
              <div className="h-3.5 w-16 animate-pulse rounded bg-secondary/70" />
            </div>
            <div className="divide-y divide-border/60">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-3.5"
                >
                  <div className="flex items-center justify-end gap-2">
                    <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
                    <div className="h-6 w-6 shrink-0 animate-pulse rounded bg-secondary/80" />
                  </div>
                  <div className="h-6 w-14 animate-pulse rounded-md bg-secondary" />
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 shrink-0 animate-pulse rounded bg-secondary/80" />
                    <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
