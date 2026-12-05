export default function LiveLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading Live Arena…</p>

      {/* Dark full-bleed Live Arena hero skeleton */}
      <section className="border-b border-zinc-800 bg-zinc-950 text-zinc-50">
        <div className="wrap py-6 sm:py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2.5">
              <div className="h-3.5 w-44 animate-pulse rounded bg-zinc-800" />
              <div className="h-8 w-72 max-w-[85vw] animate-pulse rounded bg-zinc-800" />
              <div className="h-4 w-80 max-w-[90vw] animate-pulse rounded bg-zinc-900" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-9 w-20 animate-pulse rounded-md bg-zinc-800" />
              <div className="h-9 w-24 animate-pulse rounded-md bg-zinc-800" />
              <div className="h-9 w-28 animate-pulse rounded-md bg-zinc-700" />
            </div>
          </div>

          <div className="mt-5 flex gap-2.5 overflow-hidden sm:grid sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="w-[236px] shrink-0 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 sm:w-auto"
              >
                <div className="mb-3 flex justify-between">
                  <div className="h-3 w-16 animate-pulse rounded bg-zinc-800" />
                  <div className="h-3 w-10 animate-pulse rounded bg-zinc-800" />
                </div>
                <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-800" />
                <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-zinc-800" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2-column content skeleton matching LivePage */}
      <div className="wrap py-6 pb-12">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
          <div className="min-w-0 space-y-5">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border px-5 py-3.5">
                <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-4 px-5 py-3">
                    <div className="h-4 w-16 shrink-0 animate-pulse rounded bg-secondary" />
                    <div className="h-4 flex-1 animate-pulse rounded bg-secondary" />
                    <div className="h-5 w-14 shrink-0 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="min-w-0 space-y-5">
            {[0, 1].map((card) => (
              <div key={card} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="border-b border-border px-4 py-3">
                  <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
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
