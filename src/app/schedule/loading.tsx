export default function ScheduleLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading schedule…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-16 animate-pulse rounded bg-secondary" />
            <div className="h-3.5 w-48 animate-pulse rounded bg-secondary/70" />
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

      <div className="wrap pb-10 pt-5" aria-hidden="true">
        <div className="mb-3 flex gap-1.5 overflow-hidden lg:hidden">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 w-14 shrink-0 animate-pulse rounded-lg bg-secondary" />
          ))}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[118px_minmax(0,1fr)_308px]">
          <div className="hidden space-y-1.5 lg:block">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-9 w-full animate-pulse rounded-md bg-secondary/80" />
            ))}
          </div>

          <div className="min-w-0 space-y-5">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="divide-y divide-border/60">
                {[0, 1].map((row) => (
                  <div key={row} className="flex items-center gap-3 px-4 py-3.5">
                    <div className="h-8 w-12 shrink-0 animate-pulse rounded bg-secondary/80" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-secondary/70" />
                    </div>
                    <div className="hidden h-7 w-16 animate-pulse rounded bg-secondary/70 sm:block" />
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="divide-y divide-border/60">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center gap-3 px-4 py-3">
                    <div className="h-3.5 w-12 animate-pulse rounded bg-secondary/70" />
                    <div className="h-3.5 flex-1 animate-pulse rounded bg-secondary" />
                    <div className="h-3.5 w-10 animate-pulse rounded bg-secondary/80" />
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border px-4 py-3">
                <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border/60">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center gap-3 px-4 py-3.5">
                    <div className="h-8 w-12 shrink-0 animate-pulse rounded bg-secondary/70" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="h-4 w-2/3 animate-pulse rounded bg-secondary" />
                      <div className="h-3 w-2/5 animate-pulse rounded bg-secondary/70" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border px-4 py-3">
                <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
              </div>
              <div className="grid grid-cols-2 gap-px bg-border/70">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="space-y-1.5 bg-card p-3.5">
                    <div className="h-3 w-14 animate-pulse rounded bg-secondary/70" />
                    <div className="h-6 w-10 animate-pulse rounded bg-secondary" />
                  </div>
                ))}
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border px-4 py-3">
                <div className="h-4 w-24 animate-pulse rounded bg-secondary" />
              </div>
              <div className="divide-y divide-border/60">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="space-y-1 px-4 py-3">
                    <div className="h-3.5 w-32 animate-pulse rounded bg-secondary" />
                    <div className="h-3 w-24 animate-pulse rounded bg-secondary/60" />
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
