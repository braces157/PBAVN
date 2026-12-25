import { useCallback, useEffect, useRef, useState } from "react";
import { grouped } from "@/lib/format";

/**
 * The rest of a long list. Pages send only the first screenful; the whole list is fetched
 * the first time a search, filter, sort or page turn needs it.
 */
export function useFullRows<T>(url: string, needed: boolean) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);

  const load = useCallback(() => {
    if (requested.current) return;
    requested.current = true;
    setFailed(false);
    fetch(url)
      .then((res) => (res.ok ? (res.json() as Promise<{ rows: T[] }>) : Promise.reject(new Error(String(res.status)))))
      .then((data) => setRows(data.rows))
      .catch(() => {
        requested.current = false;
        setFailed(true);
      });
  }, [url]);

  useEffect(() => {
    if (needed) load();
  }, [needed, load]);

  return { rows, failed, load };
}

export function FullRowsStatus({ total, failed, onRetry }: { total: number; failed: boolean; onRetry: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-2 px-4 py-12 text-xs text-muted-foreground">
      {failed ? (
        <>
          <span>Could not load the full list.</span>
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer font-semibold text-foreground underline-offset-2 hover:underline"
          >
            Retry
          </button>
        </>
      ) : (
        <span>Loading all {grouped(total)} players…</span>
      )}
    </div>
  );
}
