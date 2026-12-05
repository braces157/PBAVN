export default function PlayerProfileLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading player profile and statistics…</p>

      {/* Matches the fixed dark Player Hero so transitions never flash white */}
      <section className="border-b border-zinc-800/80 bg-zinc-950 text-zinc-50" aria-hidden="true">
        <div className="wrap">
          <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <div className="h-3.5 w-44 animate-pulse rounded bg-zinc-800" />
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 animate-pulse rounded-md bg-zinc-800 sm:h-8 sm:w-8" />
              <div className="h-10 w-20 animate-pulse rounded-md bg-zinc-800 sm:h-8" />
              <div className="h-10 w-28 animate-pulse rounded-md bg-zinc-800 sm:h-8" />
              <div className="h-10 w-28 animate-pulse rounded-md bg-zinc-700 sm:h-8" />
            </div>
          </div>

          <div className="grid gap-5 pb-7 pt-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end sm:gap-7">
            <div className="aspect-[4/5] w-[128px] animate-pulse rounded-xl border border-zinc-800 bg-zinc-900 sm:w-[152px]" />

            <div className="min-w-0">
              <div className="h-3.5 w-48 animate-pulse rounded bg-zinc-800" />
              <div className="mt-3 h-9 w-64 max-w-full animate-pulse rounded bg-zinc-800" />
              <div className="mt-2.5 h-4 w-52 animate-pulse rounded bg-zinc-900" />

              <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60 lg:grid-cols-5">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="border-b border-r border-zinc-800 px-4 py-3.5 even:border-r-0 last:col-span-2 last:border-b-0 last:border-r-0 lg:border-b-0 lg:even:border-r lg:last:col-span-1"
                  >
                    <div className="h-2.5 w-16 animate-pulse rounded bg-zinc-800" />
                    <div className="mt-2 h-6 w-20 animate-pulse rounded bg-zinc-700" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap py-6" aria-hidden="true">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="h-3 w-28 animate-pulse rounded bg-secondary" />
                <div className="mt-2 h-6 w-36 animate-pulse rounded bg-secondary" />
              </div>
              <div className="h-10 w-72 max-w-full animate-pulse rounded-lg bg-secondary sm:h-8" />
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="grid grid-cols-2 md:grid-cols-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="border-b border-r border-border/60 px-4 py-4 even:border-r-0 md:border-b-0 md:even:border-r md:last:border-r-0"
                  >
                    <div className="h-2.5 w-16 animate-pulse rounded bg-secondary" />
                    <div className="mt-2 h-7 w-20 animate-pulse rounded bg-secondary" />
                    <div className="mt-2.5 h-3 w-24 animate-pulse rounded bg-secondary/70" />
                  </div>
                ))}
              </div>
              <div className="grid gap-4 border-t border-border bg-secondary/40 px-4 py-4 md:grid-cols-2">
                <div className="h-6 animate-pulse rounded bg-secondary" />
                <div className="h-6 animate-pulse rounded bg-secondary" />
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <div className="rounded-xl border border-border bg-card p-4 space-y-3.5">
                <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
                {[0, 1, 2, 3, 4].map((row) => (
                  <div key={row} className="h-4 animate-pulse rounded bg-secondary/80" />
                ))}
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="h-4 w-20 animate-pulse rounded bg-secondary" />
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {[0, 1, 2, 3, 4, 5].map((cell) => (
                    <div key={cell} className="h-12 animate-pulse rounded bg-secondary/70" />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <aside className="min-w-0 space-y-4">
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-14 animate-pulse rounded bg-secondary/70" />
                <div className="h-14 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="h-4 animate-pulse rounded bg-secondary/60" />
              <div className="h-4 animate-pulse rounded bg-secondary/60" />
            </div>
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="h-4 animate-pulse rounded bg-secondary/70" />
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
