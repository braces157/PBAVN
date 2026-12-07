export default function UmbHubLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading UMB World Tour…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3.5 w-44 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-56 animate-pulse rounded bg-secondary" />
          <div className="mt-4 h-9 w-64 animate-pulse rounded-lg bg-secondary" />
        </div>
      </header>

      <div className="wrap space-y-7 py-6 pb-12" aria-hidden="true">
        {/* Spotlight card skeleton */}
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex items-start gap-4">
              <div className="size-14 shrink-0 animate-pulse rounded-lg bg-secondary" />
              <div className="space-y-2">
                <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
                <div className="h-6 w-72 max-w-[75vw] animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-52 animate-pulse rounded bg-secondary/70" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-9 w-28 animate-pulse rounded-lg bg-secondary" />
              <div className="h-9 w-36 animate-pulse rounded-lg bg-secondary" />
            </div>
          </div>
        </div>

        {/* 2-column content skeleton */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[0, 1].map((idx) => (
                <div key={idx} className="overflow-hidden rounded-xl border border-border bg-card">
                  <div className="border-b border-border bg-secondary/40 px-4 py-2.5">
                    <div className="h-3.5 w-28 animate-pulse rounded bg-secondary" />
                  </div>
                  <div className="space-y-2.5 p-3.5">
                    <div className="h-4 w-4/5 animate-pulse rounded bg-secondary" />
                    <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border bg-secondary/35 px-5 py-3.5">
                <div className="h-8 w-64 animate-pulse rounded-md bg-secondary" />
              </div>
              <div className="divide-y divide-border/70">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="flex items-center gap-3 px-5 py-3.5">
                    <div className="size-9 shrink-0 animate-pulse rounded-lg bg-secondary" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="h-3 w-28 animate-pulse rounded bg-secondary/80" />
                      <div className="h-4 w-3/5 animate-pulse rounded bg-secondary" />
                    </div>
                    <div className="h-4 w-16 shrink-0 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="min-w-0 space-y-5">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border bg-secondary/40 px-4 py-3">
                <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border/60">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="size-5 animate-pulse rounded bg-secondary" />
                      <div className="h-3.5 w-32 animate-pulse rounded bg-secondary" />
                    </div>
                    <div className="h-3.5 w-10 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
