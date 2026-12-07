export default function UmbMatchLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading UMB match scorecard…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-3">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-secondary" />
        </div>
      </div>

      <div className="wrap pb-12 pt-5" aria-hidden="true">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="h-4 w-60 animate-pulse rounded bg-secondary" />
          <div className="h-8 w-20 animate-pulse rounded-lg bg-secondary" />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
          <div className="min-w-0 space-y-5">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-3">
                <div className="h-4 w-52 animate-pulse rounded bg-secondary" />
                <div className="h-5 w-14 animate-pulse rounded bg-secondary" />
              </div>
              <div className="grid grid-cols-1 items-center gap-4 px-5 py-6 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <div className="flex items-center gap-3">
                  <div className="size-11 shrink-0 animate-pulse rounded-full bg-secondary" />
                  <div className="space-y-2">
                    <div className="h-5 w-32 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
                  </div>
                </div>
                <div className="mx-auto h-14 w-28 animate-pulse rounded-lg bg-secondary" />
                <div className="flex items-center justify-end gap-3">
                  <div className="space-y-2">
                    <div className="h-5 w-32 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
                  </div>
                  <div className="size-11 shrink-0 animate-pulse rounded-full bg-secondary" />
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border bg-secondary/40 px-4 py-3">
                <div className="h-4 w-48 animate-pulse rounded bg-secondary" />
              </div>
              <div className="space-y-4 p-4">
                <div className="h-[190px] animate-pulse rounded-lg bg-secondary/70" />
                <div className="h-64 animate-pulse rounded-lg bg-secondary/50" />
              </div>
            </div>
          </div>

          <aside className="min-w-0 space-y-4">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border bg-secondary/40 px-4 py-3">
                <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border/60">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="space-y-2 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <div className="h-3.5 w-12 animate-pulse rounded bg-secondary" />
                      <div className="h-3.5 w-20 animate-pulse rounded bg-secondary" />
                      <div className="h-3.5 w-12 animate-pulse rounded bg-secondary" />
                    </div>
                    <div className="h-1.5 w-full animate-pulse rounded-full bg-secondary" />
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
