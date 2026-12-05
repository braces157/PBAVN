export default function TeamDetailLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading club profile…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="flex items-center gap-2">
            <div className="h-3 w-24 animate-pulse rounded bg-secondary/70" />
            <div className="h-3 w-28 animate-pulse rounded bg-secondary" />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-secondary" />
              <div className="space-y-2">
                <div className="h-7 w-52 animate-pulse rounded-md bg-secondary sm:w-64" />
                <div className="h-3.5 w-40 animate-pulse rounded bg-secondary/70" />
              </div>
            </div>
            <div className="flex gap-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-1.5">
                  <div className="h-3 w-12 animate-pulse rounded bg-secondary/70" />
                  <div className="h-6 w-14 animate-pulse rounded bg-secondary" />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-14 animate-pulse rounded bg-secondary/70" />
              <div className="flex gap-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-14 animate-pulse rounded bg-secondary/70" />
              <div className="flex gap-1.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap space-y-8 py-6" aria-hidden="true">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 rounded-xl border border-border bg-card p-4">
              <div className="h-3 w-20 animate-pulse rounded bg-secondary/70" />
              <div className="h-7 w-16 animate-pulse rounded bg-secondary" />
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <div className="h-5 w-32 animate-pulse rounded bg-secondary" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-secondary" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                    <div className="h-3 w-24 animate-pulse rounded bg-secondary/70" />
                  </div>
                  <div className="h-4 w-12 animate-pulse rounded bg-secondary/80" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border px-4 py-3">
                <div className="h-4 w-24 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border/60">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center justify-between px-4 py-3">
                    <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/70" />
                    <div className="h-3.5 w-28 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
