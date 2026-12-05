export default function TeamMatchDetailLoading() {
  return (
    <div role="status" aria-busy="true">
      <p className="sr-only">Loading Team League match sheet…</p>

      <div className="border-b border-border bg-card" aria-hidden="true">
        <div className="wrap py-5 sm:py-6">
          <div className="flex items-center gap-2">
            <div className="h-3 w-20 animate-pulse rounded bg-secondary/70" />
            <div className="h-3 w-16 animate-pulse rounded bg-secondary/70" />
            <div className="h-3 w-28 animate-pulse rounded bg-secondary" />
          </div>
          <div className="mt-2 h-8 w-72 animate-pulse rounded-md bg-secondary sm:w-96" />
          <div className="mt-1.5 h-3.5 w-48 animate-pulse rounded bg-secondary/70" />
        </div>
      </div>

      <div className="wrap space-y-6 py-6" aria-hidden="true">
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-end">
              <div className="h-5 w-28 animate-pulse rounded bg-secondary sm:w-36" />
              <div className="h-12 w-12 shrink-0 animate-pulse rounded-xl bg-secondary" />
            </div>
            <div className="flex flex-col items-center gap-1.5 px-2">
              <div className="h-9 w-20 animate-pulse rounded-md bg-secondary" />
              <div className="h-3 w-16 animate-pulse rounded bg-secondary/70" />
            </div>
            <div className="flex flex-col-reverse items-center gap-2 sm:flex-row">
              <div className="h-12 w-12 shrink-0 animate-pulse rounded-xl bg-secondary" />
              <div className="h-5 w-28 animate-pulse rounded bg-secondary sm:w-36" />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((set) => (
            <div key={set} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border/60 bg-secondary/35 px-4 py-2">
                <div className="h-3.5 w-32 animate-pulse rounded bg-secondary" />
                <div className="h-3.5 w-20 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 py-3.5">
                <div className="flex justify-end">
                  <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                </div>
                <div className="h-6 w-14 animate-pulse rounded bg-secondary" />
                <div>
                  <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
