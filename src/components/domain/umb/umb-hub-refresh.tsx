"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { overviewRefreshDelay } from "@/lib/umb/overview-refresh";

export function UmbHubRefresh({ fetchedAt, live, degraded }: {
  fetchedAt: string;
  live: boolean;
  degraded: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const attempts = useRef(0);

  useEffect(() => {
    attempts.current = 0;
  }, [live, degraded]);

  useEffect(() => {
    if (pending) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const age = Date.now() - Date.parse(fetchedAt);
      const delay = overviewRefreshDelay({ live, degraded }, age, attempts.current);
      if (delay === null) return;
      timer = setTimeout(() => {
        attempts.current++;
        startTransition(() => router.refresh());
      }, delay);
    };
    const onVisibility = () => {
      attempts.current = 0;
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchedAt, live, degraded, pending, router]);

  return null;
}
