"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";

const POLL_MS = 15_000;

export function LiveMatchRefresher({ syncedAt }: { syncedAt: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [elapsedSec, setElapsedSec] = useState<number | null>(null);
  const lastSyncMsRef = useRef<number>(0);

  useEffect(() => {
    lastSyncMsRef.current = Date.now();
    setElapsedSec(0);
  }, [syncedAt]);

  const triggerRefresh = useCallback(() => {
    startTransition(() => {
      router.refresh();
    });
  }, [router]);

  useEffect(() => {
    const poll = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      triggerRefresh();
    }, POLL_MS);

    const onVisibility = () => {
      if (document.hidden) return;
      if (Date.now() - lastSyncMsRef.current >= POLL_MS) {
        triggerRefresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const tick = setInterval(() => {
      if (!lastSyncMsRef.current) return;
      setElapsedSec(Math.max(0, Math.floor((Date.now() - lastSyncMsRef.current) / 1000)));
    }, 1000);

    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [triggerRefresh]);

  const statusText =
    elapsedSec === null
      ? "Auto-sync 15s"
      : elapsedSec < 60
        ? `Synced ${elapsedSec}s ago`
        : `Synced ${Math.floor(elapsedSec / 60)}m ago`;

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className="font-mono text-[11px] tabular-nums text-muted-foreground"
        suppressHydrationWarning
      >
        {isPending ? "Syncing…" : statusText}
      </span>
      <button
        type="button"
        onClick={triggerRefresh}
        disabled={isPending}
        aria-label="Refresh live match"
        title={isPending ? "Syncing live match…" : "Refresh live match"}
        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-60"
      >
        <RefreshCw className={`size-3 ${isPending ? "animate-spin" : ""}`} aria-hidden="true" />
        <span className="hidden sm:inline">{isPending ? "Syncing" : "Refresh"}</span>
      </button>
    </div>
  );
}
