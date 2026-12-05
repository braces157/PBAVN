export default function NewsLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading newsroom…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="flex items-center gap-2">
            <div className="h-3.5 w-20 animate-pulse rounded bg-secondary" />
            <div className="h-3.5 w-44 animate-pulse rounded bg-secondary/70" />
          </div>
          <div className="mt-2 h-8 w-44 animate-pulse rounded-md bg-secondary sm:w-56" />
          <div className="mt-4 inline-flex gap-1 rounded-lg bg-secondary/60 p-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-8 w-24 animate-pulse rounded-md bg-secondary" />
            ))}
          </div>
        </div>
      </div>

      <div className="wrap space-y-6 py-6" aria-hidden="true">
        <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[1.25fr_1fr]">
          <div className="aspect-[16/10] w-full animate-pulse bg-secondary" />
          <div className="flex flex-col justify-between gap-4 p-5 sm:p-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-5 w-16 animate-pulse rounded-md bg-secondary" />
                <div className="h-4 w-24 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="h-7 w-full animate-pulse rounded bg-secondary" />
              <div className="h-7 w-4/5 animate-pulse rounded bg-secondary" />
              <div className="space-y-1.5 pt-1">
                <div className="h-3.5 w-full animate-pulse rounded bg-secondary/70" />
                <div className="h-3.5 w-5/6 animate-pulse rounded bg-secondary/70" />
              </div>
            </div>
            <div className="h-4 w-24 animate-pulse rounded bg-secondary" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="aspect-[16/10] w-full animate-pulse bg-secondary" />
              <div className="space-y-2.5 p-4">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-14 animate-pulse rounded bg-secondary" />
                  <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/70" />
                </div>
                <div className="h-5 w-full animate-pulse rounded bg-secondary" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-secondary" />
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="aspect-[16/10] w-full animate-pulse bg-secondary" />
              <div className="space-y-2 p-4">
                <div className="h-3.5 w-24 animate-pulse rounded bg-secondary/70" />
                <div className="h-4 w-full animate-pulse rounded bg-secondary" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-secondary" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
