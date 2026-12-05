import { ListRowsSkeleton, PageHeaderSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function RouteLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading scores and statistics…</p>
      <PageHeaderSkeleton />
      <div className="wrap py-6">
        <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="bg-card p-4">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="mt-2.5 h-5 w-20" />
            </div>
          ))}
        </div>

        <ListRowsSkeleton rows={8} className="mt-5" />
      </div>
    </div>
  );
}
