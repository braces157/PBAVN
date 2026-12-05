import { AlertTriangle } from "lucide-react";
import { getRequestFailures } from "@/lib/pba/failures";
import { cn } from "@/components/ui/primitives";

export function DataStatus({
  failures: provided,
  className,
}: { failures?: string[]; className?: string } = {}) {
  const failures = provided ?? getRequestFailures();
  if (failures.length === 0) return null;

  return (
    <div
      role="status"
      className={cn(
        "mt-4 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          Partial data
        </span>
        <span className="text-muted-foreground">
          {failures.length === 1
            ? "One upstream feed did not respond, so part of this page may be missing."
            : `${failures.length} upstream feeds did not respond, so parts of this page may be missing.`}
        </span>
        <a
          href="https://www.pbatour.org/en/index"
          target="_blank"
          rel="noreferrer noopener"
          className="font-semibold text-amber-800 underline-offset-2 hover:underline dark:text-amber-300"
        >
          Check pbatour.org <span aria-hidden="true">↗</span>
          <span className="sr-only"> (opens in new tab)</span>
        </a>
      </div>
    </div>
  );
}
