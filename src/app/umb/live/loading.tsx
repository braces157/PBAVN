export default function UmbLiveLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading UMB Live Arena…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-3">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-secondary" />
        </div>
      </div>

      {/* Dark Arena hero skeleton */}
      <section className="border-b border-zinc-800 bg-zinc-950 text-zinc-50" aria-hidden="true">
        <div className="wrap py-6 sm:py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2.5">
              <div className="h-3.5 w-48 animate-pulse rounded bg-zinc-800" />
              <div className="h-8 w-80 max-w-[85vw] animate-pulse rounded bg-zinc-800" />
              <div className="h-4 w-72 max-w-[90vw] animate-pulse rounded bg-zinc-900" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-9 w-32 animate-pulse rounded-lg bg-zinc-800" />
              <div className="h-9 w-24 animate-pulse rounded-lg bg-zinc-800" />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70"
              >
                <div className="flex justify-between border-b border-zinc-800 px-3.5 py-2.5">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-800" />
                  <div className="h-4 w-14 animate-pulse rounded bg-zinc-800" />
                </div>
                <div className="space-y-3 p-3.5">
                  <div className="h-5 w-4/5 animate-pulse rounded bg-zinc-800" />
                  <div className="h-5 w-3/4 animate-pulse rounded bg-zinc-800" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="wrap py-6 pb-12" aria-hidden="true">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border px-5 py-3.5">
              <div className="h-4 w-40 animate-pulse rounded bg-secondary" />
            </div>
            <div className="divide-y divide-border">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-2 px-5 py-3.5">
                  <div className="h-3.5 w-32 animate-pulse rounded bg-secondary" />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="h-9 animate-pulse rounded-lg bg-secondary/70" />
                    <div className="h-9 animate-pulse rounded-lg bg-secondary/70" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="space-y-5">
            {[0, 1].map((card) => (
              <div key={card} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="border-b border-border bg-secondary/40 px-4 py-3">
                  <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                </div>
                <div className="space-y-2.5 p-4">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                  <div className="h-3.5 w-1/2 animate-pulse rounded bg-secondary" />
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-secondary" />
                </div>
              </div>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
}
