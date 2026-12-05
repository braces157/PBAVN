export default function CompareLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading head-to-head comparison…</p>

      <header className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="h-3 w-56 animate-pulse rounded bg-secondary" />
          <div className="mt-2 h-8 w-44 animate-pulse rounded bg-secondary" />

          {/* ComparePicker shape */}
          <div className="mt-4 grid max-w-2xl gap-2 sm:grid-cols-[1fr_auto_1fr_auto]">
            <div className="h-10 animate-pulse rounded-md bg-secondary sm:h-9" />
            <div className="h-10 animate-pulse rounded-md bg-secondary sm:h-9 sm:w-9" />
            <div className="h-10 animate-pulse rounded-md bg-secondary sm:h-9" />
            <div className="h-10 w-full animate-pulse rounded-md bg-secondary sm:h-9 sm:w-20" />
          </div>
          <div className="mt-2.5 h-10 w-80 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
        </div>
      </header>

      <div className="wrap py-6" aria-hidden="true">
        {/* Dual CompareCards */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="flex items-center gap-3.5 rounded-xl border border-border border-l-2 border-l-emerald-500/60 bg-card p-4">
            <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-secondary" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
              <div className="h-5 w-40 animate-pulse rounded bg-secondary" />
              <div className="h-3 w-48 animate-pulse rounded bg-secondary/70" />
            </div>
          </div>
          <div className="flex items-center gap-3.5 rounded-xl border border-border border-l-2 border-l-amber-500/60 bg-card p-4">
            <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-secondary" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
              <div className="h-5 w-40 animate-pulse rounded bg-secondary" />
              <div className="h-3 w-48 animate-pulse rounded bg-secondary/70" />
            </div>
          </div>
        </div>

        {/* H2H comparison card skeleton */}
        <div className="mt-8 overflow-hidden rounded-xl border border-border bg-card">
          <div className="grid grid-cols-3 items-center gap-2 border-b border-border bg-secondary/40 px-5 py-5">
            <div className="space-y-2">
              <div className="h-4 w-20 animate-pulse rounded bg-secondary" />
              <div className="h-8 w-10 animate-pulse rounded bg-secondary" />
            </div>
            <div className="mx-auto space-y-2">
              <div className="mx-auto h-3 w-20 animate-pulse rounded bg-secondary" />
              <div className="mx-auto h-3 w-24 animate-pulse rounded bg-secondary/70" />
            </div>
            <div className="ml-auto space-y-2">
              <div className="ml-auto h-4 w-20 animate-pulse rounded bg-secondary" />
              <div className="ml-auto h-8 w-10 animate-pulse rounded bg-secondary" />
            </div>
          </div>
          <div className="divide-y divide-border/60">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="space-y-2 px-5 py-3">
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-12 animate-pulse rounded bg-secondary" />
                  <div className="h-3 w-24 animate-pulse rounded bg-secondary/80" />
                  <div className="h-3.5 w-12 animate-pulse rounded bg-secondary" />
                </div>
                <div className="h-1.5 animate-pulse rounded-full bg-secondary" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
