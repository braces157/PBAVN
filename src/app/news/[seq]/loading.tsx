export default function NewsArticleLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading article…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="mx-auto max-w-[900px] px-4 pb-6 pt-5 sm:px-6">
          <div className="flex items-center gap-2">
            <div className="h-3 w-16 animate-pulse rounded bg-secondary/70" />
            <div className="h-3 w-20 animate-pulse rounded bg-secondary" />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="h-5 w-16 animate-pulse rounded-md bg-secondary" />
            <div className="h-5 w-24 animate-pulse rounded-md bg-secondary/80" />
            <div className="h-4 w-20 animate-pulse rounded bg-secondary/70" />
          </div>

          <div className="mt-3 space-y-2">
            <div className="h-8 w-full animate-pulse rounded-md bg-secondary" />
            <div className="h-8 w-3/4 animate-pulse rounded-md bg-secondary" />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[900px] px-4 py-8 sm:px-6" aria-hidden="true">
        <div className="mb-6 aspect-[16/10] w-full animate-pulse rounded-xl bg-secondary" />

        <div className="max-w-[68ch] space-y-3">
          {[100, 96, 92, 78, 0, 100, 94, 88, 65, 0, 98, 90, 72].map((width, idx) =>
            width === 0 ? (
              <div key={idx} className="h-3" />
            ) : (
              <div
                key={idx}
                className="h-4 animate-pulse rounded bg-secondary/80"
                style={{ width: `${width}%` }}
              />
            ),
          )}
        </div>

        <div className="mt-10 border-t border-border pt-6">
          <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
          <div className="mt-3 divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-card">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="h-4 w-2/3 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/70" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
