export default function UmbPlayerProfileLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading UMB player profile…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-3">
          <div className="h-9 w-80 max-w-full animate-pulse rounded-lg bg-secondary" />
        </div>
      </div>

      <div className="wrap space-y-6 pb-12 pt-5" aria-hidden="true">
        <div className="flex items-center justify-between">
          <div className="h-4 w-56 animate-pulse rounded bg-secondary" />
          <div className="h-8 w-20 animate-pulse rounded-lg bg-secondary" />
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-4">
              <div className="size-20 shrink-0 animate-pulse rounded-full bg-secondary" />
              <div className="space-y-2">
                <div className="h-5 w-40 animate-pulse rounded bg-secondary" />
                <div className="h-8 w-64 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-44 animate-pulse rounded bg-secondary/70" />
              </div>
            </div>
            <div className="h-9 w-36 animate-pulse rounded-lg bg-secondary" />
          </div>
          <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="space-y-2 bg-card p-4">
                <div className="h-3 w-20 animate-pulse rounded bg-secondary" />
                <div className="h-6 w-16 animate-pulse rounded bg-secondary" />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_328px]">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="divide-y divide-border/70">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-2 px-5 py-4">
                  <div className="h-3.5 w-48 animate-pulse rounded bg-secondary" />
                  <div className="h-5 w-3/4 animate-pulse rounded bg-secondary" />
                </div>
              ))}
            </div>
          </div>

          <aside className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border bg-secondary/40 px-4 py-3">
                <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
              </div>
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-12 animate-pulse rounded-lg bg-secondary/70" />
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
