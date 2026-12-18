"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const detail = /^\/(?:players\/M\d{1,12}(?:\/matches)?|matches\/\d+|teams\/(?:T\d+|matches\/\d+)|schedule\/tour[\w-]+|news\/pres[\w-]+|umb\/(?:players|tournaments)\/\d+)$/;

export function DetailPrefetch() {
  const router = useRouter();

  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;

    let timer: ReturnType<typeof setTimeout>;
    let last = 0;
    const cancel = () => clearTimeout(timer);
    const schedule = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest("main a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin || !detail.test(link.pathname)) return;
      if (new URLSearchParams(link.search).has("live") || link.href === location.href) return;
      cancel();
      timer = setTimeout(() => {
        if (!link.isConnected || document.hidden || Date.now() - last < 1500) return;
        last = Date.now();
        router.prefetch(link.pathname + link.search);
      }, 150);
    };

    document.addEventListener("pointerover", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("pointerout", cancel);
    document.addEventListener("focusout", cancel);
    return () => {
      cancel();
      document.removeEventListener("pointerover", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("pointerout", cancel);
      document.removeEventListener("focusout", cancel);
    };
  }, [router]);

  return null;
}
