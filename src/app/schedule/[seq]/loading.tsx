export default function EventDetailLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading tournament details…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap">
          <div className="flex items-center gap-2 py-3">
            <div className="h-3 w-20 animate-pulse rounded bg-secondary/70" />
            <div className="h-3 w-16 animate-pulse rounded bg-secondary/70" />
            <div className="h-3 w-20 animate-pulse rounded bg-secondary/70" />
            <div className="h-3 w-40 animate-pulse rounded bg-secondary" />
          </div>

          <div className="flex flex-wrap items-start gap-x-4 gap-y-3 pb-4 pt-1">
            <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-secondary" />
            <div className="min-w-0 flex-1 basis-full space-y-2 sm:basis-[320px]">
              <div className="flex items-center gap-2">
                <div className="h-3.5 w-20 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/70" />
                <div className="h-3.5 w-16 animate-pulse rounded bg-secondary/60" />
              </div>
              <div className="h-7 w-full max-w-xl animate-pulse rounded-md bg-secondary" />
              <div className="h-3.5 w-72 animate-pulse rounded bg-secondary/70" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="h-8 w-28 animate-pulse rounded-md bg-secondary" />
              <div className="h-8 w-20 animate-pulse rounded-md bg-secondary/80" />
              <div className="h-8 w-24 animate-pulse rounded-md bg-secondary/70" />
            </div>
          </div>

          <div className="flex items-center gap-5 border-t border-border/60 py-2.5">
            <div className="h-4 w-20 animate-pulse rounded bg-secondary" />
            <div className="h-4 w-16 animate-pulse rounded bg-secondary/70" />
            <div className="h-4 w-20 animate-pulse rounded bg-secondary/70" />
          </div>
        </div>
      </div>

      <div className="wrap py-5" aria-hidden="true">
        <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-[1.15fr_1fr_0.95fr]">
          {[0, 1, 2].map((col) => (
            <div key={col} className="space-y-2 bg-card px-4 py-3.5">
              <div className="h-3 w-24 animate-pulse rounded bg-secondary/70" />
              <div className="h-5 w-44 animate-pulse rounded bg-secondary" />
              <div className="h-3.5 w-36 animate-pulse rounded bg-secondary/70" />
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
            <div className="flex gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-8 w-20 animate-pulse rounded-md bg-secondary" />
              ))}
            </div>
            <div className="h-8 w-52 animate-pulse rounded-md bg-secondary/80" />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((col) => (
              <div key={col} className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div className="h-3.5 w-28 animate-pulse rounded bg-secondary" />
                {[0, 1, 2, 3].map((card) => (
                  <div key={card} className="space-y-2 rounded-lg border border-border/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-32 animate-pulse rounded bg-secondary" />
                      <div className="h-3.5 w-6 animate-pulse rounded bg-secondary/80" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-28 animate-pulse rounded bg-secondary/80" />
                      <div className="h-3.5 w-6 animate-pulse rounded bg-secondary/60" />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
