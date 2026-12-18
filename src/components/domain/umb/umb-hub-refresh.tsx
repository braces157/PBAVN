"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function UmbHubRefresh({ fetchedAt, live }: { fetchedAt: string; live: boolean }) {
  const router = useRouter();

  useEffect(() => {
    // The first visit after a quiet period can receive the previous page while ISR rebuilds it.
    let retry: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      clearTimeout(retry);
      clearInterval(poll);
    };
    const schedule = () => {
      stop();
      if (document.hidden) return;
      if (Date.now() - Date.parse(fetchedAt) > 15_000) {
        retry = setTimeout(() => router.refresh(), 4_000);
      }
      if (live) poll = setInterval(() => router.refresh(), 30_000);
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [fetchedAt, live, router]);

  return null;
}
