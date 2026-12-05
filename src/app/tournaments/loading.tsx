export default function TournamentsLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading tournaments…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-20 animate-pulse rounded bg-secondary" />
            <div className="h-3.5 w-44 animate-pulse rounded bg-secondary/70" />
          </div>
          <div className="mt-2 h-8 w-64 animate-pulse rounded-md bg-secondary sm:w-80" />
          <div className="mt-4 flex flex-col gap-2">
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
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-8 w-24 animate-pulse rounded-md bg-secondary" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap space-y-10 py-7" aria-hidden="true">
        <div>
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="h-3 w-24 animate-pulse rounded bg-secondary/70" />
              <div className="h-6 w-52 animate-pulse rounded bg-secondary" />
            </div>
            <div className="h-4 w-32 animate-pulse rounded bg-secondary/70" />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
              >
                <div className="flex items-start gap-3.5">
                  <div className="h-12 w-12 shrink-0 animate-pulse rounded-lg bg-secondary" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3 w-32 animate-pulse rounded bg-secondary/80" />
                    <div className="h-5 w-4/5 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-2/3 animate-pulse rounded bg-secondary/70" />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-border/70 pt-3">
                  <div className="h-3.5 w-32 animate-pulse rounded bg-secondary/70" />
                  <div className="h-4 w-24 animate-pulse rounded bg-secondary" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="space-y-1.5">
            <div className="h-3 w-28 animate-pulse rounded bg-secondary/70" />
            <div className="h-6 w-56 animate-pulse rounded bg-secondary" />
          </div>
          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
            <div className="grid grid-cols-[110px_1fr_140px_90px] gap-4 border-b border-border bg-secondary/40 px-4 py-2.5">
              <div className="h-3 w-12 animate-pulse rounded bg-secondary" />
              <div className="h-3 w-24 animate-pulse rounded bg-secondary" />
              <div className="h-3 w-16 animate-pulse rounded bg-secondary" />
              <div className="ml-auto h-3 w-10 animate-pulse rounded bg-secondary" />
            </div>
            <div className="divide-y divide-border/60">
              {[0, 1, 2, 3, 4, 5].map((row) => (
                <div
                  key={row}
                  className="grid grid-cols-[110px_1fr_140px_90px] items-center gap-4 px-4 py-3.5"
                >
                  <div className="h-3.5 w-24 animate-pulse rounded bg-secondary/70" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                    <div className="h-3 w-20 animate-pulse rounded bg-secondary/60" />
                  </div>
                  <div className="h-3.5 w-28 animate-pulse rounded bg-secondary/80" />
                  <div className="ml-auto h-3.5 w-16 animate-pulse rounded bg-secondary" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
