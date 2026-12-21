import { ChevronLeft, ChevronRight } from "lucide-react";
import { grouped } from "@/lib/format";
import type { paginate } from "./umb-directory-model";

export function UmbPagination({
  pagination: { page, pageCount, start, visible },
  total,
  onPageChange,
}: {
  pagination: ReturnType<typeof paginate>;
  total: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-secondary/30 px-4 py-3 text-xs sm:px-5">
      <span className="font-mono tabular-nums text-muted-foreground">
        Showing {grouped(start + 1)}–{grouped(start + visible.length)} of{" "}
        {grouped(total)}
      </span>

      {pageCount > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            Prev
          </button>
          <span className="px-2 font-mono tabular-nums text-muted-foreground">
            {page} / {pageCount}
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
          >
            Next
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
