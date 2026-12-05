import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded bg-secondary motion-reduce:animate-none", className)}
      {...props}
    />
  );
}

export function PageHeaderSkeleton({
  hasFilters = false,
  className,
}: {
  hasFilters?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("border-b border-border bg-card", className)} aria-hidden="true">
      <div className="wrap py-5 sm:py-6">
        <div className="flex items-center gap-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-44" />
        </div>
        <Skeleton className="mt-2.5 h-7 w-2/3 max-w-sm sm:h-8" />
        {hasFilters && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Skeleton className="h-8 w-20 rounded-md" />
            <Skeleton className="h-8 w-24 rounded-md" />
            <Skeleton className="h-8 w-20 rounded-md" />
            <Skeleton className="h-8 w-28 rounded-md" />
          </div>
        )}
      </div>
    </div>
  );
}

export function ListRowsSkeleton({
  rows = 8,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}
      aria-hidden="true"
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 border-b border-border/60 px-4 py-3 last:border-0"
          style={{ opacity: Math.max(0.32, 1 - index * 0.085) }}
        >
          <Skeleton className="size-7 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-40 max-w-[65%]" />
            <Skeleton className="h-2.5 w-24 max-w-[40%]" />
          </div>
          <Skeleton className="ml-auto h-3.5 w-14 shrink-0" />
        </div>
      ))}
    </div>
  );
}
