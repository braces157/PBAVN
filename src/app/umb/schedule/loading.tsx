export default function UmbScheduleLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading UMB Player Schedule…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3.5 w-44 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-80 max-w-[85vw] animate-pulse rounded bg-secondary" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="h-9 w-72 animate-pulse rounded-lg bg-secondary" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-secondary" />
          </div>
        </div>
      </header>

      <div className="wrap space-y-5 py-6 pb-12" aria-hidden="true">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-5 py-3.5">
            <div className="h-8 w-64 animate-pulse rounded-md bg-secondary" />
            <div className="flex gap-2">
              <div className="h-8 w-44 animate-pulse rounded-lg bg-secondary" />
              <div className="h-8 w-40 animate-pulse rounded-lg bg-secondary" />
            </div>
          </div>
          <div className="space-y-3 border-b border-border bg-secondary/15 px-5 py-3.5">
            <div className="flex flex-wrap gap-2">
              <div className="h-8 w-64 animate-pulse rounded-md bg-secondary" />
              <div className="h-8 w-44 animate-pulse rounded-md bg-secondary" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="h-7 w-16 animate-pulse rounded-md bg-secondary" />
              ))}
            </div>
          </div>
          <div className="flex gap-1.5 px-5 py-3">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="divide-y divide-border/70">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="space-y-2 px-5 py-3.5">
                <div className="h-3.5 w-44 animate-pulse rounded bg-secondary" />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="h-9 animate-pulse rounded-lg bg-secondary/70" />
                  <div className="h-9 animate-pulse rounded-lg bg-secondary/70" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
